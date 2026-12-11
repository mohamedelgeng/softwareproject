import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, HydratedDocument, Model, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { AuthenticatedUser } from '../auth/auth.types';
import { UserRole } from '../accounts/schemas/user.schema';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { Hotel, HotelStatus } from '../hotels/schemas/hotel.schema';
import { Room, RoomStatus } from '../hotels/schemas/room.schema';
import { RoomInventory } from '../hotels/schemas/room-inventory.schema';
import { Flight, FlightStatus } from '../flights/schemas/flight.schema';
import { Airline, AirlineStatus } from '../flights/schemas/airline.schema';
import { Booking, BookingChange, BookingFlightSegment, BookingItem, BookingRefundStatus, BookingStatus, BookingType } from './schemas/booking.schema';
import { SeatAssignment } from './schemas/seat-assignment.schema';
import { cabinSeats, seatMap } from './seat-map';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { FLIGHT_BOOKING_VISIBLE_STATUSES } from './dto/list-bookings.dto';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { utcToLocalDateTime } from '../flights/local-time';
import { PLATFORM_CURRENCY } from '../reference-data/reference-data.constants';

@Injectable()
export class BookingsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingsService.name);
  private expiryTimer?: NodeJS.Timeout;
  constructor(
    @InjectModel(Booking.name) private readonly bookings: Model<Booking>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Room.name) private readonly rooms: Model<Room>,
    @InjectModel(RoomInventory.name) private readonly inventory: Model<RoomInventory>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(SeatAssignment.name) private readonly seatAssignments: Model<SeatAssignment>,
    @InjectConnection() private readonly connection: Connection,
    private readonly notifications: NotificationsService,
    private readonly referenceData: ReferenceDataService,
  ) {}

  onModuleInit() {
    this.expiryTimer = setInterval(() => void Promise.all([this.expirePendingHolds(), this.expirePendingChanges(), this.completePastBookings(), this.markDepartedFlights()]).catch(() => this.logger.error('Could not update booking lifecycle.')), 15_000);
    this.expiryTimer.unref();
  }
  onModuleDestroy() { if (this.expiryTimer) clearInterval(this.expiryTimer); }

  /** ACC-02: booking opens once the traveller has confirmed their email address. */
  private requireVerifiedEmail(actor: AuthenticatedUser): void {
    if (!actor.emailVerified) throw new ForbiddenException('Confirm your email address before booking. Use the link we emailed you, or send a new one from your account page.');
  }

  async createHotelHold(actor: AuthenticatedUser, dto: CreateHotelBookingDto) {
    this.requireVerifiedEmail(actor);
    if (actor.role !== 'user') throw new ForbiddenException('A registered user account is required to reserve a hotel.');
    if (!dto.acceptPolicies) throw new BadRequestException('Accept the hotel policies before proceeding to payment.');
    const checkIn = this.parseDate(dto.checkIn);
    const checkOut = this.parseDate(dto.checkOut);
    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    if (checkIn < today || checkOut <= checkIn) throw new BadRequestException('Check-in must not be in the past and check-out must be after check-in.');
    if (!dto.rooms.some((room) => (room.occupancies?.reduce((sum, occupancy) => sum + occupancy.adults, 0) ?? room.adults ?? 0) > 0)) throw new BadRequestException('The reservation must include at least one adult.');
    await this.expirePendingHolds();
    const hotel = await this.hotels.findOne({ _id: dto.hotelId, status: HotelStatus.ACTIVE }).lean().exec();
    if (!hotel) throw new NotFoundException('Active hotel not found.');
    const days = this.dateRange(dto.checkIn, dto.checkOut);
    const session = await this.connection.startSession();
    try {
      let created: Booking | undefined;
      await session.withTransaction(async () => {
        const items: BookingItem[] = [];
        let amount = 0;
        for (const requested of dto.rooms) {
          const room = await this.rooms.findOne({ _id: requested.roomId, hotelId: dto.hotelId, status: RoomStatus.ACTIVE }).session(session).lean().exec();
          if (!room) throw new NotFoundException('A selected room is unavailable.');
          let occupancies: Array<{ adults: number; children: number }>;
          if (requested.occupancies) {
            if (requested.occupancies.length !== requested.rooms) throw new BadRequestException(`Provide one guest allocation for each ${room.name} room.`);
            occupancies = requested.occupancies.map(({ adults, children }) => ({ adults, children }));
          } else {
            const adults = requested.adults ?? 0;
            const children = requested.children ?? 0;
            if (adults + children > room.capacity * requested.rooms) throw new BadRequestException(`Guest count exceeds the combined capacity of the selected ${room.name} rooms.`);
            let adultsRemaining = adults;
            let childrenRemaining = children;
            occupancies = Array.from({ length: requested.rooms }, () => {
              const roomAdults = Math.min(room.capacity, adultsRemaining);
              adultsRemaining -= roomAdults;
              const roomChildren = Math.min(room.capacity - roomAdults, childrenRemaining);
              childrenRemaining -= roomChildren;
              return { adults: roomAdults, children: roomChildren };
            });
          }
          if (occupancies.some((occupancy) => occupancy.adults + occupancy.children > room.capacity)) throw new BadRequestException(`Guest count per ${room.name} room exceeds its maximum occupancy.`);
          const adults = occupancies.reduce((sum, occupancy) => sum + occupancy.adults, 0);
          const children = occupancies.reduce((sum, occupancy) => sum + occupancy.children, 0);
          const stock = await this.inventory.find({ roomId: room._id, day: { $in: days } }).session(session).lean().exec();
          if (stock.length !== days.length) throw new ConflictException(`The selected ${room.name} is not available for the full stay.`);
          const nightlyPrices = days.map((day) => {
            const price = room.availability.find((period) => period.startDate <= day && period.endDate > day)?.nightlyPrice;
            if (price === undefined) throw new ConflictException(`The selected ${room.name} is not priced for the full stay.`);
            return { day, price };
          });
          for (const day of days) {
            const held = await this.inventory.updateOne(
              { roomId: room._id, day, $expr: { $gte: [{ $subtract: [{ $subtract: ['$totalRooms', '$heldRooms'] }, { $add: ['$bookedRooms', '$blockedRooms', '$disabledRooms'] }] }, requested.rooms] } },
              { $inc: { heldRooms: requested.rooms } }, { session },
            ).exec();
            if (held.modifiedCount !== 1) throw new ConflictException(`Not enough ${room.name} units remain for the full stay.`);
          }
          amount += nightlyPrices.reduce((sum, rate) => sum + rate.price, 0) * requested.rooms;
          items.push({ roomId: room._id, rooms: requested.rooms, adults, children, occupancies, nightlyPrices });
        }
        const [booking] = await this.bookings.create([{
          userId: new Types.ObjectId(actor.id), type: BookingType.HOTEL, status: BookingStatus.PENDING_PAYMENT,
          hotelId: hotel._id, items, checkIn: dto.checkIn, checkOut: dto.checkOut,
          amount: Math.round(amount * 100) / 100, currency: PLATFORM_CURRENCY,
          policyAcceptedAt: new Date(),
          policySnapshot: { checkInTime: hotel.checkInTime, checkOutTime: hotel.checkOutTime, cancellationTiers: hotel.cancellationTiers },
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        }], { session });
        created = booking;
      });
      if (!created) throw new ConflictException('Could not create the reservation hold.');
      return this.toPublic(created);
    } finally { await session.endSession(); }
  }

  async createFlightHold(actor: AuthenticatedUser, dto: CreateFlightBookingDto, roundTrip = false) {
    this.requireVerifiedEmail(actor);
    if (actor.role !== 'user') throw new ForbiddenException('A registered user account is required to book a flight.');
    if (!dto.acceptPolicies) throw new BadRequestException('Accept the airline cancellation and baggage policies before proceeding to payment.');
    const requested=dto.segments??(dto.flightId&&dto.cabinCategory?[{flightId:dto.flightId,cabinCategory:dto.cabinCategory}]:[]);
    if(requested.length!==(roundTrip?2:1))throw new BadRequestException(roundTrip?'Select exactly an outbound and return flight.':'Select one flight and cabin.');
    if(new Set(requested.map(x=>x.flightId)).size!==requested.length)throw new BadRequestException('A round trip must use two different flights.');
    const contexts=await Promise.all(requested.map(async(segment)=>{
      const flight=await this.flights.findOne({_id:segment.flightId,status:FlightStatus.SCHEDULED,departureAt:{$gt:new Date()}}).lean().exec();if(!flight)throw new NotFoundException('Scheduled flight not found.');
      const airline=await this.airlines.findOne({_id:flight.airlineId,status:AirlineStatus.ACTIVE}).lean().exec();if(!airline)throw new NotFoundException('Active airline not found.');
      return{flight,airline,...this.legQuote(flight,airline,segment.cabinCategory,dto.passengers)};
    }));
    if(roundTrip){const [outbound,returnLeg]=contexts;if(outbound.flight.arrivalAirportCode!==returnLeg.flight.departureAirportCode||outbound.flight.departureAirportCode!==returnLeg.flight.arrivalAirportCode||returnLeg.flight.departureAt<=outbound.flight.arrivalAt)throw new BadRequestException('The return flight must travel back to the outbound origin and depart after the outbound arrival.');}
    const amount=contexts.reduce((sum,leg)=>sum+leg.amount,0);
    const first=contexts[0];
    await this.expirePendingHolds();
    const session = await this.connection.startSession();
    try {
      let created: Booking | undefined;
      await session.withTransaction(async () => {
        for(const leg of contexts)if(leg.seats>0)await this.adjustFlightSeats(String(leg.flight._id),leg.cabin.category,leg.seats,leg.seats,0,session,'hold');
        const [booking] = await this.bookings.create([{
          userId: new Types.ObjectId(actor.id), type: BookingType.FLIGHT, status: BookingStatus.PENDING_PAYMENT,
          flightId: first.flight._id, cabinCategory: first.cabin.category, passengers: dto.passengers.length, flightSeats: first.seats,
          flightSegments:contexts.map(leg=>({flightId:leg.flight._id,airlineId:leg.airline._id,cabinCategory:leg.cabin.category,seats:leg.seats,amount:leg.amount,baggageAmount:leg.baggage,flightNumber:leg.flight.flightNumber,departureAirportCode:leg.flight.departureAirportCode,arrivalAirportCode:leg.flight.arrivalAirportCode,departureAt:leg.flight.departureAt,arrivalAt:leg.flight.arrivalAt,passengers:leg.passengers,cancellationTiers:leg.airline.cancellationTiers,baggagePolicy:{extraBagPrice:leg.airline.extraBagPrice,maxExtraBags:leg.airline.maxExtraBags,freeBaggageBags:leg.cabin.freeBaggageBags,maxBagWeightKg:leg.cabin.maxBagWeightKg}})),
          flightPassengers: dto.passengers.map((passenger,index)=>({ fullName:passenger.fullName,dateOfBirth:passenger.dateOfBirth,identityNumber:passenger.identityNumber,passengerType:first.passengers[index].passengerType,extraBags:passenger.extraBags,extraBagWeightsKg:passenger.extraBagWeightsKg,extraBaggagePrice:contexts.reduce((sum,leg)=>sum+passenger.extraBags*leg.airline.extraBagPrice,0)})),
          amount: Math.round(amount * 100) / 100, currency: PLATFORM_CURRENCY, policyAcceptedAt: new Date(),
          policySnapshot: { cancellationTiers: first.airline.cancellationTiers, segments:contexts.map(leg=>({flightNumber:leg.flight.flightNumber,cancellationTiers:leg.airline.cancellationTiers,baggagePolicy:{extraBagPrice:leg.airline.extraBagPrice,maxExtraBags:leg.airline.maxExtraBags,freeBaggageBags:leg.cabin.freeBaggageBags,maxBagWeightKg:leg.cabin.maxBagWeightKg}})) },
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        }], { session });
        created = booking;
      });
      if (!created) throw new ConflictException('Could not create the flight booking hold.');
      return this.toPublic(created);
    } finally { await session.endSession(); }
  }

  async listMine(userId: string, page = 1, limit = 10) {
    await this.expirePendingHolds();
    const filter = { userId: new Types.ObjectId(userId) };
    const [rows, totalItems] = await Promise.all([
      this.bookings.find(filter).populate('hotelId', 'name cityCode countryCode checkInTime checkOutTime').populate('flightId', 'flightNumber departureAirportCode arrivalAirportCode departureAt arrivalAt status airlineId').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.bookings.countDocuments(filter).exec(),
    ]);
    const items:any[]=rows.map((booking:any)=>this.toPublic(booking));const groups={upcoming:[] as any[],past:[] as any[],cancelled:[] as any[]};
    for(const booking of items){if(booking.status===BookingStatus.CANCELLED||booking.status===BookingStatus.EXPIRED){groups.cancelled.push(booking);continue;}if(booking.status===BookingStatus.COMPLETED){groups.past.push(booking);continue;}const lastLeg=booking.flightSegments?.[booking.flightSegments.length-1];const end=booking.type===BookingType.HOTEL?new Date(`${booking.checkOut}T00:00:00.000Z`):new Date(lastLeg?.arrivalAt??booking.flightId?.arrivalAt??0);if(booking.status===BookingStatus.CONFIRMED&&end<=new Date())groups.past.push(booking);else groups.upcoming.push(booking);}
    return { items,groups,page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) };
  }

  async findMine(userId: string, bookingId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found.');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId) }).populate('hotelId', 'name cityCode countryCode checkInTime checkOutTime').populate('flightId', 'flightNumber departureAirportCode arrivalAirportCode departureAt arrivalAt status airlineId').lean().exec();
    if (!booking) throw new NotFoundException('Booking not found.');
    return this.toPublic(booking);
  }

  async flightTicketPdf(userId:string,bookingId:string){
    if(!Types.ObjectId.isValid(bookingId))throw new NotFoundException('Booking not found.');
    const booking:any=await this.bookings.findOne({_id:bookingId,userId:new Types.ObjectId(userId),type:BookingType.FLIGHT,status:{$in:[BookingStatus.CONFIRMED,BookingStatus.COMPLETED]}}).populate('flightId','flightNumber departureAirportCode arrivalAirportCode departureAt arrivalAt').lean().exec();
    if(!booking)throw new NotFoundException('Confirmed flight booking not found.');
    const segments=booking.flightSegments?.length?booking.flightSegments:[{flightNumber:booking.flightId?.flightNumber,departureAirportCode:booking.flightId?.departureAirportCode,arrivalAirportCode:booking.flightId?.arrivalAirportCode,departureAt:booking.flightId?.departureAt,arrivalAt:booking.flightId?.arrivalAt,cabinCategory:booking.cabinCategory}];
    const lines=[`TRAVEL PLATFORM - E-TICKET`,`Booking reference: ${booking.reference??'Pending'}`,`Booking status: ${booking.status}`,`Passengers: ${booking.flightPassengers?.length??booking.passengers??0}`,`Total paid: ${booking.amount.toFixed(2)} ${booking.currency}`,` `];
    // GEN-06: print each time in its airport's local time zone, not UTC.
    const localTime=async(at:Date,airportCode:string)=>{const airport=await this.referenceData.findAirportByCode(airportCode);return airport?`${utcToLocalDateTime(new Date(at),airport.timeZone).replace('T',' ')} local time (${airport.timeZone})`:`${new Date(at).toISOString().slice(0,16).replace('T',' ')} UTC`;};
    const seatRows=await this.seatAssignments.find({bookingId:booking._id}).lean().exec();
    // FLT-28: chosen seats per leg, or a note that seats are not chosen yet.
    const seatLine=(leg:any)=>{const chosen=seatRows.filter(a=>String(a.flightId)===String(leg.flightId)).sort((a,b)=>a.passengerIndex-b.passengerIndex).map(a=>`${booking.flightPassengers?.[a.passengerIndex]?.fullName??'Passenger'} ${a.seat}`);return `Seats: ${chosen.length?chosen.join(', '):'not chosen yet'}`;};
    for(const [index,leg] of segments.entries()){lines.push(`${index===0?'OUTBOUND':'RETURN'}: ${leg.flightNumber}`,`${leg.departureAirportCode} to ${leg.arrivalAirportCode}`,`Departure: ${await localTime(leg.departureAt,leg.departureAirportCode)}`,`Arrival: ${await localTime(leg.arrivalAt,leg.arrivalAirportCode)}`,`Cabin: ${leg.cabinCategory}`,seatLine(leg),` `);}
    lines.push('PASSENGERS');for(const passenger of booking.flightPassengers??[])lines.push(`${passenger.fullName} | ${passenger.passengerType} | Extra bags ${passenger.extraBags}`);
    return makePdf(lines);
  }

  async listForAdmin(query: { page:number; limit:number; type?:BookingType; status?:BookingStatus; from?:string; to?:string }) {
    const filter:Record<string,any>={}; if(query.type)filter.type=query.type;if(query.status)filter.status=query.status;
    if(query.from||query.to){const start=query.from?new Date(`${query.from}T00:00:00.000Z`):new Date('1970-01-01T00:00:00.000Z');const end=query.to?new Date(`${query.to}T23:59:59.999Z`):new Date('2999-12-31T23:59:59.999Z');const flights=await this.flights.find({departureAt:{$gte:start,$lte:end}}).select('_id').lean();filter.$or=[{type:BookingType.HOTEL,checkIn:{$gte:start.toISOString().slice(0,10),$lte:end.toISOString().slice(0,10)}},{type:BookingType.FLIGHT,$or:[{flightId:{$in:flights.map(f=>f._id)}},{'flightSegments.flightId':{$in:flights.map(f=>f._id)}}]}];}
    const [items,totalItems]=await Promise.all([this.bookings.find(filter).populate('userId','name email').populate('hotelId','name').populate({path:'flightId',select:'flightNumber departureAt departureAirportCode arrivalAirportCode airlineId',populate:{path:'airlineId',select:'name'}}).populate({path:'flightSegments.flightId',select:'flightNumber departureAt departureAirportCode arrivalAirportCode airlineId',populate:{path:'airlineId',select:'name'}}).sort({createdAt:-1}).skip((query.page-1)*query.limit).limit(query.limit).lean().exec(),this.bookings.countDocuments(filter)]);
    // Round trips keep their flights in flightSegments; one-way bookings in flightId.
    const flightsOf=(b:any)=>b.type!==BookingType.FLIGHT?[]:(b.flightId?[b.flightId]:(b.flightSegments??[]).map((s:any)=>s.flightId)).filter((f:any)=>f&&f.flightNumber);
    return {items:items.map((b:any)=>{const flights=flightsOf(b);return {...this.toPublic(b),user:b.userId,provider:b.type===BookingType.HOTEL?b.hotelId:flights[0]?.airlineId??null,travelDate:b.type===BookingType.HOTEL?b.checkIn:flights[0]?.departureAt??null,flights:flights.map((f:any)=>({id:String(f._id),flightNumber:f.flightNumber,from:f.departureAirportCode,to:f.arrivalAirportCode,departureAt:f.departureAt}))};}),page:query.page,limit:query.limit,totalItems,totalPages:Math.ceil(totalItems/query.limit)};
  }

  async listForModerator(actor:AuthenticatedUser, page:number, limit:number, status?:BookingStatus) {
    if(actor.role!==UserRole.MODERATOR||!actor.moderatorProviderId||!actor.moderatorProviderType)throw new ForbiddenException('A provider moderator account is required.');
    let filter:any;
    if(actor.moderatorProviderType==='hotel')filter={type:BookingType.HOTEL,hotelId:new Types.ObjectId(actor.moderatorProviderId)};
    else {const flights=await this.flights.find({airlineId:new Types.ObjectId(actor.moderatorProviderId)}).select('_id').lean();filter={type:BookingType.FLIGHT,$or:[{flightId:{$in:flights.map(f=>f._id)}},{'flightSegments.flightId':{$in:flights.map(f=>f._id)}}]};}
    if(status)filter={...filter,status};
    const [items,totalItems]=await Promise.all([this.bookings.find(filter).populate('userId','name email').populate('hotelId','name').populate('flightId','flightNumber departureAirportCode arrivalAirportCode departureAt cabins').sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean().exec(),this.bookings.countDocuments(filter)]);
    const visibleFlights=actor.moderatorProviderType==='airline'?new Set((await this.flights.find({airlineId:actor.moderatorProviderId}).distinct('_id').exec()).map(id=>String(id))):null;
    return {items:items.map((b:any)=>({...this.toPublic(b),guest:b.userId,provider:b.type===BookingType.HOTEL?b.hotelId:b.flightId,flightSegments:b.flightSegments?.filter((segment:any)=>!visibleFlights||visibleFlights.has(String(segment.flightId)))})),page,limit,totalItems,totalPages:Math.ceil(totalItems/limit)};
  }

  async flightPassengerCsv(actor:AuthenticatedUser,flightId:string) {
    if(actor.role!==UserRole.MODERATOR||actor.moderatorProviderType!=='airline'||!actor.moderatorProviderId)throw new ForbiddenException('An airline moderator account is required.');
    // Validate first so a malformed ID is a 404 for this endpoint rather than a cast error.
    if(!Types.ObjectId.isValid(flightId)||!Types.ObjectId.isValid(actor.moderatorProviderId))throw new NotFoundException('Flight not found for this airline.');
    const flightObjectId=new Types.ObjectId(flightId);
    const flight=await this.flights.findOne({_id:flightObjectId,airlineId:new Types.ObjectId(actor.moderatorProviderId)}).lean();if(!flight)throw new NotFoundException('Flight not found for this airline.');
    const rows=await this.bookings.find({type:BookingType.FLIGHT,status:{$in:[...FLIGHT_BOOKING_VISIBLE_STATUSES]},$or:[{flightId:flightObjectId},{'flightSegments.flightId':flightObjectId}]}).populate('userId','name').lean();
    const escape=(v:unknown)=>`"${String(v??'').replace(/"/g,'""')}"`;
    const seatRows=await this.seatAssignments.find({flightId:flightObjectId}).lean();const seatOf=new Map(seatRows.map(a=>[`${a.bookingId}:${a.passengerIndex}`,a.seat]));
    const header=['Reference','Passenger','Cabin','Passenger Type','Status','Booking User','Seat'];
    return [header.map(escape).join(','),...rows.flatMap((b:any)=>{const leg=b.flightSegments?.find((s:any)=>String(s.flightId)===flightId);return b.flightPassengers.map((p:any,index:number)=>[b.reference,p.fullName,leg?.cabinCategory??b.cabinCategory,leg?.passengers?.[index]?.passengerType??p.passengerType,b.status,b.userId?.name,seatOf.get(`${b._id}:${index}`)??''].map(escape).join(','));})].join('\r\n');
  }

  /**
   * FLT-29: bookings on one flight, newest first. Ownership of the flight must be checked by the caller.
   * Round-trip bookings report the cabin and seats of the segment on this flight.
   */
  async listForFlight(flightId: string, page = 1, limit = 10, status?: BookingStatus) {
    const flightObjectId = new Types.ObjectId(flightId);
    const onFlight = { type: BookingType.FLIGHT, $or: [{ flightId: flightObjectId }, { 'flightSegments.flightId': flightObjectId }] };
    const filter = { ...onFlight, status: status ? status : { $in: [...FLIGHT_BOOKING_VISIBLE_STATUSES] } };
    const [rows, totalItems, statusCounts] = await Promise.all([
      this.bookings.find(filter).populate('userId', 'name email status').sort({ confirmedAt: -1, createdAt: -1, _id: -1 })
        .skip((page - 1) * limit).limit(limit).lean().exec(),
      this.bookings.countDocuments(filter).exec(),
      this.bookings.aggregate<{ _id: BookingStatus; bookings: number }>([
        { $match: { ...onFlight, status: { $in: [...FLIGHT_BOOKING_VISIBLE_STATUSES] } } },
        { $group: { _id: '$status', bookings: { $sum: 1 } } },
      ]).exec(),
    ]);
    const items = rows.map((booking: any) => {
      const segment = booking.flightSegments?.find((leg: any) => String(leg.flightId) === flightId);
      const segmentPassengers: Array<{ passengerType: string; seat: boolean }> | undefined = segment?.passengers;
      return {
        id: String(booking._id),
        reference: booking.reference,
        status: booking.status,
        cabinCategory: segment?.cabinCategory ?? booking.cabinCategory,
        seats: segment?.seats ?? booking.flightSeats,
        passengers: (booking.flightPassengers ?? []).map((passenger: any, index: number) => ({
          fullName: passenger.fullName,
          passengerType: segmentPassengers?.[index]?.passengerType ?? passenger.passengerType,
        })),
        bookedBy: booking.userId
          ? { name: booking.userId.status === 'deactivated' ? 'Deleted user' : booking.userId.name, email: booking.userId.status === 'deactivated' ? null : booking.userId.email }
          : null,
        roundTrip: (booking.flightSegments?.length ?? 0) > 1,
        confirmedAt: booking.confirmedAt,
        refundStatus: booking.refundStatus,
        refundAmount: booking.refundAmount,
      };
    });
    const counts = Object.fromEntries(FLIGHT_BOOKING_VISIBLE_STATUSES.map((s) => [s, statusCounts.find((c) => c._id === s)?.bookings ?? 0]));
    return { items, statusCounts: counts, page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) };
  }

  async cancellationQuote(userId: string, bookingId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found.');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId) }).lean().exec();
    if (!booking || booking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Only your confirmed bookings can be cancelled.');
    let eventDate: Date;
    let tiers: Array<{ daysBeforeDeparture?: number; daysBeforeCheckIn?: number; refundPercentage: number }>;
    if (booking.type === BookingType.HOTEL) {
      eventDate = this.parseDate(booking.checkIn!);
      tiers = booking.policySnapshot.cancellationTiers as typeof tiers;
      if (eventDate <= new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`)) throw new ConflictException('Hotel reservations can only be cancelled before the check-in date.');
    } else {
      const flight = booking.flightId ? await this.flights.findById(booking.flightId).lean().exec() : null;
      if (!flight || flight.departureAt <= new Date() || flight.status !== FlightStatus.SCHEDULED) throw new ConflictException('Flight bookings can only be cancelled before departure.');
      eventDate = flight.departureAt;
      tiers = booking.policySnapshot.cancellationTiers as typeof tiers;
    }
    const daysRemaining = Math.floor((eventDate.getTime() - Date.now()) / 86_400_000);
    const applicable = tiers.filter((tier) => (tier.daysBeforeCheckIn ?? tier.daysBeforeDeparture ?? 0) <= daysRemaining)
      .sort((a, b) => (b.daysBeforeCheckIn ?? b.daysBeforeDeparture ?? 0) - (a.daysBeforeCheckIn ?? a.daysBeforeDeparture ?? 0))[0];
    const refundPercentage = applicable?.refundPercentage ?? 0;
    return { bookingId: String(booking._id), reference: booking.reference, amount: booking.amount, currency: booking.currency, refundPercentage, refundAmount: Math.round(booking.amount * refundPercentage) / 100, status: booking.status };
  }

  async cancelConfirmed(userId: string, bookingId: string, refund: { amount: number; id: string | null; status: BookingRefundStatus }) {
    const session = await this.connection.startSession();
    const notifications: Array<{ recipient: string; type: NotificationType; title: string; message: string }> = [];
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId), status: BookingStatus.CONFIRMED }).session(session).exec();
        if (!booking) throw new ConflictException('Booking is no longer confirmed.');
        if (booking.type === BookingType.HOTEL) {
          for (const item of booking.items) for (const rate of item.nightlyPrices) {
            const released = await this.inventory.updateOne({ roomId: item.roomId, day: rate.day, bookedRooms: { $gte: item.rooms } }, { $inc: { bookedRooms: -item.rooms } }, { session }).exec();
            if (released.modifiedCount !== 1) throw new ConflictException('Hotel reservation inventory could not be released safely.');
          }
        } else if(booking.flightSegments?.length){
          for(const leg of booking.flightSegments)if(leg.seats>0)await this.adjustFlightSeats(leg.flightId.toString(),leg.cabinCategory,leg.seats,0,-leg.seats,session,'cancel');
        } else if (booking.flightSeats > 0 && booking.flightId && booking.cabinCategory) {
          await this.adjustFlightSeats(booking.flightId.toString(), booking.cabinCategory, booking.flightSeats, 0, -booking.flightSeats, session, 'cancel');
        }
        await this.releasePendingChange(booking, session);
        await this.seatAssignments.deleteMany({ bookingId: booking._id }, { session }).exec();
        const cancelledAt = new Date();
        booking.status = BookingStatus.CANCELLED;
        booking.cancelledAt = cancelledAt;
        if (refund.amount > 0) {
          booking.refundAmount = refund.amount;
          booking.refundStatus = refund.status;
          booking.stripeRefundId = refund.id;
          booking.refundRequestedAt = cancelledAt;
          if (refund.status === BookingRefundStatus.REFUNDED) booking.refundedAt = cancelledAt;
        }
        await booking.save({ session });
        notifications.push({ recipient: userId, type: NotificationType.BOOKING_CANCELLED, title: 'Booking cancelled', message: `Booking ${booking.reference} was cancelled.` });
        if (refund.amount > 0) notifications.push({ recipient: userId, type: NotificationType.REFUND_ISSUED, title: 'Refund started', message: `A ${refund.amount.toFixed(2)} ${booking.currency} refund is ${refund.status.toLowerCase()}.` });
      });
    } finally { await session.endSession(); }
    for (const notice of notifications) await this.notifications.create({ recipientUserId: notice.recipient, type: notice.type, title: notice.title, message: notice.message, entityType: 'booking', entityId: bookingId });
    return this.findMine(userId, bookingId);
  }

  async paymentContext(userId: string, bookingId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found.');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId) }).lean().exec();
    if (!booking) throw new NotFoundException('Booking not found.');
    if (booking.status !== BookingStatus.PENDING_PAYMENT || booking.expiresAt <= new Date()) throw new ConflictException('This booking is no longer available for payment.');
    return { id: booking._id.toString(), amount: booking.amount, currency: booking.currency, expiresAt: booking.expiresAt };
  }

  async recordPaymentIntent(userId: string, bookingId: string, paymentIntentId: string, paymentStatus: string) {
    const booking = await this.bookings.findOneAndUpdate(
      { _id: bookingId, userId: new Types.ObjectId(userId), status: BookingStatus.PENDING_PAYMENT, expiresAt: { $gt: new Date() } },
      { $set: { stripePaymentIntentId: paymentIntentId, stripePaymentStatus: paymentStatus } }, { new: true },
    ).lean().exec();
    if (!booking) throw new ConflictException('Booking hold expired before payment could begin.');
  }

  async recordPaymentIntentFromWebhook(bookingId: string, paymentIntentId: string, paymentStatus: string) {
    await this.bookings.updateOne(
      { _id: bookingId, stripePaymentIntentId: paymentIntentId, status: BookingStatus.PENDING_PAYMENT },
      { $set: { stripePaymentStatus: paymentStatus } },
    ).exec();
  }

  async confirmPayment(bookingId: string, paymentIntentId: string, amountReceived: number, currency: string) {
    const session = await this.connection.startSession();
    const resultHolder: { booking: HydratedDocument<Booking> | null; changed: boolean } = { booking: null, changed: false };
    try {
      await session.withTransaction(async () => {
        const existing = await this.bookings.findById(bookingId).session(session).exec();
        if (existing?.status === BookingStatus.CONFIRMED && existing.stripePaymentIntentId === paymentIntentId) { resultHolder.booking = existing; return; }
        const booking = existing?.status === BookingStatus.PENDING_PAYMENT && existing.expiresAt > new Date() ? existing : null;
        if (!booking) throw new ConflictException('Booking hold expired or is no longer pending payment.');
        if (Math.round(amountReceived) !== Math.round(booking.amount * 100) || currency.toUpperCase() !== booking.currency.toUpperCase()) throw new ConflictException('The succeeded payment does not match this booking amount and currency.');
        if (!booking.stripePaymentIntentId || booking.stripePaymentIntentId !== paymentIntentId) throw new ConflictException('This booking is not associated with that Stripe payment.');
        if (booking.type === BookingType.HOTEL) {
          for (const item of booking.items) for (const rate of item.nightlyPrices) {
            const result = await this.inventory.updateOne(
              { roomId: item.roomId, day: rate.day, heldRooms: { $gte: item.rooms } },
              { $inc: { heldRooms: -item.rooms, bookedRooms: item.rooms } }, { session },
            ).exec();
            if (result.modifiedCount !== 1) throw new ConflictException('The hotel inventory hold is no longer valid.');
          }
          await this.rooms.updateMany({ _id: { $in: booking.items.map((item) => item.roomId) } }, { $set: { everReserved: true } }, { session }).exec();
        } else if(booking.flightSegments?.length){
          for(const leg of booking.flightSegments)if(leg.seats>0)await this.adjustFlightSeats(leg.flightId.toString(),leg.cabinCategory,leg.seats,-leg.seats,leg.seats,session,'confirm');
        } else if (booking.flightSeats > 0 && booking.flightId && booking.cabinCategory) {
          await this.adjustFlightSeats(booking.flightId.toString(), booking.cabinCategory, booking.flightSeats, -booking.flightSeats, booking.flightSeats, session, 'confirm');
        }
        booking.status = BookingStatus.CONFIRMED;
        booking.reference = `TP-${randomReference()}`;
        booking.stripePaymentIntentId = paymentIntentId;
        booking.stripePaymentStatus = 'succeeded';
        booking.confirmedAt = new Date();
        resultHolder.booking = await booking.save({ session });
        resultHolder.changed = true;
      });
    } finally { await session.endSession(); }
    const confirmed = resultHolder.booking;
    if (confirmed && resultHolder.changed) {
      const details = confirmed.type === BookingType.HOTEL
        ? `hotel reservation for ${confirmed.checkIn} to ${confirmed.checkOut}`
        : `flight booking${confirmed.flightSegments?.length ? ` (${confirmed.flightSegments.map((leg) => `${leg.flightNumber}, ${leg.departureAirportCode} to ${leg.arrivalAirportCode}`).join('; ')})` : ''}`;
      await this.notifications.create({ recipientUserId: confirmed.userId.toString(), type: NotificationType.BOOKING_CONFIRMED, title: 'Booking confirmed', message: `Your ${details} (${confirmed.reference}) is confirmed. Total: ${confirmed.amount.toFixed(2)} ${confirmed.currency}.`, entityType: 'booking', entityId: confirmed._id.toString() });
    }
    return confirmed ? this.toPublic(confirmed) : null;
  }

  async recordLatePaymentRefund(bookingId: string, paymentIntentId: string, refundId: string | null, status: BookingRefundStatus, amount: number) {
    const booking = await this.bookings.findOneAndUpdate(
      { _id: bookingId, stripePaymentIntentId: paymentIntentId },
      { $set: { stripePaymentStatus: 'succeeded', refundStatus: status, stripeRefundId: refundId, refundAmount: amount, refundRequestedAt: new Date(), refundedAt: status === BookingRefundStatus.REFUNDED ? new Date() : null } },
      { new: true },
    ).exec();
    if (booking) await this.notifications.create({ recipientUserId: booking.userId.toString(), type: NotificationType.REFUND_ISSUED, title: status === BookingRefundStatus.REFUNDED ? 'Payment refunded' : 'Refund needs attention', message: status === BookingRefundStatus.REFUNDED ? 'The payment arrived after the booking hold expired and has been refunded.' : 'The payment arrived after the booking hold expired, but its refund needs attention.', entityType: 'booking', entityId: booking._id.toString() });
  }
  async recordRefundStatus(refundId:string,status:BookingRefundStatus){const booking=await this.bookings.findOneAndUpdate({stripeRefundId:refundId},{$set:{refundStatus:status,...(status===BookingRefundStatus.REFUNDED?{refundedAt:new Date()}:{})}},{new:true}).exec();
    // FLT-27: a refund of a lower fare after a flight change.
    if(!booking){const changed=await this.bookings.findOne({'changes.refundIds':refundId}).exec();if(changed){changed.changes=changed.changes.map(c=>c.refundIds?.includes(refundId)?{...c,refundStatus:status}:c);await changed.save();}return;}
    if(booking)await this.notifications.create({recipientUserId:booking.userId.toString(),type:NotificationType.REFUND_ISSUED,title:status==='Refunded'?'Refund completed':'Refund needs attention',message:`Your refund is ${status.toLowerCase()}.`,entityType:'booking',entityId:booking._id.toString()});}

  async expirePendingHolds() {
    const expired = await this.bookings.find({ status: BookingStatus.PENDING_PAYMENT, expiresAt: { $lte: new Date() } }).limit(100).lean().exec();
    for (const candidate of expired) {
      const session = await this.connection.startSession();
      try {
        await session.withTransaction(async () => {
          const booking = await this.bookings.findOneAndUpdate({ _id: candidate._id, status: BookingStatus.PENDING_PAYMENT, expiresAt: { $lte: new Date() } }, { $set: { status: BookingStatus.EXPIRED } }, { new: true, session }).exec();
          if (!booking) return;
          for (const item of booking.items) for (const rate of item.nightlyPrices) {
            const released = await this.inventory.updateOne({ roomId: item.roomId, day: rate.day, heldRooms: { $gte: item.rooms } }, { $inc: { heldRooms: -item.rooms } }, { session }).exec();
            if (released.modifiedCount !== 1) throw new ConflictException('Expired reservation inventory was already released or changed.');
          }
          if (booking.type === BookingType.FLIGHT && booking.flightSegments?.length) {
            for (const leg of booking.flightSegments) if (leg.seats > 0) await this.adjustFlightSeats(leg.flightId.toString(), leg.cabinCategory, leg.seats, -leg.seats, 0, session, 'release');
          } else if (booking.type === BookingType.FLIGHT && booking.flightSeats > 0 && booking.flightId && booking.cabinCategory) {
            await this.adjustFlightSeats(booking.flightId.toString(), booking.cabinCategory, booking.flightSeats, -booking.flightSeats, 0, session, 'release');
          }
        });
      } finally { await session.endSession(); }
    }
    return expired.length;
  }

  async completePastBookings() {
    const today = new Date().toISOString().slice(0, 10);
    const now = new Date();
    const [hotelResult, pastFlights] = await Promise.all([
      this.bookings.updateMany(
        { type: BookingType.HOTEL, status: BookingStatus.CONFIRMED, checkOut: { $lt: today } },
        { $set: { status: BookingStatus.COMPLETED } },
      ).exec(),
      this.flights.find({ arrivalAt: { $lte: now } }).select('_id').lean().exec(),
    ]);
    const flightResult = await this.bookings.updateMany(
      {
        type: BookingType.FLIGHT,
        status: BookingStatus.CONFIRMED,
        $or: [
          { flightId: { $in: pastFlights.map((flight) => flight._id) } },
          { $expr: { $and: [
            { $gt: [{ $size: { $ifNull: ['$flightSegments', []] } }, 0] },
            { $lte: [{ $arrayElemAt: ['$flightSegments.arrivalAt', -1] }, now] },
          ] } },
        ],
      },
      { $set: { status: BookingStatus.COMPLETED } },
    ).exec();
    return hotelResult.modifiedCount + flightResult.modifiedCount;
  }

  async markDepartedFlights() {
    const result = await this.flights.updateMany(
      { status: FlightStatus.SCHEDULED, departureAt: { $lte: new Date() } },
      { $set: { status: FlightStatus.DEPARTED } },
    ).exec();
    return result.modifiedCount;
  }

  private parseDate(value: string) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException('Dates must use YYYY-MM-DD format.');
    return date;
  }
  private ageAt(dateOfBirth: string, at: Date) {
    const birth = this.parseDate(dateOfBirth);
    if (birth >= at) throw new BadRequestException('Passenger date of birth must be before the flight departure.');
    let age = at.getUTCFullYear() - birth.getUTCFullYear();
    if (at.getUTCMonth() < birth.getUTCMonth() || (at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() < birth.getUTCDate())) age--;
    return age;
  }
  async cancelFlightForProvider(flightId:string,refunds:Map<string,{id:string|null;status:BookingRefundStatus;amount:number}>) {
    const session=await this.connection.startSession();const notices:Array<{userId:string;refund:{id:string|null;status:BookingRefundStatus;amount:number}}> = [];let changed=0;
    try{await session.withTransaction(async()=>{
      const flight=await this.flights.findOneAndUpdate({_id:flightId,status:{$in:[FlightStatus.SCHEDULED,FlightStatus.CANCELLED]}},{$set:{status:FlightStatus.CANCELLED}},{new:true,session}).exec();if(!flight)throw new ConflictException('Only a scheduled flight can be cancelled.');
      const bookings=await this.bookings.find({type:BookingType.FLIGHT,status:{$in:[BookingStatus.PENDING_PAYMENT,BookingStatus.CONFIRMED]},$or:[{flightId},{'flightSegments.flightId':flightId}]}).session(session).exec();
      for(const booking of bookings){
        if(booking.flightSegments?.length){for(const leg of booking.flightSegments)if(leg.seats>0){if(booking.status===BookingStatus.PENDING_PAYMENT)await this.adjustFlightSeats(leg.flightId.toString(),leg.cabinCategory,leg.seats,-leg.seats,0,session,'release');else await this.adjustFlightSeats(leg.flightId.toString(),leg.cabinCategory,leg.seats,0,-leg.seats,session,'provider-cancel');}}
        else if(booking.flightSeats>0&&booking.cabinCategory&&booking.flightId){if(booking.status===BookingStatus.PENDING_PAYMENT)await this.adjustFlightSeats(booking.flightId.toString(),booking.cabinCategory,booking.flightSeats,-booking.flightSeats,0,session,'release');else await this.adjustFlightSeats(booking.flightId.toString(),booking.cabinCategory,booking.flightSeats,0,-booking.flightSeats,session,'provider-cancel');}
        if(booking.status===BookingStatus.CONFIRMED){await this.releasePendingChange(booking,session);await this.seatAssignments.deleteMany({bookingId:booking._id},{session}).exec();}
        if(booking.status===BookingStatus.PENDING_PAYMENT){booking.status=BookingStatus.EXPIRED;}
        else {const refund=refunds.get(String(booking._id))??{id:null,status:BookingRefundStatus.FAILED,amount:booking.amount};const cancelledAt=new Date();booking.status=BookingStatus.CANCELLED;booking.cancelledAt=cancelledAt;booking.refundAmount=refund.amount;booking.refundStatus=refund.status;booking.stripeRefundId=refund.id;booking.refundRequestedAt=refund.id?cancelledAt:null;if(refund.status===BookingRefundStatus.REFUNDED)booking.refundedAt=cancelledAt;notices.push({userId:booking.userId.toString(),refund});}
        await booking.save({session});changed++;
      }
    });}finally{await session.endSession();}
    for(const notice of notices){await this.notifications.create({recipientUserId:notice.userId,type:NotificationType.BOOKING_CANCELLED,title:'Flight cancelled',message:'The airline cancelled your flight.',entityType:'flight',entityId:flightId});await this.notifications.create({recipientUserId:notice.userId,type:NotificationType.REFUND_ISSUED,title:notice.refund.status===BookingRefundStatus.FAILED?'Refund needs attention':'Flight refund started',message:`A ${notice.refund.amount.toFixed(2)} ${PLATFORM_CURRENCY} refund is ${notice.refund.status.toLowerCase()}.`,entityType:'flight',entityId:flightId});}
    return{flightId,status:FlightStatus.CANCELLED,bookingsUpdated:changed};
  }
  async confirmedFlightBookingIds(flightId:string){return this.bookings.find({type:BookingType.FLIGHT,status:BookingStatus.CONFIRMED,$or:[{flightId},{'flightSegments.flightId':flightId}]}).select('_id').lean().exec().then(rows=>rows.map(row=>String(row._id)));}
  async confirmedFlightUserIds(flightId:string){return this.bookings.find({type:BookingType.FLIGHT,status:BookingStatus.CONFIRMED,$or:[{flightId},{'flightSegments.flightId':flightId}]}).distinct('userId').exec().then(ids=>ids.map(id=>String(id)));}

  async notifyProviderStatusChange(providerType:'hotel'|'airline',providerId:string,active:boolean){
    let userIds:Types.ObjectId[];
    if(providerType==='hotel'){
      userIds=await this.bookings.distinct('userId',{type:BookingType.HOTEL,hotelId:new Types.ObjectId(providerId),status:BookingStatus.CONFIRMED}).exec();
    }else{
      const flightIds=await this.flights.distinct('_id',{airlineId:new Types.ObjectId(providerId)}).exec();
      userIds=flightIds.length?await this.bookings.distinct('userId',{type:BookingType.FLIGHT,status:BookingStatus.CONFIRMED,$or:[{flightId:{$in:flightIds}},{'flightSegments.flightId':{$in:flightIds}}]}).exec():[];
    }
    const type=active?NotificationType.PROVIDER_REACTIVATED:NotificationType.PROVIDER_SUSPENDED;
    const title=active?'Provider reactivated':'Provider deactivated';
    const message=active?'A provider associated with one of your bookings has been reactivated.':'A provider associated with one of your confirmed bookings was deactivated. Your existing confirmed booking remains valid.';
    await Promise.all(userIds.map(userId=>this.notifications.create({recipientUserId:String(userId),type,title,message,entityType:providerType,entityId:providerId})));
    return userIds.length;
  }

  /**
   * Price and passenger types for one flight leg: adults and children pay the cabin fare and
   * take a seat, infants pay 10% and sit on a lap (FLT-12), extra bags follow the airline's
   * limits and price (FLT-19, FLT-21). Shared by new bookings and flight changes (FLT-27).
   */
  private legQuote(
    flight: Pick<Flight, 'departureAt' | 'cabins'>,
    airline: Pick<Airline, 'maxExtraBags' | 'extraBagPrice'>,
    cabinCategory: string,
    travellers: Array<{ fullName: string; dateOfBirth: string; extraBags: number; extraBagWeightsKg: number[] }>,
  ) {
    const cabin = flight.cabins.find((item) => item.category === cabinCategory);
    if (!cabin) throw new BadRequestException('The selected cabin is not offered on a flight.');
    const passengers = travellers.map((passenger) => {
      const age = this.ageAt(passenger.dateOfBirth, flight.departureAt);
      const passengerType = age >= 12 ? 'adult' : age >= 2 ? 'child' : 'infant';
      if (passenger.extraBags > airline.maxExtraBags) throw new BadRequestException(`${passenger.fullName} exceeds the airline's extra baggage limit.`);
      if (passenger.extraBagWeightsKg.length !== passenger.extraBags) throw new BadRequestException(`Enter one weight for each extra bag for ${passenger.fullName}.`);
      if (passenger.extraBagWeightsKg.some((weight) => weight > cabin.maxBagWeightKg)) throw new BadRequestException(`Extra bags cannot exceed ${cabin.maxBagWeightKg} kg each.`);
      return { passengerType, seat: passengerType !== 'infant' };
    });
    const adults = passengers.filter((p) => p.passengerType === 'adult').length;
    const infants = passengers.filter((p) => p.passengerType === 'infant').length;
    if (adults < 1 || infants > adults) throw new BadRequestException('Each flight must include at least one adult and no more infants than adults.');
    const seats = passengers.filter((p) => p.seat).length;
    const fare = travellers.reduce((sum, _p, index) => sum + (passengers[index].passengerType === 'infant' ? cabin.price * 0.1 : cabin.price), 0);
    const baggage = travellers.reduce((sum, p) => sum + p.extraBags * airline.extraBagPrice, 0);
    return { cabin, passengers, seats, fare, baggage, amount: fare + baggage };
  }

  // ---------------------------------------------------------------------------------------
  // FLT-27: change a confirmed flight booking to another flight on the same route and cabin.
  // ---------------------------------------------------------------------------------------

  /** The user's confirmed flight booking and the leg being changed, which must not have departed. */
  private async changeContext(userId: string, bookingId: string, segmentIndex: number) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found.');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId), type: BookingType.FLIGHT }).lean().exec();
    if (!booking) throw new NotFoundException('Booking not found.');
    if (booking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Only confirmed flight bookings can be changed.');
    const segment = booking.flightSegments?.[segmentIndex];
    if (!segment) throw new BadRequestException('That flight is not part of this booking.');
    const current = await this.flights.findById(segment.flightId).lean().exec();
    if (!current || current.status !== FlightStatus.SCHEDULED || current.departureAt <= new Date()) throw new ConflictException('A flight can only be changed before it departs.');
    return { booking, segment };
  }

  /** The booking leg as it would be on another flight, and the fare difference. Throws when the flight is not a valid replacement. */
  private changeQuote(
    booking: Booking,
    segmentIndex: number,
    flight: Flight & { _id: Types.ObjectId },
    airline: Airline & { _id: Types.ObjectId },
  ) {
    const old = booking.flightSegments[segmentIndex];
    if (String(flight._id) === String(old.flightId)) throw new BadRequestException('Choose a different flight from the one you are booked on.');
    if (flight.departureAirportCode !== old.departureAirportCode || flight.arrivalAirportCode !== old.arrivalAirportCode) {
      throw new BadRequestException(`A booking can only move to another ${old.departureAirportCode} to ${old.arrivalAirportCode} flight.`);
    }
    const other = booking.flightSegments[segmentIndex === 0 ? 1 : 0];
    if (other && segmentIndex === 0 && flight.arrivalAt >= new Date(other.departureAt)) throw new BadRequestException('The new outbound flight must land before your return flight departs.');
    if (other && segmentIndex === 1 && flight.departureAt <= new Date(other.arrivalAt)) throw new BadRequestException('The new return flight must depart after your outbound flight lands.');
    const quote = this.legQuote(flight, airline, old.cabinCategory, booking.flightPassengers);
    const available = quote.cabin.seatCount - quote.cabin.bookedSeats - quote.cabin.heldSeats;
    const segment: BookingFlightSegment = {
      flightId: flight._id, airlineId: airline._id, cabinCategory: old.cabinCategory, seats: quote.seats,
      amount: roundMoney(quote.amount), baggageAmount: roundMoney(quote.baggage), flightNumber: flight.flightNumber,
      departureAirportCode: flight.departureAirportCode, arrivalAirportCode: flight.arrivalAirportCode,
      departureAt: flight.departureAt, arrivalAt: flight.arrivalAt, passengers: quote.passengers,
      cancellationTiers: airline.cancellationTiers,
      baggagePolicy: { extraBagPrice: airline.extraBagPrice, maxExtraBags: airline.maxExtraBags, freeBaggageBags: quote.cabin.freeBaggageBags, maxBagWeightKg: quote.cabin.maxBagWeightKg },
    };
    return { segment, seats: quote.seats, available, difference: roundMoney(quote.amount - old.amount) };
  }

  /** FLT-27: other flights on the same route with the same cabin and enough free seats, priced for this booking. */
  async changeOptions(userId: string, bookingId: string, segmentIndex = 0, date?: string) {
    const { booking, segment } = await this.changeContext(userId, bookingId, segmentIndex);
    const filter: Record<string, unknown> = {
      _id: { $ne: segment.flightId }, departureAirportCode: segment.departureAirportCode, arrivalAirportCode: segment.arrivalAirportCode,
      status: FlightStatus.SCHEDULED, departureAt: { $gt: new Date() }, 'cabins.category': segment.cabinCategory,
    };
    if (date) filter.departureLocalDate = date;
    const flights = await this.flights.find(filter).sort({ departureAt: 1 }).limit(60).lean().exec();
    const airlines = new Map(
      (await this.airlines.find({ _id: { $in: [...new Set(flights.map((f) => String(f.airlineId)))] }, status: AirlineStatus.ACTIVE }).lean().exec())
        .map((airline) => [String(airline._id), airline]),
    );
    const options: Array<Record<string, unknown>> = [];
    for (const flight of flights) {
      const airline = airlines.get(String(flight.airlineId));
      if (!airline) continue;
      let quote: ReturnType<BookingsService['changeQuote']>;
      try { quote = this.changeQuote(booking, segmentIndex, flight, airline); } catch { continue; }
      if (quote.available < quote.seats) continue;
      options.push({
        flightId: String(flight._id), flightNumber: flight.flightNumber, airlineName: airline.name,
        departureAirportCode: flight.departureAirportCode, arrivalAirportCode: flight.arrivalAirportCode,
        departureAt: flight.departureAt, arrivalAt: flight.arrivalAt, departureLocalDate: flight.departureLocalDate,
        seatsLeft: quote.available, amount: quote.segment.amount, difference: quote.difference,
      });
      if (options.length >= 30) break;
    }
    const pending = booking.pendingChange;
    return {
      bookingId: String(booking._id), segmentIndex, cabinCategory: segment.cabinCategory, currency: booking.currency,
      current: { flightId: String(segment.flightId), flightNumber: segment.flightNumber, departureAt: segment.departureAt, arrivalAt: segment.arrivalAt, amount: segment.amount },
      pendingChange: pending && pending.expiresAt > new Date() ? { flightNumber: pending.segment.flightNumber, difference: pending.difference, expiresAt: pending.expiresAt } : null,
      options,
    };
  }

  /** FLT-27: re-validate and price a change just before it is applied or paid for. */
  async quoteChange(userId: string, bookingId: string, segmentIndex: number, flightId: string) {
    const { booking } = await this.changeContext(userId, bookingId, segmentIndex);
    if (!Types.ObjectId.isValid(flightId)) throw new NotFoundException('Flight not found.');
    const flight = await this.flights.findOne({ _id: flightId, status: FlightStatus.SCHEDULED, departureAt: { $gt: new Date() } }).lean().exec();
    if (!flight) throw new NotFoundException('Scheduled flight not found.');
    const airline = await this.airlines.findOne({ _id: flight.airlineId, status: AirlineStatus.ACTIVE }).lean().exec();
    if (!airline) throw new NotFoundException('Active airline not found.');
    const quote = this.changeQuote(booking, segmentIndex, flight, airline);
    if (quote.available < quote.seats) throw new ConflictException('Not enough seats remain in this cabin on that flight.');
    return { ...quote, segmentIndex, currency: booking.currency, oldFlightId: String(booking.flightSegments[segmentIndex].flightId), pendingIntentId: booking.pendingChange?.paymentIntentId ?? null };
  }

  /**
   * FLT-27, no payment needed (same or lower fare): book the seats on the new flight, release
   * the old ones and update the booking in one transaction. Returns what must be refunded.
   */
  async applyChange(userId: string, bookingId: string, quote: Awaited<ReturnType<BookingsService['quoteChange']>>) {
    if (quote.difference > 0) throw new ConflictException('This change has a higher fare and must be paid for first.');
    const session = await this.connection.startSession();
    const holder: { booking: HydratedDocument<Booking> | null; change: BookingChange | null } = { booking: null, change: null };
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId), status: BookingStatus.CONFIRMED }).session(session).exec();
        if (!booking || String(booking.flightSegments[quote.segmentIndex]?.flightId) !== quote.oldFlightId) throw new ConflictException('The booking changed in the meantime. Reload it and try again.');
        await this.releasePendingChange(booking, session);
        if (quote.seats > 0) await this.adjustFlightSeats(String(quote.segment.flightId), quote.segment.cabinCategory, quote.seats, 0, quote.seats, session, 'hold');
        holder.change = await this.moveSegment(booking, quote.segmentIndex, quote.segment, quote.difference, null, session);
        holder.booking = await booking.save({ session });
      });
    } finally { await session.endSession(); }
    const booking = holder.booking!;
    const refundDue = roundMoney(-quote.difference);
    if (refundDue <= 0) await this.notifyChange(booking, holder.change!, 'No fare difference was due.');
    return { booking, changeIndex: booking.changes.length - 1, refundDue, ledger: booking.payments };
  }

  /**
   * FLT-27, higher fare: hold the seats on the new flight for 10 minutes while the traveller
   * pays the difference (PAY-02 rules). Any earlier unpaid change is released first.
   */
  async holdChange(userId: string, bookingId: string, quote: Awaited<ReturnType<BookingsService['quoteChange']>>) {
    const session = await this.connection.startSession();
    const changeId = new Types.ObjectId().toHexString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId), status: BookingStatus.CONFIRMED }).session(session).exec();
        if (!booking || String(booking.flightSegments[quote.segmentIndex]?.flightId) !== quote.oldFlightId) throw new ConflictException('The booking changed in the meantime. Reload it and try again.');
        await this.releasePendingChange(booking, session);
        if (quote.seats > 0) await this.adjustFlightSeats(String(quote.segment.flightId), quote.segment.cabinCategory, quote.seats, quote.seats, 0, session, 'hold');
        booking.pendingChange = {
          id: changeId, segmentIndex: quote.segmentIndex, flightId: quote.segment.flightId, cabinCategory: quote.segment.cabinCategory,
          seats: quote.seats, segment: quote.segment, passengerTypes: quote.segment.passengers.map((p) => p.passengerType),
          difference: quote.difference, expiresAt, paymentIntentId: null,
        };
        booking.markModified('pendingChange');
        await booking.save({ session });
      });
    } finally { await session.endSession(); }
    return { changeId, difference: quote.difference, expiresAt };
  }

  async recordChangeIntent(bookingId: string, changeId: string, paymentIntentId: string) {
    const updated = await this.bookings.updateOne(
      { _id: bookingId, 'pendingChange.id': changeId, 'pendingChange.expiresAt': { $gt: new Date() } },
      { $set: { 'pendingChange.paymentIntentId': paymentIntentId } },
    ).exec();
    if (updated.modifiedCount !== 1) throw new ConflictException('The seats for this change are no longer held. Choose the flight again.');
  }

  /** Release a held change straight away, e.g. when its payment could not be started. */
  async releaseChange(bookingId: string, changeId: string) {
    const session = await this.connection.startSession();
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findOne({ _id: bookingId, 'pendingChange.id': changeId }).session(session).exec();
        if (!booking) return;
        await this.releasePendingChange(booking, session);
        await booking.save({ session });
      });
    } finally { await session.endSession(); }
  }

  /** FLT-27: the fare difference was paid (Stripe webhook): turn the held seats into the booking's new flight. */
  async finalizeChange(bookingId: string, changeId: string, paymentIntentId: string, amountReceived: number, currency: string) {
    const session = await this.connection.startSession();
    const holder: { booking: HydratedDocument<Booking> | null; change: BookingChange | null } = { booking: null, change: null };
    try {
      await session.withTransaction(async () => {
        const booking = await this.bookings.findById(bookingId).session(session).exec();
        if (booking?.changes?.some((change) => change.paymentIntentId === paymentIntentId)) return; // webhook delivered twice
        const pending = booking?.pendingChange;
        if (!booking || booking.status !== BookingStatus.CONFIRMED || !pending || pending.id !== changeId || pending.paymentIntentId !== paymentIntentId) {
          throw new ConflictException('The flight change is no longer waiting for this payment.');
        }
        if (Math.round(amountReceived) !== Math.round(pending.difference * 100) || currency.toUpperCase() !== booking.currency.toUpperCase()) {
          throw new ConflictException('The payment does not match the fare difference.');
        }
        const segment = pending.segment;
        if (pending.seats > 0) await this.adjustFlightSeats(String(pending.flightId), pending.cabinCategory, pending.seats, -pending.seats, pending.seats, session, 'confirm');
        booking.pendingChange = null;
        holder.change = await this.moveSegment(booking, pending.segmentIndex, segment, pending.difference, paymentIntentId, session);
        holder.booking = await booking.save({ session });
      });
    } finally { await session.endSession(); }
    if (holder.booking && holder.change) await this.notifyChange(holder.booking, holder.change, `You paid ${holder.change.difference.toFixed(2)} ${holder.booking.currency} for the fare difference.`);
    return holder.booking ? this.toPublic(holder.booking) : null;
  }

  /** A fare-difference payment that arrived after its change could no longer be applied was refunded. */
  async recordChangePaymentRefund(bookingId: string, amount: number, status: BookingRefundStatus) {
    const booking = await this.bookings.findById(bookingId).select('userId currency').lean().exec();
    if (!booking) return;
    await this.notifications.create({
      recipientUserId: String(booking.userId), type: NotificationType.REFUND_ISSUED,
      title: status === BookingRefundStatus.FAILED ? 'Refund needs attention' : 'Flight change not completed',
      message: status === BookingRefundStatus.FAILED
        ? `Your ${amount.toFixed(2)} ${booking.currency} payment for a flight change arrived after the seats were released, and its refund needs attention.`
        : `Your ${amount.toFixed(2)} ${booking.currency} payment for a flight change arrived after the seats were released, so it is being refunded. Your booking was not changed.`,
      entityType: 'booking', entityId: bookingId,
    });
  }

  /** After a lower-fare change: store the Stripe refund on the change and on the payments it came from. */
  async recordChangeRefund(bookingId: string, changeIndex: number, refund: { ids: string[]; status: BookingRefundStatus; allocations: Array<{ intentId: string; amount: number }> }) {
    const booking = await this.bookings.findById(bookingId).exec();
    if (!booking || !booking.changes[changeIndex]) return;
    const changes = booking.changes.map((change, index) => index === changeIndex ? { ...change, refundIds: refund.ids, refundStatus: refund.status } : change);
    const payments = booking.payments.map((payment) => {
      const part = refund.allocations.filter((a) => a.intentId === payment.intentId).reduce((sum, a) => sum + a.amount, 0);
      return part ? { ...payment, refunded: roundMoney(payment.refunded + part) } : payment;
    });
    booking.changes = changes;
    booking.payments = payments;
    await booking.save();
    const change = changes[changeIndex];
    const refundText = refund.status === BookingRefundStatus.FAILED
      ? `The ${Math.abs(change.difference).toFixed(2)} ${booking.currency} fare difference could not be refunded automatically; it needs attention.`
      : `${Math.abs(change.difference).toFixed(2)} ${booking.currency} of the fare is being refunded to your card.`;
    await this.notifyChange(booking, change, refundText);
  }

  /** Release held seats of an unpaid change whose 10 minutes have passed (FLT-22 rules apply to changes too). */
  async expirePendingChanges() {
    const due = await this.bookings.find({ 'pendingChange.expiresAt': { $lte: new Date() } }).select('_id pendingChange').limit(100).lean().exec();
    for (const candidate of due) await this.releaseChange(String(candidate._id), candidate.pendingChange!.id).catch(() => this.logger.error('Could not release an expired flight change hold.'));
  }

  private async releasePendingChange(booking: HydratedDocument<Booking>, session: import('mongoose').ClientSession) {
    const pending = booking.pendingChange;
    if (!pending) return;
    if (pending.seats > 0) await this.adjustFlightSeats(String(pending.flightId), pending.cabinCategory, pending.seats, -pending.seats, 0, session, 'release');
    booking.pendingChange = null;
  }

  /** Put the new leg on the booking (seats on the new flight are already booked) and release the old leg's seats. */
  private async moveSegment(
    booking: HydratedDocument<Booking>, segmentIndex: number, segment: BookingFlightSegment, difference: number,
    paymentIntentId: string | null, session: import('mongoose').ClientSession,
  ): Promise<BookingChange> {
    const plain = (value: unknown) => (value && typeof (value as { toObject?: unknown }).toObject === 'function' ? (value as { toObject: () => unknown }).toObject() : value);
    const segments = booking.flightSegments.map((leg) => plain(leg) as BookingFlightSegment);
    const old = segments[segmentIndex];
    if (old.seats > 0) await this.adjustFlightSeats(String(old.flightId), old.cabinCategory, old.seats, 0, -old.seats, session, 'cancel');
    await this.seatAssignments.deleteMany({ bookingId: booking._id, flightId: old.flightId }, { session }).exec();
    // The first change starts the payment ledger with the original payment.
    const payments = booking.payments.length ? booking.payments.map((p) => ({ ...p })) : booking.stripePaymentIntentId ? [{ intentId: booking.stripePaymentIntentId, amount: roundMoney(booking.amount), refunded: 0 }] : [];
    if (paymentIntentId) payments.push({ intentId: paymentIntentId, amount: roundMoney(difference), refunded: 0 });
    segments[segmentIndex] = segment;
    booking.flightSegments = segments;
    booking.amount = roundMoney(segments.reduce((sum, leg) => sum + leg.amount, 0));
    booking.payments = payments;
    if (segmentIndex === 0) {
      booking.flightId = segment.flightId;
      booking.flightSeats = segment.seats;
    }
    // Passenger types follow the first leg; extra-bag prices are the sum over both legs.
    booking.flightPassengers = booking.flightPassengers.map((passenger, index) => {
      const p = plain(passenger) as Booking['flightPassengers'][number];
      return {
        ...p,
        passengerType: segmentIndex === 0 ? segment.passengers[index]?.passengerType ?? p.passengerType : p.passengerType,
        extraBaggagePrice: roundMoney(segments.reduce((sum, leg) => sum + p.extraBags * Number(leg.baggagePolicy?.extraBagPrice ?? 0), 0)),
      };
    });
    const snapshot = { ...(booking.policySnapshot ?? {}) } as Record<string, unknown>;
    const snapshotSegments = Array.isArray(snapshot.segments) ? [...(snapshot.segments as unknown[])] : [];
    snapshotSegments[segmentIndex] = { flightNumber: segment.flightNumber, cancellationTiers: segment.cancellationTiers, baggagePolicy: segment.baggagePolicy };
    snapshot.segments = snapshotSegments;
    if (segmentIndex === 0) snapshot.cancellationTiers = segment.cancellationTiers;
    booking.policySnapshot = snapshot;
    booking.markModified('policySnapshot');
    const change: BookingChange = {
      at: new Date(), segmentIndex, fromFlightNumber: old.flightNumber, fromDepartureAt: old.departureAt,
      toFlightNumber: segment.flightNumber, toDepartureAt: segment.departureAt, difference: roundMoney(difference),
      paymentIntentId, refundIds: [], refundStatus: null,
    };
    booking.changes = [...booking.changes.map((c) => ({ ...c })), change];
    return change;
  }

  private async notifyChange(booking: HydratedDocument<Booking>, change: BookingChange, money: string) {
    const airport = await this.referenceData.findAirportByCode(booking.flightSegments[change.segmentIndex].departureAirportCode);
    const when = airport ? `${utcToLocalDateTime(new Date(change.toDepartureAt), airport.timeZone).replace('T', ' ')} local time` : new Date(change.toDepartureAt).toISOString().slice(0, 16).replace('T', ' ');
    await this.notifications.create({
      recipientUserId: String(booking.userId), type: NotificationType.BOOKING_CHANGED, title: 'Flight changed',
      message: `Booking ${booking.reference} now uses flight ${change.toFlightNumber} departing ${when} (was ${change.fromFlightNumber}). ${money}`,
      entityType: 'booking', entityId: String(booking._id),
    });
  }

  // ---------------------------------------------------------------------------------------
  // FLT-28: seat selection on confirmed flight bookings.
  // ---------------------------------------------------------------------------------------

  private async ownFlightBooking(userId: string, bookingId: string) {
    if (!Types.ObjectId.isValid(bookingId)) throw new NotFoundException('Booking not found.');
    const booking = await this.bookings.findOne({ _id: bookingId, userId: new Types.ObjectId(userId), type: BookingType.FLIGHT }).lean().exec();
    if (!booking) throw new NotFoundException('Booking not found.');
    return booking;
  }

  /** FLT-28: the seat map of each booked cabin, with seats taken by others, and each passenger's seat. */
  async seats(userId: string, bookingId: string) {
    const booking = await this.ownFlightBooking(userId, bookingId);
    const flights = await this.flights.find({ _id: { $in: booking.flightSegments.map((leg) => leg.flightId) } }).lean().exec();
    const segments = await Promise.all(booking.flightSegments.map(async (leg, segmentIndex) => {
      const flight = flights.find((f) => String(f._id) === String(leg.flightId));
      const assignments = await this.seatAssignments.find({ flightId: leg.flightId }).select('bookingId passengerIndex seat').lean().exec();
      const taken = new Set(assignments.filter((a) => String(a.bookingId) !== String(booking._id)).map((a) => a.seat));
      const mine = assignments.filter((a) => String(a.bookingId) === String(booking._id));
      const cabin = flight ? seatMap(flight.cabins).find((c) => c.category === leg.cabinCategory) : undefined;
      return {
        segmentIndex, flightNumber: leg.flightNumber, departureAirportCode: leg.departureAirportCode, arrivalAirportCode: leg.arrivalAirportCode,
        departureAt: leg.departureAt, cabinCategory: leg.cabinCategory,
        editable: booking.status === BookingStatus.CONFIRMED && flight?.status === FlightStatus.SCHEDULED && flight.departureAt > new Date(),
        cabin: cabin ? { letters: cabin.letters, aisleAfter: cabin.aisleAfter, rows: cabin.rows.map((row) => ({ row: row.row, seats: row.seats.map((label) => ({ label, taken: taken.has(label) })) })) } : null,
        passengers: booking.flightPassengers.map((p, index) => ({
          index, fullName: p.fullName, passengerType: leg.passengers[index]?.passengerType ?? p.passengerType,
          needsSeat: leg.passengers[index]?.seat ?? p.passengerType !== 'infant',
          seat: mine.find((a) => a.passengerIndex === index)?.seat ?? null,
        })),
      };
    }));
    return { bookingId: String(booking._id), status: booking.status, segments };
  }

  /** FLT-28: give a passenger a seat in the booked cabin. The unique index on (flight, seat) settles races. */
  async assignSeat(userId: string, bookingId: string, input: { segmentIndex: number; passengerIndex: number; seat: string }) {
    const booking = await this.ownFlightBooking(userId, bookingId);
    if (booking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Seats can only be chosen on a confirmed booking.');
    const leg = booking.flightSegments[input.segmentIndex];
    if (!leg) throw new BadRequestException('That flight is not part of this booking.');
    const passenger = booking.flightPassengers[input.passengerIndex];
    if (!passenger) throw new BadRequestException('That passenger is not on this booking.');
    if (leg.passengers[input.passengerIndex]?.seat === false) throw new BadRequestException(`${passenger.fullName} is an infant and travels on an adult's lap without a seat.`);
    const flight = await this.flights.findById(leg.flightId).lean().exec();
    if (!flight || flight.status !== FlightStatus.SCHEDULED || flight.departureAt <= new Date()) throw new ConflictException('Seats can only be chosen before the flight departs.');
    const seat = input.seat.trim().toUpperCase();
    if (!cabinSeats(flight.cabins, leg.cabinCategory).has(seat)) throw new BadRequestException(`Seat ${seat} is not in the ${leg.cabinCategory} cabin of this flight.`);
    const holder = await this.seatAssignments.findOne({ flightId: leg.flightId, seat }).lean().exec();
    if (holder && String(holder.bookingId) === String(booking._id)) {
      if (holder.passengerIndex === input.passengerIndex) return this.seats(userId, bookingId);
      throw new ConflictException(`Seat ${seat} is already ${booking.flightPassengers[holder.passengerIndex]?.fullName ?? 'another passenger'}'s. Choose another seat.`);
    }
    if (holder) throw new ConflictException(`Seat ${seat} has just been taken. Choose another seat.`);
    try {
      await this.seatAssignments.findOneAndUpdate(
        { bookingId: booking._id, flightId: leg.flightId, passengerIndex: input.passengerIndex },
        { $set: { seat, cabinCategory: leg.cabinCategory, userId: booking.userId } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).exec();
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ConflictException(`Seat ${seat} has just been taken. Choose another seat.`);
      throw error;
    }
    // A flight change between the checks above and the write would leave a seat on the old flight.
    const still = await this.bookings.exists({ _id: booking._id, status: BookingStatus.CONFIRMED, [`flightSegments.${input.segmentIndex}.flightId`]: leg.flightId });
    if (!still) {
      await this.seatAssignments.deleteOne({ bookingId: booking._id, flightId: leg.flightId, passengerIndex: input.passengerIndex }).exec();
      throw new ConflictException('The booking changed in the meantime. Reload it and choose again.');
    }
    return this.seats(userId, bookingId);
  }

  private async adjustFlightSeats(flightId: string, category: string, seats: number, heldDelta: number, bookedDelta: number, session: import('mongoose').ClientSession, operation: 'hold' | 'confirm' | 'release' | 'cancel' | 'provider-cancel') {
    const cabinCondition = operation === 'hold'
      ? { $gte: [{ $subtract: [{ $subtract: ['$$c.seatCount', '$$c.bookedSeats'] }, '$$c.heldSeats'] }, seats] }
      : operation === 'cancel' || operation === 'provider-cancel' ? { $gte: ['$$c.bookedSeats', seats] } : { $gte: ['$$c.heldSeats', seats] };
    const matchingCabins = { $filter: { input: '$cabins', as: 'c', cond: { $and: [{ $eq: ['$$c.category', category] }, cabinCondition] } } };
    const flightFilter: Record<string, unknown> = { _id: flightId, $expr: { $gt: [{ $size: matchingCabins }, 0] } };
    if (operation !== 'release' && operation !== 'provider-cancel') Object.assign(flightFilter, { status: FlightStatus.SCHEDULED, departureAt: { $gt: new Date() } });
    const updated = await this.flights.updateOne(
      flightFilter,
      [{ $set: { cabins: { $map: { input: '$cabins', as: 'c', in: { $cond: [{ $eq: ['$$c.category', category] }, { $mergeObjects: ['$$c', { heldSeats: { $add: ['$$c.heldSeats', heldDelta] }, bookedSeats: { $add: ['$$c.bookedSeats', bookedDelta] } }] }, '$$c'] } } } } }],
      { session },
    ).exec();
    if (updated.modifiedCount !== 1) throw new ConflictException(operation === 'hold' ? 'Not enough seats remain in this cabin.' : 'The flight seat hold is no longer valid.');
  }
  private dateRange(start: string, end: string) {
    const first = this.parseDate(start).getTime(); const last = this.parseDate(end).getTime(); const days: string[] = [];
    for (let time = first; time < last; time += 86_400_000) days.push(new Date(time).toISOString().slice(0, 10));
    return days;
  }
  /**
   * Plain JSON shape of a booking with `id` instead of `_id`. Accepts a lean object or a
   * Mongoose document: spreading a document directly copies its internals (including the
   * database client), which cannot be serialised and made every hold request fail with 500.
   */
  private toPublic(booking: Record<string, any>) {
    const plain = typeof booking.toObject === 'function' ? booking.toObject() : booking;
    const { _id, __v, ...fields } = plain;
    return { id: String(_id), ...fields };
  }
}

function roundMoney(value: number) { return Math.round(value * 100) / 100; }

function randomReference() { return randomBytes(6).toString('hex').toUpperCase(); }

function makePdf(lines:string[]):Buffer {
  const safe=(value:string)=>value.replace(/[^\x20-\x7e]/g,'?').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  const content=`BT\n/F1 12 Tf\n50 760 Td\n${lines.map(line=>`(${safe(line)}) Tj\n0 -22 Td`).join('\n')}\nET`;
  const stream=Buffer.from(content,'latin1');
  const objects=[
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>','ascii'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>','ascii'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','ascii'),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','ascii'),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`,'ascii'),stream,Buffer.from('\nendstream','ascii')]),
  ];
  const chunks:Buffer[]=[Buffer.from('%PDF-1.4\n','ascii')];const offsets=[0];let position=chunks[0].length;
  objects.forEach((object,index)=>{offsets.push(position);const chunk=Buffer.concat([Buffer.from(`${index+1} 0 obj\n`,'ascii'),object,Buffer.from('\nendobj\n','ascii')]);chunks.push(chunk);position+=chunk.length;});
  const xrefOffset=position;const xref=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(offset=>`${String(offset).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  chunks.push(Buffer.from(xref,'ascii'));return Buffer.concat(chunks);
}
