import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReferenceDataService } from '../reference-data/reference-data.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { AirlinesService } from './airlines.service';
import { CreateFlightDto } from './dto/create-flight.dto';
import { FlightSortBy, SearchFlightsDto } from './dto/search-flights.dto';
import { UpdateFlightDto } from './dto/update-flight.dto';
import {
  Flight,
  FlightCabin,
  FlightStatus,
} from './schemas/flight.schema';
import { AirlineStatus } from './schemas/airline.schema';
import { localDateTimeToUtc, utcToLocalDateTime } from './local-time';
import { BookingsService } from '../bookings/bookings.service';
import { PaymentsService } from '../payments/payments.service';
import { BookingRefundStatus, BookingStatus } from '../bookings/schemas/booking.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';

@Injectable()
export class FlightsService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    private readonly airlines: AirlinesService,
    private readonly referenceData: ReferenceDataService,
    private readonly bookings:BookingsService,
    private readonly payments:PaymentsService,
    private readonly notifications:NotificationsService,
  ) {}

  async create(dto: CreateFlightDto, actor: AuthenticatedUser) {
    const airline = await this.airlines.requireModeratorAirline(actor);
    const [departureAirport, arrivalAirport] = await Promise.all([
      this.referenceData.findAirportByCode(dto.departureAirportCode),
      this.referenceData.findAirportByCode(dto.arrivalAirportCode),
    ]);
    if (!departureAirport || !arrivalAirport) {
      throw new BadRequestException('Both airports must exist in the reference-data list.');
    }
    if (departureAirport.iataCode === arrivalAirport.iataCode) {
      throw new BadRequestException('Departure and arrival airports must be different.');
    }
    const departureAt = localDateTimeToUtc(
      dto.departureLocalDateTime,
      departureAirport.timeZone,
    );
    const arrivalAt = localDateTimeToUtc(
      dto.arrivalLocalDateTime,
      arrivalAirport.timeZone,
    );
    if (departureAt.getTime() <= Date.now()) {
      throw new BadRequestException('Departure must be in the future.');
    }
    if (arrivalAt <= departureAt) {
      throw new BadRequestException('Arrival must be after departure.');
    }

    try {
      const flight = await this.flights.create({
        airlineId: airline._id,
        flightNumber: dto.flightNumber.trim().toUpperCase(),
        departureAirportCode: departureAirport.iataCode,
        arrivalAirportCode: arrivalAirport.iataCode,
        departureAt,
        arrivalAt,
        departureLocalDate: dto.departureLocalDateTime.slice(0, 10),
        status: FlightStatus.SCHEDULED,
        cabins: dto.cabins.map((cabin) => ({
          ...cabin,
          bookedSeats: 0,
          heldSeats: 0,
        })),
      });
      return this.findDetailed(flight.id);
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('This airline already has that flight number on that departure date.');
      }
      throw error;
    }
  }

  async update(flightId: string, dto: UpdateFlightDto, actor: AuthenticatedUser) {
    const airline = await this.airlines.requireModeratorAirline(actor);
    const flight = await this.findOwnedScheduled(flightId, airline.id);
    const [departureAirport, arrivalAirport] = await Promise.all([
      this.referenceData.findAirportByCode(flight.departureAirportCode),
      this.referenceData.findAirportByCode(flight.arrivalAirportCode),
    ]);
    if (!departureAirport || !arrivalAirport) {
      throw new BadRequestException('Flight airport reference data is missing.');
    }

    const departureAt = dto.departureLocalDateTime
      ? localDateTimeToUtc(dto.departureLocalDateTime, departureAirport.timeZone)
      : flight.departureAt;
    const arrivalAt = dto.arrivalLocalDateTime
      ? localDateTimeToUtc(dto.arrivalLocalDateTime, arrivalAirport.timeZone)
      : flight.arrivalAt;
    if (departureAt.getTime() <= Date.now()) {
      throw new BadRequestException('Departure must be in the future.');
    }
    if (arrivalAt <= departureAt) {
      throw new BadRequestException('Arrival must be after departure.');
    }

    let cabins: FlightCabin[] | undefined;
    if (dto.cabins) {
      for(const existing of flight.cabins){const replacement=dto.cabins.find(item=>item.category===existing.category);if(!replacement&&(existing.bookedSeats>0||existing.heldSeats>0))throw new ConflictException('A cabin with booked or held seats cannot be removed.');}
      cabins = dto.cabins.map((cabin) => {
        const existing = flight.cabins.find((item) => item.category === cabin.category);
        const bookedSeats = existing?.bookedSeats ?? 0;
        const heldSeats = existing?.heldSeats ?? 0;
        if (cabin.seatCount < bookedSeats + heldSeats) {
          throw new ConflictException('Seat count cannot be lower than seats already booked or held.');
        }
        return { ...cabin, bookedSeats, heldSeats } as FlightCabin;
      });
    }
    const update: Record<string, unknown> = { departureAt, arrivalAt };
    if (dto.departureLocalDateTime) {
      update.departureLocalDate = dto.departureLocalDateTime.slice(0, 10);
    }
    if (cabins) update.cabins = cabins;
    let updated;
    try{updated = await this.flights
      .findOneAndUpdate(
        { _id: flight._id, airlineId: airline._id, status: FlightStatus.SCHEDULED },
        { $set: update },
        { new: true, runValidators: true },
      )
      .exec();}catch(error:any){if(error?.code===11000)throw new ConflictException('This airline already has that flight number on that departure date.');throw error;}
    if (!updated) throw new ConflictException('Flight changed; reload and try again.');
    if(departureAt.getTime()!==flight.departureAt.getTime()||arrivalAt.getTime()!==flight.arrivalAt.getTime()){
      const users=await this.bookings.confirmedFlightUserIds(flightId);
      await Promise.all(users.map(recipientUserId=>this.notifications.create({recipientUserId,type:NotificationType.FLIGHT_SCHEDULE_CHANGED,title:'Flight schedule changed',message:`Flight ${flight.flightNumber} has a new schedule. Review your booking for the updated local departure and arrival times.`,entityType:'flight',entityId:flightId})));
    }
    return this.findDetailed(updated.id);
  }

  async cancel(flightId:string,actor:AuthenticatedUser,confirmed:boolean){
    if(!confirmed)throw new BadRequestException('Confirm the flight cancellation first.');
    const airline=await this.airlines.requireModeratorAirline(actor);if(!Types.ObjectId.isValid(flightId))throw new NotFoundException('Flight not found.');
    const flight=await this.flights.findOne({_id:flightId,airlineId:airline._id,status:FlightStatus.SCHEDULED}).lean();if(!flight)throw new NotFoundException('Scheduled flight not found for this airline.');
    if(flight.departureAt<=new Date())throw new ConflictException('A flight cannot be cancelled after departure.');
    const ids=await this.bookings.confirmedFlightBookingIds(flightId);const refunds=new Map<string,{id:string|null;status:BookingRefundStatus;amount:number}>();
    for(const bookingId of ids)refunds.set(bookingId,await this.payments.refundProviderCancellation(bookingId));
    return this.bookings.cancelFlightForProvider(flightId,refunds);
  }

  async search(query: SearchFlightsDto): Promise<any> {
    if(query.returnDate){if(query.returnDate<query.departureDate)throw new BadRequestException('Return date cannot be before the outbound date.');const outbound:any=await this.search({...query,returnDate:undefined});const inbound:any=await this.search({...query,departureAirportCode:query.arrivalAirportCode,arrivalAirportCode:query.departureAirportCode,departureDate:query.returnDate,returnDate:undefined});return{roundTrip:true,outbound:outbound.items,return:inbound.items,outboundPage:{page:outbound.page,limit:outbound.limit,totalItems:outbound.totalItems,totalPages:outbound.totalPages},returnPage:{page:inbound.page,limit:inbound.limit,totalItems:inbound.totalItems,totalPages:inbound.totalPages},noFlightsFound:outbound.items.length===0||inbound.items.length===0};}
    if (query.departureAirportCode === query.arrivalAirportCode) {
      throw new BadRequestException('Departure and arrival airports must be different.');
    }
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new BadRequestException('Minimum price cannot exceed maximum price.');
    }
    const [departureAirport, arrivalAirport] = await Promise.all([
      this.referenceData.findAirportByCode(query.departureAirportCode),
      this.referenceData.findAirportByCode(query.arrivalAirportCode),
    ]);
    if (!departureAirport) throw new BadRequestException('Departure airport is not supported.');
    if (!arrivalAirport) throw new BadRequestException('Arrival airport is not supported.');
    const now = new Date();
    await this.flights.updateMany(
      { status: FlightStatus.SCHEDULED, departureAt: { $lte: now } },
      { $set: { status: FlightStatus.DEPARTED } },
    );
    const activeAirlines = await this.airlines.listActive();
    const activeAirlineIds = activeAirlines.map((item) => item._id);
    const candidates = await this.flights
      .find({
        airlineId: { $in: activeAirlineIds },
        departureAirportCode: query.departureAirportCode,
        arrivalAirportCode: query.arrivalAirportCode,
        departureLocalDate: query.departureDate,
        departureAt: { $gt: now },
        status: FlightStatus.SCHEDULED,
      })
      .lean()
      .exec();

    const airlineById = new Map(activeAirlines.map((airline) => [airline._id.toString(), airline]));
    const result = candidates.flatMap((flight) => {
      const cabins = flight.cabins
        .filter((cabin) =>
          (!query.cabin || cabin.category === query.cabin) &&
          cabin.seatCount - cabin.bookedSeats - cabin.heldSeats >= query.passengers &&
          (query.minPrice === undefined || cabin.price >= query.minPrice) &&
          (query.maxPrice === undefined || cabin.price <= query.maxPrice),
        )
        .map((cabin) => ({
          category: cabin.category,
          price: cabin.price,
          seatsRemaining: cabin.seatCount - cabin.bookedSeats - cabin.heldSeats,
          freeBaggageBags: cabin.freeBaggageBags,
          maxBagWeightKg: cabin.maxBagWeightKg,
        }));
      if (cabins.length === 0) return [];
      const airline = airlineById.get(flight.airlineId.toString());
      if (!airline) return [];
      return [{
        id: flight._id.toString(),
        airline: { id: airline._id.toString(), name: airline.name, code: airline.code },
        flightNumber: flight.flightNumber,
        departureAirportCode: flight.departureAirportCode,
        arrivalAirportCode: flight.arrivalAirportCode,
        departureAt: flight.departureAt,
        arrivalAt: flight.arrivalAt,
        // GEN-06: times at each airport, alongside the UTC instants.
        departureLocalDateTime: utcToLocalDateTime(flight.departureAt, departureAirport.timeZone),
        arrivalLocalDateTime: utcToLocalDateTime(flight.arrivalAt, arrivalAirport.timeZone),
        departureTimeZone: departureAirport.timeZone,
        arrivalTimeZone: arrivalAirport.timeZone,
        durationMinutes: Math.round((flight.arrivalAt.getTime() - flight.departureAt.getTime()) / 60000),
        cabins,
      }];
    });

    result.sort((a, b) => {
      if (query.sortBy === FlightSortBy.PRICE) {
        return Math.min(...a.cabins.map((item) => item.price)) - Math.min(...b.cabins.map((item) => item.price));
      }
      if (query.sortBy === FlightSortBy.DURATION) return a.durationMinutes - b.durationMinutes;
      return a.departureAt.getTime() - b.departureAt.getTime();
    });
    const totalItems=result.length;return {items:result.slice((query.page-1)*query.limit,query.page*query.limit),page:query.page,limit:query.limit,totalItems,totalPages:Math.ceil(totalItems/query.limit)};
  }

  async findDetailed(flightId: string) {
    if (!Types.ObjectId.isValid(flightId)) throw new NotFoundException('Flight not found.');
    await this.flights.updateOne(
      { _id: flightId, status: FlightStatus.SCHEDULED, departureAt: { $lte: new Date() } },
      { $set: { status: FlightStatus.DEPARTED } },
    );
    const flight = await this.flights.findById(flightId).lean().exec();
    if (!flight) throw new NotFoundException('Flight not found.');
    const [airline, departureAirport, arrivalAirport] = await Promise.all([
      this.airlines.findById(flight.airlineId.toString()),
      this.referenceData.findAirportByCode(flight.departureAirportCode),
      this.referenceData.findAirportByCode(flight.arrivalAirportCode),
    ]);
    if (!airline || airline.status !== AirlineStatus.ACTIVE || !departureAirport || !arrivalAirport) {
      throw new NotFoundException('Flight not found.');
    }
    return {
      id: flight._id.toString(),
      // FLT-17, FLT-08: the booking form needs the extra-baggage rules and the cancellation policy.
      airline: { id: airline._id.toString(), name: airline.name, code: airline.code, logoUrl: airline.logoUrl, cancellationTiers: airline.cancellationTiers, extraBagPrice: airline.extraBagPrice, maxExtraBags: airline.maxExtraBags },
      flightNumber: flight.flightNumber,
      status: flight.status,
      departureAirport: departureAirport,
      arrivalAirport: arrivalAirport,
      departureAt: flight.departureAt,
      arrivalAt: flight.arrivalAt,
      departureLocalTime: this.formatLocal(flight.departureAt, departureAirport.timeZone),
      arrivalLocalTime: this.formatLocal(flight.arrivalAt, arrivalAirport.timeZone),
      departureLocalDateTime: utcToLocalDateTime(flight.departureAt, departureAirport.timeZone),
      arrivalLocalDateTime: utcToLocalDateTime(flight.arrivalAt, arrivalAirport.timeZone),
      durationMinutes: Math.round((flight.arrivalAt.getTime() - flight.departureAt.getTime()) / 60000),
      cabins: flight.cabins.map((cabin) => ({
        category: cabin.category,
        price: cabin.price,
        seatsRemaining: cabin.seatCount - cabin.bookedSeats - cabin.heldSeats,
        freeBaggageBags: cabin.freeBaggageBags,
        maxBagWeightKg: cabin.maxBagWeightKg,
      })),
    };
  }

  /**
   * FLT-29: an airline moderator's view of one of their flights (any status), with seat
   * counts per cabin and the flight's bookings. Other airlines' flights look like 404s.
   */
  async bookingsForModerator(flightId: string, actor: AuthenticatedUser, query: { page: number; limit: number; status?: BookingStatus }) {
    const airline = await this.airlines.requireModeratorAirline(actor);
    if (!Types.ObjectId.isValid(flightId)) throw new NotFoundException('Flight not found for this airline.');
    const flight = await this.flights.findOne({ _id: flightId, airlineId: airline._id }).lean().exec();
    if (!flight) throw new NotFoundException('Flight not found for this airline.');
    const [departureAirport, arrivalAirport, bookings] = await Promise.all([
      this.referenceData.findAirportByCode(flight.departureAirportCode),
      this.referenceData.findAirportByCode(flight.arrivalAirportCode),
      this.bookings.listForFlight(flightId, query.page, query.limit, query.status),
    ]);
    // A Scheduled flight whose departure time has passed is reported as Departed (FLT-30).
    const status = flight.status === FlightStatus.SCHEDULED && flight.departureAt <= new Date() ? FlightStatus.DEPARTED : flight.status;
    return {
      flight: {
        id: flight._id.toString(),
        flightNumber: flight.flightNumber,
        status,
        departureAirportCode: flight.departureAirportCode,
        arrivalAirportCode: flight.arrivalAirportCode,
        departureAt: flight.departureAt,
        arrivalAt: flight.arrivalAt,
        departureLocalTime: departureAirport ? this.formatLocal(flight.departureAt, departureAirport.timeZone) : null,
        arrivalLocalTime: arrivalAirport ? this.formatLocal(flight.arrivalAt, arrivalAirport.timeZone) : null,
        cabins: flight.cabins.map((cabin) => ({
          category: cabin.category,
          seatCount: cabin.seatCount,
          bookedSeats: cabin.bookedSeats,
          heldSeats: cabin.heldSeats,
          seatsRemaining: cabin.seatCount - cabin.bookedSeats - cabin.heldSeats,
        })),
      },
      bookings,
    };
  }

  /**
   * FLT-03/FLT-05/FLT-29: the airline moderator's own flights. Upcoming flights come first
   * (soonest first), then past and cancelled ones (most recent first).
   */
  async listMine(actor: AuthenticatedUser, query: { page: number; limit: number; status?: FlightStatus }) {
    const airline = await this.airlines.requireModeratorAirline(actor);
    const now = new Date();
    // A Scheduled flight whose departure time has passed is Departed (FLT-30).
    await this.flights.updateMany({ airlineId: airline._id, status: FlightStatus.SCHEDULED, departureAt: { $lte: now } }, { $set: { status: FlightStatus.DEPARTED } }).exec();
    const match: Record<string, unknown> = { airlineId: airline._id };
    if (query.status) match.status = query.status;
    const [rows, totalItems] = await Promise.all([
      this.flights.aggregate([
        { $match: match },
        { $addFields: { past: { $or: [{ $lte: ['$departureAt', now] }, { $ne: ['$status', FlightStatus.SCHEDULED] }] }, at: { $toLong: '$departureAt' } } },
        { $addFields: { sortKey: { $cond: ['$past', { $multiply: ['$at', -1] }, '$at'] } } },
        { $sort: { past: 1, sortKey: 1, _id: 1 } },
        { $skip: (query.page - 1) * query.limit },
        { $limit: query.limit },
      ]).exec(),
      this.flights.countDocuments(match).exec(),
    ]);
    const counts = await this.flights.aggregate<{ _id: FlightStatus; n: number }>([{ $match: { airlineId: airline._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]).exec();
    const items = await Promise.all(rows.map((flight) => this.moderatorView(flight)));
    return {
      items,
      statusCounts: Object.fromEntries(Object.values(FlightStatus).map((s) => [s, counts.find((c) => c._id === s)?.n ?? 0])),
      page: query.page, limit: query.limit, totalItems, totalPages: Math.ceil(totalItems / query.limit),
    };
  }

  /** FLT-05: one of the moderator's own flights with the values the edit form needs. */
  async getMine(flightId: string, actor: AuthenticatedUser) {
    const airline = await this.airlines.requireModeratorAirline(actor);
    if (!Types.ObjectId.isValid(flightId)) throw new NotFoundException('Flight not found for this airline.');
    await this.flights.updateOne({ _id: flightId, status: FlightStatus.SCHEDULED, departureAt: { $lte: new Date() } }, { $set: { status: FlightStatus.DEPARTED } }).exec();
    const flight = await this.flights.findOne({ _id: flightId, airlineId: airline._id }).lean().exec();
    if (!flight) throw new NotFoundException('Flight not found for this airline.');
    return this.moderatorView(flight);
  }

  private async moderatorView(flight: Record<string, any>) {
    const [departureAirport, arrivalAirport] = await Promise.all([
      this.referenceData.findAirportByCode(flight.departureAirportCode),
      this.referenceData.findAirportByCode(flight.arrivalAirportCode),
    ]);
    const cabins = (flight.cabins as FlightCabin[]).map((cabin) => ({
      category: cabin.category,
      seatCount: cabin.seatCount,
      price: cabin.price,
      freeBaggageBags: cabin.freeBaggageBags,
      maxBagWeightKg: cabin.maxBagWeightKg,
      bookedSeats: cabin.bookedSeats,
      heldSeats: cabin.heldSeats,
      seatsRemaining: cabin.seatCount - cabin.bookedSeats - cabin.heldSeats,
    }));
    return {
      id: String(flight._id),
      flightNumber: flight.flightNumber,
      status: flight.status,
      departureAirportCode: flight.departureAirportCode,
      arrivalAirportCode: flight.arrivalAirportCode,
      departureAt: flight.departureAt,
      arrivalAt: flight.arrivalAt,
      departureLocalDateTime: departureAirport ? utcToLocalDateTime(flight.departureAt, departureAirport.timeZone) : null,
      arrivalLocalDateTime: arrivalAirport ? utcToLocalDateTime(flight.arrivalAt, arrivalAirport.timeZone) : null,
      durationMinutes: Math.round((new Date(flight.arrivalAt).getTime() - new Date(flight.departureAt).getTime()) / 60000),
      cabins,
      // FLT-05/FLT-06: only Scheduled flights that have not departed can be edited or cancelled.
      editable: flight.status === FlightStatus.SCHEDULED && new Date(flight.departureAt) > new Date(),
    };
  }

  private async findOwnedScheduled(flightId: string, airlineId: string) {
    if (!Types.ObjectId.isValid(flightId)) throw new NotFoundException('Flight not found.');
    const flight = await this.flights.findOne({
      _id: flightId,
      airlineId,
      status: FlightStatus.SCHEDULED,
      departureAt: { $gt: new Date() },
    }).exec();
    if (!flight) throw new NotFoundException('Scheduled flight not found.');
    return flight;
  }

  private formatLocal(date: Date, timeZone: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error &&
      (error as { code?: unknown }).code === 11000;
  }
}
