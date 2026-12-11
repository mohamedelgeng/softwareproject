import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserRole, UserStatus } from '../accounts/schemas/user.schema';
import { ContentReport, ReportStatus } from '../admin/schemas/content-report.schema';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Booking, BookingStatus, BookingType } from '../bookings/schemas/booking.schema';
import { Airline, AirlineStatus } from '../flights/schemas/airline.schema';
import { Flight, FlightStatus } from '../flights/schemas/flight.schema';
import { HotelReview } from '../hotels/schemas/hotel-review.schema';
import { Hotel, HotelStatus } from '../hotels/schemas/hotel.schema';
import { RoomInventory } from '../hotels/schemas/room-inventory.schema';
import { Room } from '../hotels/schemas/room.schema';
import { PLATFORM_CURRENCY } from '../reference-data/reference-data.constants';

const DAY_MS = 86_400_000;
const round = (n: number) => Math.round(n * 100) / 100;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The selected period and the one before it, as whole UTC days ending today. */
type Period = { days: number; from: Date; to: Date; previousFrom: Date; dayKeys: string[] };

/** One paid booking, reduced to what the dashboards need: the part of it that belongs to the provider being measured. */
type Sale = {
  id: string; type: BookingType; providerId: string; amount: number; refund: number; units: number;
  confirmedAt: Date | null; refundAt: Date | null; cancelledAt: Date | null; createdAt: Date; status: BookingStatus;
  route?: string; cabin?: string; roomNights?: Array<{ roomId: string; nights: number; amount: number }>;
};

/**
 * Read-only analytics for the admin and moderator dashboards (ACC-04). Revenue is counted when a
 * payment is confirmed and refunds when they are issued, so "net" is what the period actually
 * kept. Every figure is also given for the previous period of the same length, for the deltas.
 */
@Injectable()
export class DashboardsService {
  constructor(
    @InjectModel(Booking.name) private readonly bookings: Model<Booking>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Room.name) private readonly rooms: Model<Room>,
    @InjectModel(RoomInventory.name) private readonly inventory: Model<RoomInventory>,
    @InjectModel(HotelReview.name) private readonly reviews: Model<HotelReview>,
    @InjectModel(ContentReport.name) private readonly reports: Model<ContentReport>,
  ) {}

  private period(days: number): Period {
    const today = new Date(`${isoDay(new Date())}T00:00:00.000Z`);
    const from = new Date(today.getTime() - (days - 1) * DAY_MS);
    const dayKeys = Array.from({ length: days }, (_, i) => isoDay(new Date(from.getTime() + i * DAY_MS)));
    return { days, from, to: new Date(), previousFrom: new Date(from.getTime() - days * DAY_MS), dayKeys };
  }

  /** Bookings that matter for either period: paid, refunded or created since the start of the previous period. */
  private recentFilter(p: Period) {
    return { $or: [{ confirmedAt: { $gte: p.previousFrom } }, { refundRequestedAt: { $gte: p.previousFrom } }, { cancelledAt: { $gte: p.previousFrom } }, { createdAt: { $gte: p.previousFrom } }] };
  }

  /** Splits a booking into one sale per provider (a round trip can involve two airlines). */
  private salesOf(booking: any, onlyProvider?: string): Sale[] {
    const base = {
      id: String(booking._id), type: booking.type as BookingType, status: booking.status as BookingStatus,
      confirmedAt: booking.confirmedAt ?? null, cancelledAt: booking.cancelledAt ?? null, createdAt: booking.createdAt,
      refundAt: booking.refundAmount > 0 && booking.confirmedAt ? booking.refundRequestedAt ?? booking.cancelledAt ?? null : null,
    };
    const refundShare = (part: number) => (booking.amount > 0 && base.refundAt ? (booking.refundAmount ?? 0) * (part / booking.amount) : 0);
    if (booking.type === BookingType.HOTEL) {
      const providerId = String(booking.hotelId);
      if (onlyProvider && providerId !== onlyProvider) return [];
      const roomNights = (booking.items ?? []).map((item: any) => ({ roomId: String(item.roomId), nights: (item.nightlyPrices?.length ?? 0) * item.rooms, amount: (item.nightlyPrices ?? []).reduce((s: number, r: any) => s + r.price, 0) * item.rooms }));
      return [{ ...base, providerId, amount: booking.amount, refund: refundShare(booking.amount), units: roomNights.reduce((s: number, r: any) => s + r.nights, 0), roomNights }];
    }
    const segments: any[] = booking.flightSegments?.length ? booking.flightSegments : [];
    return segments
      .filter((leg) => !onlyProvider || String(leg.airlineId) === onlyProvider)
      .map((leg) => ({ ...base, providerId: String(leg.airlineId), amount: leg.amount, refund: refundShare(leg.amount), units: leg.seats, route: `${leg.departureAirportCode} → ${leg.arrivalAirportCode}`, cabin: leg.cabinCategory }));
  }

  /** Revenue, refunds and counts for one window. */
  private totals(sales: Sale[], from: Date, to: Date) {
    const inWindow = (d: Date | null) => !!d && d >= from && d < to;
    const paid = sales.filter((s) => inWindow(s.confirmedAt));
    const gross = paid.reduce((s, x) => s + x.amount, 0);
    const refunds = sales.filter((s) => inWindow(s.refundAt)).reduce((s, x) => s + x.refund, 0);
    const holds = sales.filter((s) => inWindow(s.createdAt));
    // Conversion counts bookings, not segments: a round trip is one checkout.
    const decided = new Set(holds.filter((s) => s.status !== BookingStatus.PENDING_PAYMENT).map((s) => s.id));
    const converted = new Set(holds.filter((s) => s.status !== BookingStatus.PENDING_PAYMENT && s.confirmedAt).map((s) => s.id));
    const cancelled = sales.filter((s) => inWindow(s.cancelledAt) && s.status === BookingStatus.CANCELLED).length;
    return {
      gross: round(gross), refunds: round(refunds), net: round(gross - refunds), paidBookings: new Set(paid.map((s) => s.id)).size,
      units: paid.reduce((s, x) => s + x.units, 0), cancellations: cancelled,
      holds: new Set(holds.map((s) => s.id)).size, conversionRate: decided.size ? round(converted.size / decided.size) : null,
    };
  }

  private daily(sales: Sale[], p: Period, split: (s: Sale) => number) {
    const rows = new Map(p.dayKeys.map((day) => [day, [0, 0]]));
    for (const sale of sales) {
      if (!sale.confirmedAt || sale.confirmedAt < p.from) continue;
      const row = rows.get(isoDay(sale.confirmedAt));
      if (row) row[split(sale)] += sale.amount;
    }
    return p.dayKeys.map((day) => ({ day, values: rows.get(day)!.map(round) }));
  }

  // ------------------------------------------------------------------ Admin
  async admin(days: number) {
    const p = this.period(days);
    const docs = await this.bookings.find(this.recentFilter(p)).lean().exec();
    const sales = docs.flatMap((b) => this.salesOf(b));
    const current = this.totals(sales, p.from, p.to);
    const previous = this.totals(sales, p.previousFrom, p.from);

    // Revenue per provider in the period (paid minus refunded), top five.
    const byProvider = new Map<string, { type: BookingType; providerId: string; net: number; bookings: Set<string> }>();
    for (const s of sales) {
      const key = `${s.type}:${s.providerId}`;
      const row = byProvider.get(key) ?? { type: s.type, providerId: s.providerId, net: 0, bookings: new Set<string>() };
      if (s.confirmedAt && s.confirmedAt >= p.from) { row.net += s.amount; row.bookings.add(s.id); }
      if (s.refundAt && s.refundAt >= p.from) row.net -= s.refund;
      byProvider.set(key, row);
    }
    const ranked = [...byProvider.values()].filter((r) => r.net !== 0 || r.bookings.size).sort((a, b) => b.net - a.net).slice(0, 5);
    const [hotelNames, airlineNames] = await Promise.all([
      this.hotels.find({ _id: { $in: ranked.filter((r) => r.type === BookingType.HOTEL).map((r) => r.providerId) } }).select('name').lean().exec(),
      this.airlines.find({ _id: { $in: ranked.filter((r) => r.type === BookingType.FLIGHT).map((r) => r.providerId) } }).select('name code').lean().exec(),
    ]);
    const names = new Map<string, string>([...hotelNames.map((h) => [String(h._id), h.name] as const), ...airlineNames.map((a) => [String(a._id), `${a.name} (${a.code})`] as const)]);

    // What happened to the holds started in the period.
    const holdsInPeriod = docs.filter((b: any) => b.createdAt >= p.from);
    const outcomes = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.EXPIRED, BookingStatus.PENDING_PAYMENT]
      .map((status) => ({ status, count: holdsInPeriod.filter((b) => b.status === status).length }));

    const now = new Date();
    const week = new Date(now.getTime() + 7 * DAY_MS);
    const [travellers, newTravellers, suspended, moderators, hotelsActive, hotelsOff, airlinesActive, airlinesOff, openReports, oldestReport, departures, checkIns] = await Promise.all([
      this.users.countDocuments({ role: UserRole.USER, status: { $ne: UserStatus.DEACTIVATED } }),
      this.users.countDocuments({ role: UserRole.USER, createdAt: { $gte: p.from } }),
      this.users.countDocuments({ status: UserStatus.SUSPENDED }),
      this.users.countDocuments({ role: UserRole.MODERATOR }),
      this.hotels.countDocuments({ status: HotelStatus.ACTIVE }),
      this.hotels.countDocuments({ status: HotelStatus.DEACTIVATED }),
      this.airlines.countDocuments({ status: AirlineStatus.ACTIVE }),
      this.airlines.countDocuments({ status: AirlineStatus.DEACTIVATED }),
      this.reports.aggregate([{ $match: { status: ReportStatus.OPEN } }, { $group: { _id: '$targetType', count: { $sum: 1 } } }]).exec(),
      this.reports.findOne({ status: ReportStatus.OPEN }).sort({ createdAt: 1 }).select('createdAt').lean().exec(),
      this.bookings.countDocuments({ type: BookingType.FLIGHT, status: BookingStatus.CONFIRMED, 'flightSegments.0.departureAt': { $gte: now, $lt: week } }),
      this.bookings.countDocuments({ type: BookingType.HOTEL, status: BookingStatus.CONFIRMED, checkIn: { $gte: isoDay(now), $lt: isoDay(week) } }),
    ]);

    return {
      currency: PLATFORM_CURRENCY, period: { days, from: isoDay(p.from), to: isoDay(now) },
      current, previous,
      daily: { series: ['Flights', 'Stays'], points: this.daily(sales, p, (s) => (s.type === BookingType.FLIGHT ? 0 : 1)) },
      topProviders: ranked.map((r) => ({ type: r.type, providerId: r.providerId, name: names.get(r.providerId) ?? 'Removed provider', net: round(r.net), bookings: r.bookings.size })),
      outcomes,
      accounts: { travellers, newTravellers, suspended, moderators },
      providers: { hotels: { active: hotelsActive, deactivated: hotelsOff }, airlines: { active: airlinesActive, deactivated: airlinesOff } },
      reports: { open: openReports.reduce((s: number, r: any) => s + r.count, 0), byType: Object.fromEntries(openReports.map((r: any) => [r._id, r.count])), oldestOpenAt: (oldestReport as any)?.createdAt ?? null },
      nextSevenDays: { departures, checkIns },
    };
  }

  // ------------------------------------------------------------------ Moderators
  async provider(actor: AuthenticatedUser, days: number) {
    if (!actor.moderatorProviderId || !Types.ObjectId.isValid(actor.moderatorProviderId)) throw new ForbiddenException('Your account is not linked to an airline or hotel.');
    return actor.moderatorProviderType === 'airline' ? this.airline(actor.moderatorProviderId, days) : this.hotel(actor.moderatorProviderId, days);
  }

  private async airline(airlineId: string, days: number) {
    const p = this.period(days);
    const docs = await this.bookings.find({ type: BookingType.FLIGHT, 'flightSegments.airlineId': new Types.ObjectId(airlineId), ...this.recentFilter(p) }).lean().exec();
    const sales = docs.flatMap((b) => this.salesOf(b, airlineId));
    const current = this.totals(sales, p.from, p.to);
    const previous = this.totals(sales, p.previousFrom, p.from);
    const paidNow = sales.filter((s) => s.confirmedAt && s.confirmedAt >= p.from);
    const group = (key: (s: Sale) => string) => {
      const rows = new Map<string, { name: string; revenue: number; seats: number }>();
      for (const s of paidNow) { const k = key(s); const row = rows.get(k) ?? { name: k, revenue: 0, seats: 0 }; row.revenue += s.amount; row.seats += s.units; rows.set(k, row); }
      return [...rows.values()].map((r) => ({ ...r, revenue: round(r.revenue) })).sort((a, b) => b.revenue - a.revenue);
    };

    // Load on the flights still to fly in the next 30 days.
    const now = new Date();
    const upcoming = await this.flights.find({ airlineId: new Types.ObjectId(airlineId), status: FlightStatus.SCHEDULED, departureAt: { $gte: now, $lt: new Date(now.getTime() + 30 * DAY_MS) } }).sort({ departureAt: 1 }).lean().exec();
    const seats = upcoming.flatMap((f) => f.cabins);
    const capacity = seats.reduce((s, c) => s + c.seatCount, 0);
    const booked = seats.reduce((s, c) => s + c.bookedSeats, 0);
    const held = seats.reduce((s, c) => s + c.heldSeats, 0);

    return {
      kind: 'airline', currency: PLATFORM_CURRENCY, period: { days, from: isoDay(p.from), to: isoDay(now) }, current, previous,
      daily: { series: ['Revenue'], points: this.daily(sales, p, () => 0).map((d) => ({ day: d.day, values: [d.values[0]] })) },
      routes: group((s) => s.route ?? 'Unknown route').slice(0, 5),
      cabins: group((s) => s.cabin ?? 'Unknown cabin'),
      upcoming: { flights: upcoming.length, capacity, booked, held, loadFactor: capacity ? round(booked / capacity) : null },
      fullestFlights: upcoming
        .map((f) => { const cap = f.cabins.reduce((s, c) => s + c.seatCount, 0); const sold = f.cabins.reduce((s, c) => s + c.bookedSeats, 0); const heldSeats = f.cabins.reduce((s, c) => s + c.heldSeats, 0); return { id: String(f._id), flightNumber: f.flightNumber, route: `${f.departureAirportCode} → ${f.arrivalAirportCode}`, departureAt: f.departureAt, departureLocalDate: f.departureLocalDate, load: cap ? round(sold / cap) : 0, sold, held: heldSeats, capacity: cap }; })
        .sort((a, b) => b.load - a.load).slice(0, 5),
    };
  }

  private async hotel(hotelId: string, days: number) {
    const p = this.period(days);
    const docs = await this.bookings.find({ type: BookingType.HOTEL, hotelId: new Types.ObjectId(hotelId), ...this.recentFilter(p) }).lean().exec();
    const sales = docs.flatMap((b) => this.salesOf(b, hotelId));
    const current = this.totals(sales, p.from, p.to);
    const previous = this.totals(sales, p.previousFrom, p.from);
    const adr = (t: typeof current) => (t.units ? round(t.gross / t.units) : null);
    const paidNow = sales.filter((s) => s.confirmedAt && s.confirmedAt >= p.from);
    const stays = docs.filter((b: any) => b.confirmedAt && b.confirmedAt >= p.from && b.checkIn && b.checkOut);
    const averageStay = stays.length ? round(stays.reduce((s: number, b: any) => s + (Date.parse(b.checkOut) - Date.parse(b.checkIn)) / DAY_MS, 0) / stays.length) : null;

    const rooms = await this.rooms.find({ hotelId }).select('name status roomCount').lean().exec();
    const roomName = new Map(rooms.map((r) => [String(r._id), r.name]));
    const perRoom = new Map<string, { name: string; revenue: number; nights: number }>();
    for (const sale of paidNow) for (const r of sale.roomNights ?? []) {
      const row = perRoom.get(r.roomId) ?? { name: roomName.get(r.roomId) ?? 'Removed room', revenue: 0, nights: 0 };
      row.revenue += r.amount; row.nights += r.nights; perRoom.set(r.roomId, row);
    }

    // Occupancy for the next 30 nights, from the per-night inventory.
    const today = isoDay(new Date());
    const nightKeys = Array.from({ length: 30 }, (_, i) => isoDay(new Date(Date.parse(`${today}T00:00:00Z`) + i * DAY_MS)));
    const activeRooms = rooms.filter((r) => r.status === 'active').map((r) => r._id);
    const stock = await this.inventory.find({ roomId: { $in: activeRooms }, day: { $in: nightKeys } }).lean().exec();
    const nights = nightKeys.map((day) => {
      const rows = stock.filter((s) => s.day === day);
      const sellable = rows.reduce((s, r) => s + Math.max(0, r.totalRooms - r.blockedRooms - r.disabledRooms), 0);
      const sold = rows.reduce((s, r) => s + r.bookedRooms, 0);
      return { day, sold, sellable, occupancy: sellable ? round(sold / sellable) : 0 };
    });
    const sellableTotal = nights.reduce((s, n) => s + n.sellable, 0);

    const [ratings, latest] = await Promise.all([
      this.reviews.aggregate([{ $match: { hotelId: new Types.ObjectId(hotelId), hidden: false } }, { $group: { _id: '$rating', count: { $sum: 1 } } }]).exec(),
      this.reviews.find({ hotelId: new Types.ObjectId(hotelId), hidden: false }).sort({ createdAt: -1 }).limit(2).populate('userId', 'name').lean().exec(),
    ]);
    const now = new Date();
    const arriving = await this.bookings.find({ type: BookingType.HOTEL, hotelId: new Types.ObjectId(hotelId), status: BookingStatus.CONFIRMED, checkIn: { $gte: today, $lt: isoDay(new Date(now.getTime() + 7 * DAY_MS)) } })
      .sort({ checkIn: 1 }).limit(5).populate('userId', 'name').lean().exec();

    return {
      kind: 'hotel', currency: PLATFORM_CURRENCY, period: { days, from: isoDay(p.from), to: isoDay(now) },
      current: { ...current, adr: adr(current), averageStay }, previous: { ...previous, adr: adr(previous) },
      daily: { series: ['Revenue'], points: this.daily(sales, p, () => 0).map((d) => ({ day: d.day, values: [d.values[0]] })) },
      occupancy: { nights, average: sellableTotal ? round(nights.reduce((s, n) => s + n.sold, 0) / sellableTotal) : null },
      rooms: [...perRoom.values()].map((r) => ({ ...r, revenue: round(r.revenue) })).sort((a, b) => b.revenue - a.revenue).slice(0, 6),
      ratings: { distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: ratings.find((r: any) => r._id === stars)?.count ?? 0 })), latest: latest.map((r: any) => ({ rating: r.rating, text: r.text, author: r.userId?.name ?? 'Guest', createdAt: r.createdAt })) },
      arriving: arriving.map((b: any) => ({ id: String(b._id), reference: b.reference, guest: b.userId?.name ?? 'Guest', checkIn: b.checkIn, checkOut: b.checkOut, rooms: (b.items ?? []).map((i: any) => `${i.rooms}× ${roomName.get(String(i.roomId)) ?? 'room'}`).join(', '), amount: b.amount })),
    };
  }
}
