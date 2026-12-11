import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { AuthenticatedUser } from '../auth/auth.types';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { SearchHotelsDto } from './dto/search-hotels.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { BlockRoomDatesDto } from './dto/block-room-dates.dto';
import { Hotel, HotelStatus } from './schemas/hotel.schema';
import { Room, RoomAvailability, RoomDocument, RoomStatus } from './schemas/room.schema';
import { RoomInventory } from './schemas/room-inventory.schema';
import { HotelReview } from './schemas/hotel-review.schema';
import { Booking, BookingStatus, BookingType } from '../bookings/schemas/booking.schema';
import { User, UserStatus } from '../accounts/schemas/user.schema';
import { normalizeCityCode } from '../reference-data/city-code';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';

@Injectable()
export class HotelsService {
  constructor(@InjectModel(Hotel.name) private readonly hotels: Model<Hotel>, @InjectModel(Room.name) private readonly rooms: Model<Room>, @InjectModel(RoomInventory.name) private readonly inventory: Model<RoomInventory>, @InjectModel(HotelReview.name) private readonly reviews: Model<HotelReview>, @InjectModel(Booking.name) private readonly bookings: Model<Booking>, @InjectModel(User.name) private readonly users: Model<User>, @InjectConnection() private readonly connection: Connection, private readonly referenceData: ReferenceDataService, private readonly notifications: NotificationsService) {}

  async createHotel(dto: CreateHotelDto) {
    const city = await this.referenceData.findCityByCode(dto.cityCode);
    if (!city || city.countryCode !== dto.countryCode.toUpperCase()) throw new BadRequestException('Choose a valid seeded city and matching country.');
    const hotel = await this.hotels.create({ ...dto, cityCode: normalizeCityCode(dto.cityCode), countryCode: dto.countryCode.toUpperCase(), status: HotelStatus.ACTIVE });
    return this.publicHotel(hotel.toObject());
  }

  /** HTL-01/HTL-03: the moderator's own hotel profile and all of its rooms, including inactive ones. */
  async manage(hotelId: string, actor: AuthenticatedUser) {
    const hotel = await this.requireOwnedHotel(hotelId, actor);
    const rooms = await this.rooms.find({ hotelId }).sort({ name: 1 }).lean().exec();
    return { hotel: this.publicHotel(hotel.toObject()), rooms: rooms.map((room) => this.publicRoom(room)) };
  }

  async createRoom(hotelId: string, dto: CreateRoomDto, actor: AuthenticatedUser) {
    const hotel = await this.requireOwnedHotel(hotelId, actor);
    this.validateAvailability(dto.availability, dto.roomCount);
    await this.assertRoomNameFree(hotelId, dto.name);
    const session = await this.connection.startSession();
    try {
      let roomDoc: RoomDocument | undefined;
      await session.withTransaction(async () => {
        const [room] = await this.rooms.create([{ ...dto, hotelId: hotel._id.toString(), status: RoomStatus.ACTIVE }], { session });
        roomDoc = room;
        const inventoryRecords = dto.availability.flatMap((period) => this.dateRange(period.startDate, period.endDate).map((day) => ({ roomId: room._id, day, totalRooms: Math.min(dto.roomCount, period.availableRooms), availabilityLimit: period.availableRooms, heldRooms: 0, bookedRooms: 0, blockedRooms: 0 })));
        if (inventoryRecords.length) await this.inventory.insertMany(inventoryRecords, { ordered: true, session });
      });
      if (!roomDoc) throw new ConflictException('Room creation did not complete.');
      return this.publicRoom(roomDoc.toObject());
    } finally { await session.endSession(); }
  }

  async updateHotel(hotelId: string, dto: UpdateHotelDto, actor: AuthenticatedUser) {
    await this.requireOwnedHotel(hotelId, actor);
    if (!Object.keys(dto).length) throw new BadRequestException('Provide at least one hotel field to update.');
    if (dto.cityCode !== undefined || dto.countryCode !== undefined) {
      const current = await this.hotels.findById(hotelId).lean().exec();
      const cityCode = dto.cityCode !== undefined ? normalizeCityCode(dto.cityCode) : current?.cityCode;
      const countryCode = dto.countryCode?.toUpperCase() ?? current?.countryCode;
      const city = cityCode ? await this.referenceData.findCityByCode(cityCode) : null;
      if (!city || city.countryCode !== countryCode) throw new BadRequestException('Choose a valid seeded city and matching country.');
    }
    const updated = await this.hotels.findByIdAndUpdate(hotelId, { $set: dto }, { new: true, runValidators: true }).lean().exec();
    if (!updated) throw new NotFoundException('Hotel not found.');
    return this.publicHotel(updated);
  }

  async updateRoom(roomId: string, dto: UpdateRoomDto, actor: AuthenticatedUser) {
    if (!Types.ObjectId.isValid(roomId)) throw new BadRequestException('Room ID must be valid.');
    const room = await this.rooms.findById(roomId).lean().exec();
    if (!room) throw new NotFoundException('Room not found.');
    await this.requireOwnedHotel(room.hotelId, actor);
    if (dto.name !== undefined) await this.assertRoomNameFree(room.hotelId, dto.name, roomId);
    const nextRoomCount = dto.roomCount ?? room.roomCount;
    this.validateAvailability(dto.availability ?? room.availability, nextRoomCount);
    if (!Object.keys(dto).length) throw new BadRequestException('Provide at least one room field to update.');
    const session = await this.connection.startSession();
    try {
      let updated: Record<string, any> | null = null;
      await session.withTransaction(async () => {
        if (dto.availability) {
          const today = new Date().toISOString().slice(0, 10);
          // HTL-05: prices and ranges can change at any time (existing reservations keep the
          // prices they were booked at), but dates with reservations or holds cannot be removed
          // or reduced below what is already reserved.
          const wanted = new Map<string, { limit: number; total: number }>();
          for (const period of dto.availability) for (const day of this.dateRange(period.startDate, period.endDate)) if (day >= today) wanted.set(day, { limit: period.availableRooms, total: Math.min(nextRoomCount, period.availableRooms) });
          const existing = await this.inventory.find({ roomId, day: { $gte: today } }).session(session).lean().exec();
          for (const row of existing) {
            const inUse = row.heldRooms + row.bookedRooms;
            if (!inUse) continue;
            const next = wanted.get(row.day);
            if (!next) throw new ConflictException(`Availability cannot be removed for ${row.day}: it has a reservation or hold.`);
            if (next.total < inUse + row.blockedRooms) throw new ConflictException(`Availability on ${row.day} cannot be lower than the rooms already reserved or held.`);
          }
          const disabled = room.status === RoomStatus.INACTIVE;
          const have = new Set(existing.map((row) => row.day));
          const removable = existing.filter((row) => !wanted.has(row.day)).map((row) => row.day);
          if (removable.length) await this.inventory.deleteMany({ roomId, day: { $in: removable } }).session(session).exec();
          const updates = existing.filter((row) => wanted.has(row.day)).map((row) => {
            const next = wanted.get(row.day)!;
            return { updateOne: { filter: { _id: row._id }, update: { $set: { totalRooms: next.total, availabilityLimit: next.limit, disabledRooms: disabled ? next.total : 0, blockedRooms: Math.min(row.blockedRooms, Math.max(0, next.total - row.heldRooms - row.bookedRooms)) } } } };
          });
          if (updates.length) await this.inventory.bulkWrite(updates as any, { session });
          const records = [...wanted.entries()].filter(([day]) => !have.has(day)).map(([day, next]) => ({ roomId: new Types.ObjectId(roomId), day, totalRooms: next.total, availabilityLimit: next.limit, heldRooms: 0, bookedRooms: 0, blockedRooms: 0, disabledRooms: disabled ? next.total : 0 }));
          if (records.length) await this.inventory.insertMany(records, { ordered: true, session });
        } else if (dto.roomCount !== undefined) {
          const invalidStock = await this.inventory.findOne({ roomId, day: { $gte: new Date().toISOString().slice(0, 10) }, $expr: { $gt: [{ $add: ['$heldRooms', '$bookedRooms', '$blockedRooms'] }, dto.roomCount] } }).session(session).lean().exec();
          if (invalidStock) throw new ConflictException('Room count cannot be lower than already held, booked, or blocked rooms.');
          await this.inventory.updateMany({ roomId, day: { $gte: new Date().toISOString().slice(0, 10) } }, [{ $set: { totalRooms: { $min: ['$availabilityLimit', dto.roomCount] } } }], { session }).exec();
        }
        updated = await this.rooms.findByIdAndUpdate(roomId, { $set: dto }, { new: true, runValidators: true, session }).lean().exec();
      });
      if (!updated) throw new NotFoundException('Room not found.');
      return this.publicRoom(updated);
    } finally { await session.endSession(); }
  }

  async setRoomStatus(hotelId: string, roomId: string, status: RoomStatus, actor: AuthenticatedUser) {
    await this.requireOwnedHotel(hotelId, actor);
    const session = await this.connection.startSession();
    try {
      let room: Record<string, any> | null = null;
      await session.withTransaction(async () => {
        const current = await this.rooms.findOne({ _id: roomId, hotelId }).session(session).lean().exec();
        if (!current) throw new NotFoundException('Room not found.');
        if (current.status === status) { room = current; return; }
        const today = new Date().toISOString().slice(0, 10);
        if (status === RoomStatus.INACTIVE) {
          const occupied = await this.inventory.findOne({ roomId, day: { $gte: today }, $or: [{ heldRooms: { $gt: 0 } }, { bookedRooms: { $gt: 0 } }] }).session(session).lean().exec();
          if (occupied) throw new ConflictException('Room has a pending hold or confirmed reservation during these dates.');
          await this.inventory.updateMany({ roomId, day: { $gte: today } }, [{ $set: { disabledRooms: '$totalRooms' } }], { session }).exec();
        } else {
          await this.inventory.updateMany({ roomId, day: { $gte: today } }, { $set: { disabledRooms: 0 } }, { session }).exec();
        }
        room = await this.rooms.findOneAndUpdate({ _id: roomId, hotelId }, { $set: { status } }, { new: true, session }).lean().exec();
      });
      if (!room) throw new NotFoundException('Room not found.');
      return this.publicRoom(room);
    } finally { await session.endSession(); }
  }

  async blockRoomDates(hotelId: string, roomId: string, dto: BlockRoomDatesDto, actor: AuthenticatedUser) {
    await this.requireOwnedHotel(hotelId, actor);
    const room = await this.rooms.findOne({ _id: roomId, hotelId, status: RoomStatus.ACTIVE }).lean().exec();
    if (!room) throw new NotFoundException('Active room not found.');
    const days = this.dateRange(dto.startDate, dto.endDate);
    if (!days.length || dto.startDate < new Date().toISOString().slice(0, 10)) throw new BadRequestException('Block dates must be future dates and end after start.');
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        const rows = await this.inventory.find({ roomId, day: { $in: days } }).session(session).lean().exec();
        if (rows.length !== days.length || rows.some((row) => row.heldRooms || row.bookedRooms || row.blockedRooms || row.disabledRooms)) throw new ConflictException('Dates are unavailable or overlap a pending hold, reservation, or existing block.');
        const result = await this.inventory.updateMany({ roomId, day: { $in: days }, heldRooms: 0, bookedRooms: 0, blockedRooms: 0, disabledRooms: 0 }, [{ $set: { blockedRooms: '$totalRooms' } }], { session }).exec();
        if (result.modifiedCount !== days.length) throw new ConflictException('Room availability changed while blocking these dates.');
      });
    } finally { await session.endSession(); }
    return { hotelId, roomId, blockedDates: { startDate: dto.startDate, endDate: dto.endDate } };
  }

  /** HTL-06: undo a block, so a mistaken block does not remove dates for good. */
  async unblockRoomDates(hotelId: string, roomId: string, dto: BlockRoomDatesDto, actor: AuthenticatedUser) {
    await this.requireOwnedHotel(hotelId, actor);
    if (!Types.ObjectId.isValid(roomId)) throw new NotFoundException('Room not found.');
    const room = await this.rooms.findOne({ _id: roomId, hotelId }).lean().exec();
    if (!room) throw new NotFoundException('Room not found.');
    const days = this.dateRange(dto.startDate, dto.endDate);
    if (!days.length) throw new BadRequestException('End date must be after start date.');
    const result = await this.inventory.updateMany({ roomId, day: { $in: days }, blockedRooms: { $gt: 0 } }, { $set: { blockedRooms: 0 } }).exec();
    return { hotelId, roomId, unblockedDays: result.modifiedCount };
  }

  async deleteRoom(hotelId: string, roomId: string, actor: AuthenticatedUser) {
    await this.requireOwnedHotel(hotelId, actor);
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        const room = await this.rooms.findOne({ _id: roomId, hotelId }).session(session).exec();
        if (!room) throw new NotFoundException('Room not found.');
        if (room.everReserved) throw new ConflictException('A room with reservation history cannot be deleted. Deactivate it instead.');
        const held = await this.inventory.findOne({ roomId, $or: [{ heldRooms: { $gt: 0 } }, { bookedRooms: { $gt: 0 } }] }).session(session).lean().exec();
        if (held) throw new ConflictException('Room cannot be deleted while it has a hold or reservation.');
        await this.inventory.deleteMany({ roomId }).session(session).exec();
        await this.rooms.deleteOne({ _id: roomId, hotelId }).session(session).exec();
      });
    } finally { await session.endSession(); }
    return { deleted: true, roomId };
  }

  /** HTL-02: the public hotel profile (photos, amenities, check-in/out times, cancellation policy, rating) of an active hotel. */
  async getPublicHotel(hotelId: string) {
    if (!Types.ObjectId.isValid(hotelId)) throw new NotFoundException('Hotel not found.');
    const hotel = await this.hotels.findOne({ _id: hotelId, status: HotelStatus.ACTIVE }).lean().exec();
    if (!hotel) throw new NotFoundException('Hotel not found.');
    const activeRooms = await this.rooms.countDocuments({ hotelId, status: RoomStatus.ACTIVE }).exec();
    return { ...this.publicHotel(hotel), activeRooms };
  }

  async listHotelRooms(hotelId: string,page=1,limit=10,stay?:{checkIn?:string;checkOut?:string;guests?:number;rooms?:number}) {
    const hotel = await this.hotels.findOne({ _id: hotelId, status: HotelStatus.ACTIVE }).lean().exec();
    if (!hotel) throw new NotFoundException('Hotel not found.');
    const filter={hotelId,status:RoomStatus.ACTIVE};const allRooms=await this.rooms.find(filter).sort({ name: 1 }).lean().exec();
    let rooms:any[]=allRooms.map(room=>this.publicRoom(room));
    if(stay?.checkIn||stay?.checkOut){
      if(!stay.checkIn||!stay.checkOut)throw new BadRequestException('Provide both check-in and check-out dates.');
      const checkIn=this.parseDate(stay.checkIn),checkOut=this.parseDate(stay.checkOut);if(checkOut<=checkIn)throw new BadRequestException('Check-out must be after check-in.');if(checkIn<new Date(`${new Date().toISOString().slice(0,10)}T00:00:00.000Z`))throw new BadRequestException('Check-in cannot be in the past.');
      const dates=this.dateRange(stay.checkIn,stay.checkOut),guests=stay.guests??1,requestedRooms=stay.rooms??1;
      const matches:any[]=[];
      for(const room of allRooms){const stock=await this.inventory.find({roomId:room._id,day:{$in:dates}}).lean().exec();if(stock.length!==dates.length)continue;const availableRooms=Math.min(...stock.map(day=>day.totalRooms-day.heldRooms-day.bookedRooms-day.blockedRooms-day.disabledRooms));if(availableRooms<requestedRooms||room.capacity*requestedRooms<guests)continue;const nightlyPrices=dates.map(day=>room.availability.find(period=>period.startDate<=day&&period.endDate>day)?.nightlyPrice);if(nightlyPrices.some(price=>price===undefined))continue;const totalStayPrice=nightlyPrices.reduce<number>((sum,price)=>sum+(price??0),0)*requestedRooms;matches.push({...this.publicRoom(room),availableRooms,nightlyPrice:nightlyPrices[0],totalStayPrice});}
      rooms=matches;
    }
    const pageRooms=rooms.slice((page-1)*limit,page*limit);return { hotel: this.publicHotel(hotel), rooms:pageRooms,page,limit,totalItems:rooms.length,totalPages:Math.ceil(rooms.length/limit) };
  }

  async roomStatus(hotelId:string,checkIn:string,checkOut:string,actor:AuthenticatedUser,page=1,limit=10) {
    await this.requireOwnedHotel(hotelId,actor);const start=this.parseDate(checkIn),end=this.parseDate(checkOut);if(end<=start)throw new BadRequestException('Check-out must be after check-in.');
    const days=this.dateRange(checkIn,checkOut);if(days.length>730)throw new BadRequestException('Status range may cover at most 730 days.');
    const filter={hotelId,status:RoomStatus.ACTIVE};const [rooms,totalItems]=await Promise.all([this.rooms.find(filter).sort({name:1}).skip((page-1)*limit).limit(limit).lean().exec(),this.rooms.countDocuments(filter)]);const rows=[];
    for(const room of rooms){const inventory=await this.inventory.find({roomId:room._id,day:{$in:days}}).sort({day:1}).lean();const bookings=await this.bookings.find({hotelId,type:BookingType.HOTEL,status:{$in:[BookingStatus.CONFIRMED,BookingStatus.PENDING_PAYMENT]},checkIn:{$lt:checkOut},checkOut:{$gt:checkIn},'items.roomId':room._id}).select('reference status items checkIn checkOut').lean();
      rows.push({room:this.publicRoom(room),days:days.map(day=>{const stock=inventory.find(i=>i.day===day);const booking=bookings.find((b:any)=>b.items.some((item:any)=>String(item.roomId)===String(room._id))&&b.checkIn<=day&&b.checkOut>day);const status=stock?.blockedRooms?'Blocked':stock?.bookedRooms?'Booked':stock&&stock.totalRooms-stock.heldRooms-stock.bookedRooms-stock.blockedRooms-stock.disabledRooms>0?'Available':'Unavailable';return {date:day,status,reservationReference:status==='Booked'?booking?.reference??null:null};})});
    }
    return {hotelId,checkIn,checkOut,rooms:rows,page,limit,totalItems,totalPages:Math.ceil(totalItems/limit)};
  }

  async listReviews(hotelId:string,page=1,limit=10) {
    if(!Types.ObjectId.isValid(hotelId))throw new NotFoundException('Hotel not found.');
    const hotel=await this.hotels.findOne({_id:hotelId,status:HotelStatus.ACTIVE}).select('_id').lean();if(!hotel)throw new NotFoundException('Hotel not found.');
    const filter={hotelId:new Types.ObjectId(hotelId),hidden:false};const [rows,totalItems]=await Promise.all([this.reviews.find(filter).populate('userId','name status').sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean().exec(),this.reviews.countDocuments(filter)]);
    return {items:rows.map((review:any)=>({...review,author:(review.userId?.status!==UserStatus.DEACTIVATED?review.userId.name:'Deleted user'),userId:undefined})),page,limit,totalItems,totalPages:Math.ceil(totalItems/limit)};
  }

  async createReview(userId:string,hotelId:string,input:{bookingId:string;rating:number;text?:string}) {
    if(!Types.ObjectId.isValid(hotelId)||!Types.ObjectId.isValid(input.bookingId))throw new BadRequestException('Hotel and reservation IDs must be valid.');
    const booking=await this.bookings.findOne({_id:input.bookingId,userId,type:BookingType.HOTEL,hotelId,status:BookingStatus.COMPLETED}).lean();
    if(!booking)throw new ConflictException('A completed hotel reservation is required to leave a review.');
    let review:HotelReview;try{review=await this.reviews.create({hotelId:new Types.ObjectId(hotelId),userId:new Types.ObjectId(userId),bookingId:new Types.ObjectId(input.bookingId),rating:input.rating,text:input.text?.trim()??''});}catch(error:any){if(error?.code===11000)throw new ConflictException('A review already exists for this reservation.');throw error;}
    await this.recalculateRating(hotelId);return review;
  }

  /** HTL-23: the signed-in user's review for one of their reservations, or null if none yet. */
  async reviewForBooking(userId:string,bookingId:string) {
    if(!Types.ObjectId.isValid(bookingId))throw new BadRequestException('Reservation ID must be valid.');
    const review=await this.reviews.findOne({bookingId:new Types.ObjectId(bookingId),userId:new Types.ObjectId(userId)}).lean().exec();
    return {review:review?{id:String(review._id),rating:review.rating,text:review.text,hidden:review.hidden,createdAt:(review as {createdAt?:Date}).createdAt}:null};
  }

  async updateReview(userId:string,reviewId:string,patch:{rating?:number;text?:string}) {
    const review=await this.reviews.findOne({_id:reviewId,userId});if(!review)throw new NotFoundException('Review not found.');
    if(patch.rating!==undefined)review.rating=patch.rating;if(patch.text!==undefined)review.text=patch.text.trim();await review.save();await this.recalculateRating(String(review.hotelId));return review;
  }
  /** HTL-26: reviews of the moderator's own hotel, newest first, optionally only those without a reply. */
  async reviewsForModerator(actor:AuthenticatedUser,page=1,limit=10,filter:'all'|'unanswered'='all') {
    const hotelId=this.moderatedHotelId(actor);
    const query:Record<string,unknown>={hotelId:new Types.ObjectId(hotelId),hidden:false};if(filter==='unanswered')query.$or=[{reply:null},{reply:{$exists:false}}];
    const [rows,totalItems,unanswered]=await Promise.all([this.reviews.find(query).populate('userId','name status').sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean().exec(),this.reviews.countDocuments(query),this.reviews.countDocuments({hotelId:new Types.ObjectId(hotelId),hidden:false,$or:[{reply:null},{reply:{$exists:false}}]})]);
    return {items:rows.map((review:any)=>({id:String(review._id),rating:review.rating,text:review.text,createdAt:review.createdAt,author:review.userId?.status!==UserStatus.DEACTIVATED?review.userId?.name??'Guest':'Deleted user',reply:review.reply?.text?{text:review.reply.text,repliedAt:review.reply.repliedAt}:null})),page,limit,totalItems,totalPages:Math.ceil(totalItems/limit),unanswered};
  }

  /** HTL-26: writes or edits the hotel's public reply; the reviewer is notified of the first reply. */
  async replyToReview(actor:AuthenticatedUser,reviewId:string,text:string) {
    const review=await this.moderatedReview(actor,reviewId);
    const first=!review.reply?.text;
    review.reply={text:text.trim(),repliedAt:new Date(),repliedBy:new Types.ObjectId(actor.id)};await review.save();
    if(first){const hotel=await this.hotels.findById(review.hotelId).select('name').lean();await this.notifications.create({recipientUserId:String(review.userId),type:NotificationType.REVIEW_REPLY,title:`${hotel?.name??'The hotel'} replied to your review`,message:`"${text.trim().slice(0,300)}${text.trim().length>300?'…':''}"`,entityType:'hotel',entityId:String(review.hotelId)});}
    return {id:String(review._id),reply:{text:review.reply.text,repliedAt:review.reply.repliedAt}};
  }

  async deleteReviewReply(actor:AuthenticatedUser,reviewId:string) {
    const review=await this.moderatedReview(actor,reviewId);review.reply=null;await review.save();return {id:String(review._id),reply:null};
  }

  private moderatedHotelId(actor:AuthenticatedUser):string {
    if(actor.moderatorProviderType!=='hotel'||!actor.moderatorProviderId)throw new ForbiddenException('Only a hotel moderator can manage hotel reviews.');
    return actor.moderatorProviderId;
  }

  private async moderatedReview(actor:AuthenticatedUser,reviewId:string) {
    const hotelId=this.moderatedHotelId(actor);
    if(!Types.ObjectId.isValid(reviewId))throw new NotFoundException('Review not found.');
    const review=await this.reviews.findOne({_id:reviewId,hidden:false});if(!review)throw new NotFoundException('Review not found.');
    if(String(review.hotelId)!==hotelId)throw new ForbiddenException('You can only reply to reviews of your own hotel.');
    return review;
  }

  async deleteReview(userId:string,reviewId:string) {const review=await this.reviews.findOne({_id:reviewId,userId});if(!review)throw new NotFoundException('Review not found.');const hotelId=String(review.hotelId);await review.deleteOne();await this.recalculateRating(hotelId);return {deleted:true};}
  private async recalculateRating(hotelId:string) {const [stats]=await this.reviews.aggregate([{ $match:{hotelId:new Types.ObjectId(hotelId),hidden:false}},{ $group:{_id:null,count:{$sum:1},average:{$avg:'$rating'}}}]).exec();await this.hotels.updateOne({_id:hotelId},{$set:{reviewCount:stats?.count??0,averageRating:Math.round((stats?.average??0)*100)/100}}).exec();}

  async search(query: SearchHotelsDto) {
    const checkIn = this.parseDate(query.checkIn);
    const checkOut = this.parseDate(query.checkOut);
    if (checkOut <= checkIn) throw new BadRequestException('Check-out must be after check-in.');
    if (checkIn < new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)) throw new BadRequestException('Check-in cannot be in the past.');
    if (!query.cityCode && !query.countryCode) throw new BadRequestException('Choose a city or country to search.');
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) throw new BadRequestException('Minimum price cannot exceed maximum price.');
    const hotelFilter: Record<string, unknown> = { status: HotelStatus.ACTIVE };
    if (query.cityCode) hotelFilter.cityCode = normalizeCityCode(query.cityCode);
    if (query.countryCode) hotelFilter.countryCode = query.countryCode.toUpperCase();
    if (query.minRating !== undefined) hotelFilter.averageRating = { $gte: query.minRating };
    const hotels = await this.hotels.find(hotelFilter).lean().exec();
    const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / 86_400_000);
    const results: any[] = [];
    for (const hotel of hotels) {
      const rooms = await this.rooms.find({ hotelId: String(hotel._id), status: RoomStatus.ACTIVE }).lean().exec();
      const nightsDates = this.dateRange(query.checkIn, query.checkOut);
      const availableTypes = await Promise.all(rooms.map(async (room) => {
        const inventoryByDate = await this.inventory.find({ roomId: room._id, day: { $in: nightsDates } }).lean().exec();
        if (inventoryByDate.length !== nights) return [];
        const availableRooms = Math.min(...inventoryByDate.map((stock) => stock.totalRooms - stock.heldRooms - stock.bookedRooms - stock.blockedRooms - stock.disabledRooms));
        if (availableRooms <= 0) return [];
        const prices = nightsDates.map((day) => room.availability.find((period) => period.startDate <= day && period.endDate > day)?.nightlyPrice);
        if (prices.some((price) => price === undefined)) return [];
        const nightlyPrices = prices as number[];
        const nightlyPrice = nightlyPrices.reduce((sum, price) => sum + price, 0) / nights;
        return [{ room, availableRooms, nightlyPrice, totalPrice: nightlyPrices.reduce((sum, price) => sum + price, 0) }];
      })).then((rows) => rows.flat());
      const cheapestQualifyingPrice = availableTypes.length ? Math.min(...availableTypes.map((item) => item.nightlyPrice)) : 0;
      const sortedRoomTypes = availableTypes.sort((a, b) => b.room.capacity - a.room.capacity || a.nightlyPrice - b.nightlyPrice);
      const matchingRooms = sortedRoomTypes.map((entry) => ({ ...this.publicRoom(entry.room), availableRooms: entry.availableRooms, nightlyPrice: entry.nightlyPrice, totalStayPrice: entry.totalPrice }));
      let remainingRooms = query.rooms;
      let totalCapacity = 0;
      const selectedRooms: Array<{ roomId: string; count: number }> = [];
      for (const entry of sortedRoomTypes) {
        if (remainingRooms <= 0) break;
        const selected = Math.min(entry.availableRooms, remainingRooms);
        totalCapacity += selected * entry.room.capacity;
        selectedRooms.push({ roomId: String(entry.room._id), count: selected });
        remainingRooms -= selected;
      }
      if (remainingRooms === 0 && totalCapacity >= query.guests &&
        (query.minPrice === undefined || cheapestQualifyingPrice >= query.minPrice) &&
        (query.maxPrice === undefined || cheapestQualifyingPrice <= query.maxPrice)) {
        results.push({ ...this.publicHotel(hotel), cheapestQualifyingPrice, selectedRooms, matchingRooms });
      }
    }
    results.sort((a, b) => query.sort === 'rating' ? b.averageRating - a.averageRating || a.name.localeCompare(b.name) : a.cheapestQualifyingPrice - b.cheapestQualifyingPrice);
    const totalItems = results.length;
    return { items: results.slice((query.page - 1) * query.limit, query.page * query.limit), page: query.page, limit: query.limit, totalItems, totalPages: Math.ceil(totalItems / query.limit) };
  }

  async requireOwnedHotel(hotelId: string, actor: AuthenticatedUser) {
    if (!Types.ObjectId.isValid(hotelId)) throw new BadRequestException('Hotel ID must be valid.');
    const hotel = await this.hotels.findById(hotelId).exec();
    if (!hotel) throw new NotFoundException('Hotel not found.');
    const isAdmin = actor.role === 'admin';
    const isOwner = actor.role === 'moderator' && actor.moderatorProviderType === 'hotel' && actor.moderatorProviderId === hotelId;
    if (!isAdmin && !isOwner) throw new ForbiddenException('You cannot manage this hotel.');
    if (hotel.status !== HotelStatus.ACTIVE) throw new ConflictException('This hotel is deactivated.');
    return hotel;
  }

  async requireActiveHotel(hotelId: string) {
    if (!Types.ObjectId.isValid(hotelId)) throw new BadRequestException('Hotel ID must be a valid identifier.');
    const hotel = await this.hotels.findOne({ _id: hotelId, status: HotelStatus.ACTIVE }).lean().exec();
    if (!hotel) throw new NotFoundException('Active hotel not found.');
    if (hotel.moderatorUserId) throw new ConflictException('Hotel already has a moderator.');
    return hotel;
  }

  async assignModerator(hotelId: string, userId: string) {
    const updated = await this.hotels.findOneAndUpdate(
      { _id: hotelId, status: HotelStatus.ACTIVE, $or: [{ moderatorUserId: null }, { moderatorUserId: userId }] },
      { $set: { moderatorUserId: userId } }, { new: true },
    ).exec();
    if (!updated) throw new ConflictException('Hotel was assigned to another moderator or is no longer active.');
  }

  async setHotelStatus(hotelId: string, status: HotelStatus) {
    if (!Types.ObjectId.isValid(hotelId)) throw new BadRequestException('Hotel ID must be valid.');
    const hotel = await this.hotels.findById(hotelId).exec();
    if (!hotel) throw new NotFoundException('Hotel not found.');
    const changed = hotel.status !== status;
    if (changed) { hotel.status = status; await hotel.save(); }
    return { changed, moderatorUserId: hotel.moderatorUserId, status: hotel.status };
  }

  /** HTL-03: room names are unique within a hotel (compared without case or outer spaces). */
  private async assertRoomNameFree(hotelId: string, name: string, exceptRoomId?: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Room name is required.');
    const safe = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const clash = await this.rooms.findOne({ hotelId, name: { $regex: `^\\s*${safe}\\s*$`, $options: 'i' },...(exceptRoomId ? { _id: { $ne: exceptRoomId } } : {}) }).select('_id').lean().exec();
    if (clash) throw new ConflictException('A room with this name already exists in this hotel.');
  }

  private validateAvailability(periods: RoomAvailability[], roomCount: number) {
    const sorted = [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));
    let totalDays = 0;
    for (let i = 0; i < sorted.length; i++) {
      const period = sorted[i];
      if (this.parseDate(period.endDate) <= this.parseDate(period.startDate)) throw new BadRequestException('Availability end date must follow its start date.');
      totalDays += (this.parseDate(period.endDate).getTime() - this.parseDate(period.startDate).getTime()) / 86_400_000;
      if (totalDays > 730) throw new BadRequestException('Combined room availability may cover at most 730 days.');
      if (period.availableRooms > roomCount) throw new BadRequestException('Available room count cannot exceed total room count.');
      if (i > 0 && sorted[i - 1].endDate > period.startDate) throw new ConflictException('Availability date ranges cannot overlap.');
    }
  }

  private dateRange(startDate: string, endDate: string): string[] {
    const start = this.parseDate(startDate);
    const end = this.parseDate(endDate);
    const days: string[] = [];
    for (let time = start.getTime(); time < end.getTime(); time += 86_400_000) days.push(new Date(time).toISOString().slice(0, 10));
    return days;
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException('Dates must use YYYY-MM-DD format.');
    return date;
  }
  private publicHotel(hotel: Record<string, any>) { const { _id, __v, moderatorUserId, ...fields } = hotel; return { id: String(_id), ...fields }; }
  private publicRoom(room: Record<string, any>) { const { _id, __v, ...fields } = room; return { id: String(_id), ...fields }; }
}
