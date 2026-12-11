import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import type { INestApplicationContext } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { AccountsService } from '../modules/accounts/accounts.service';
import { User, UserRole, UserStatus } from '../modules/accounts/schemas/user.schema';
import { AdminAuditService } from '../modules/admin/admin-audit.service';
import { ContentReportsService } from '../modules/admin/content-reports.service';
import { AdminAuditAction, AdminAuditEvent } from '../modules/admin/schemas/admin-audit-event.schema';
import { ReportResolution, ReportTargetType } from '../modules/admin/schemas/content-report.schema';
import type { AuthenticatedUser } from '../modules/auth/auth.types';
import { BlogService } from '../modules/blog/blog.service';
import { BlogComment } from '../modules/blog/schemas/blog-comment.schema';
import { BlogPost, BlogPostStatus } from '../modules/blog/schemas/blog-post.schema';
import { BookingsService } from '../modules/bookings/bookings.service';
import { Booking, BookingStatus, BookingType } from '../modules/bookings/schemas/booking.schema';
import { AirlinesService } from '../modules/flights/airlines.service';
import { FlightsService } from '../modules/flights/flights.service';
import { localDateTimeToUtc, utcToLocalDateTime } from '../modules/flights/local-time';
import { Airline } from '../modules/flights/schemas/airline.schema';
import { CabinCategory, Flight, FlightStatus } from '../modules/flights/schemas/flight.schema';
import { HotelsService } from '../modules/hotels/hotels.service';
import { HotelReview } from '../modules/hotels/schemas/hotel-review.schema';
import { Room } from '../modules/hotels/schemas/room.schema';
import { ItinerariesService } from '../modules/itineraries/itineraries.service';
import { ItineraryVisibility } from '../modules/itineraries/schemas/itinerary.schema';
import { NotificationsService } from '../modules/notifications/notifications.service';
import { NotificationType } from '../modules/notifications/schemas/notification.schema';
import { PaymentsService } from '../modules/payments/payments.service';
import { ExchangeRatesService } from '../modules/reference-data/exchange-rates.service';
import { PLATFORM_CURRENCY } from '../modules/reference-data/reference-data.constants';
import { ReferenceDataService } from '../modules/reference-data/reference-data.service';
import {
  ACCOUNTS, AIRLINE_CODES, ASSETS_DIR, COMMUNITY, HOLD_F5_FLIGHT, LIVE_ITEMS, TEST_FILES_DIR, addDays, connectionOf, evaluationPassword,
  fail, guardDatabase, openApp, readArgs, saveSnapshot, stripePost, stripeTestKey, todayIso, wipeApplicationData, writeOutput,
} from './eval-common';

/**
 * Seeds every row of the final-evaluation Seed List for evaluation date D:
 *
 *   npm run eval:seed -- --date 2026-12-20
 *
 * It wipes the application data of the evaluation database (travel_platform_eval by default,
 * never the development database), loads the official reference data, and then creates the
 * data through the backend's own services, so every business rule applies. Bookings that are
 * Confirmed today go through the real flow: a hold, a Stripe test PaymentIntent paid with the
 * 4242 test card, and the same confirmation the webhook performs. Past stays and the past flight
 * cannot be booked in the past, so they are written directly, each with its own real Stripe
 * test payment. At the end it saves a snapshot for `eval:reset` and writes the account list and
 * a manifest to backend/evaluation/output/.
 *
 * Time-limited rows (U4 lock, S1 inactive session, HOLD-F5) are created by `eval:reapply`.
 */

/** Second city of the CAI-LXR route. Must exist in the official reference data. */
const ROUTE_AIRPORT = 'LXR';
const SECOND_CITY = 'luxor';

type Id = string;

class EvaluationSeeder {
  private readonly log: string[] = [];
  private readonly manifest: string[] = [];
  private readonly ids: Record<string, Id> = {};
  private readonly actors: Record<string, AuthenticatedUser> = {};
  private readonly stripeKey = stripeTestKey();
  private readonly password = evaluationPassword();
  private readonly today = todayIso();
  private readonly zone = new Map<string, string>();

  private get accounts() { return this.app.get(AccountsService); }
  private get airlines() { return this.app.get(AirlinesService); }
  private get flights() { return this.app.get(FlightsService); }
  private get hotels() { return this.app.get(HotelsService); }
  private get bookings() { return this.app.get(BookingsService); }
  private get payments() { return this.app.get(PaymentsService); }
  private get itineraries() { return this.app.get(ItinerariesService); }
  private get blog() { return this.app.get(BlogService); }
  private get reports() { return this.app.get(ContentReportsService); }
  private get audit() { return this.app.get(AdminAuditService); }
  private get notifications() { return this.app.get(NotificationsService); }
  private get rates() { return this.app.get(ExchangeRatesService); }
  private get reference() { return this.app.get(ReferenceDataService); }
  private get config() { return this.app.get(ConfigService); }

  private get userModel() { return this.model<User>(User.name); }
  private get airlineModel() { return this.model<Airline>(Airline.name); }
  private get flightModel() { return this.model<Flight>(Flight.name); }
  private get roomModel() { return this.model<Room>(Room.name); }
  private get bookingModel() { return this.model<Booking>(Booking.name); }
  private get reviewModel() { return this.model<HotelReview>(HotelReview.name); }
  private get postModel() { return this.model<BlogPost>(BlogPost.name); }
  private get commentModel() { return this.model<BlogComment>(BlogComment.name); }
  private get auditModel() { return this.model<AdminAuditEvent>(AdminAuditEvent.name); }

  constructor(private readonly app: INestApplicationContext, private readonly D: string, private readonly db: string) {}

  private model<T>(name: string): Model<T> {
    return this.app.get<Model<T>>(getModelToken(name), { strict: false });
  }

  /** D + n days. */
  private day(n: number) { return addDays(this.D, n); }
  /** n days before today (past data must be in the past whenever the seed runs). */
  private past(n: number) { return addDays(this.today, -n); }
  private at(isoDate: string, time = '10:00') { return new Date(`${isoDate}T${time}:00.000Z`); }
  private note(id: string, text: string) { this.manifest.push(`| ${id} | ${text.replace(/\|/g, '/')} |`); }
  private step(text: string) { console.log(`[eval-seed] ${text}`); this.log.push(text); }

  async run() {
    const connection = connectionOf(this.app);
    this.step(`Database "${this.db}": removing previous application data (reference data is kept).`);
    await wipeApplicationData(connection);

    await this.referenceData();
    this.copyAssets();
    await this.createAccounts();
    await this.createAirlinesAndFlights();
    await this.createHotels();
    await this.createBookings();
    await this.createPastStaysAndReviews();
    await this.createItineraries();
    await this.createBlog();
    await this.createReportsAndAudit();
    await this.cacheRates();
    await this.notificationsSummary();

    await saveSnapshot(connection, { evaluationDate: this.D, seededAt: new Date().toISOString(), database: this.db });
    this.writeFiles();
    this.step('Done. Run `npm run eval:reapply` right before the evaluation slot (U4 lock, S1 session, HOLD-F5, FX rates).');
  }

  // ---------------------------------------------------------------- REF, CFG, IMG
  private async referenceData() {
    const counts = await this.reference.seed();
    const airports = await this.reference.listAirports({});
    for (const airport of airports) this.zone.set(airport.iataCode, airport.timeZone);
    const missing = ['CAI', ROUTE_AIRPORT].filter((code) => !this.zone.has(code));
    if (!(await this.reference.findCityByCode(SECOND_CITY))) missing.push(`city "${SECOND_CITY}"`);
    if (missing.length) {
      throw new Error(`The official reference data has no ${missing.join(', ')}. The Seed List needs the CAI-${ROUTE_AIRPORT} route and the city ${SECOND_CITY}: put the official dataset that contains them in backend/reference-data/ (or point REFERENCE_DATA_DIR at it) and run the seed again.`);
    }
    this.step(`Reference data: ${counts.countries} countries, ${counts.cities} cities, ${counts.airports} airports, ${counts.attractions} attractions, ${counts.currencies} currencies.`);
    this.note('REF', `Official datasets imported with their original IDs: ${counts.countries} countries, ${counts.cities} cities, ${counts.airports} airports (IATA + IANA zone), ${counts.attractions} attractions, ${counts.currencies} currencies.`);
    this.note('CFG', `Platform currency ${PLATFORM_CURRENCY}. Stripe test keys and the FX key stay in the root .env. Run \`stripe listen --forward-to localhost:3000/api/payments/webhook\` during the evaluation.`);
  }

  private copyAssets() {
    const uploads = resolve(this.config.get<string>('UPLOAD_DIR', 'uploads'));
    mkdirSync(uploads, { recursive: true });
    for (const file of readdirSync(ASSETS_DIR)) copyFileSync(resolve(ASSETS_DIR, file), resolve(uploads, file));
    // big.jpg: a valid JPEG padded past the 5 MB upload limit (generated, not committed).
    const big = resolve(TEST_FILES_DIR, 'big.jpg');
    if (!existsSync(big)) {
      const jpeg = readFileSync(resolve(TEST_FILES_DIR, 'valid.jpg'));
      writeFileSync(big, Buffer.concat([jpeg, Buffer.alloc(6 * 1024 * 1024 - jpeg.length, 0)]));
    }
    this.note('IMG', 'backend/evaluation/test-files/: valid.jpg, valid.png, doc.pdf, big.jpg (6 MB), image-1..6.jpg, airline-logo.png, hotel-photo.jpg.');
  }

  // ---------------------------------------------------------------- Accounts
  private actorFor(user: { _id: unknown; name: string; email: string; role: string; moderatorProviderType?: any; moderatorProviderId?: any }): AuthenticatedUser {
    return { id: String(user._id), role: user.role as any, name: user.name, email: user.email, mustChangePassword: false, emailVerified: true, moderatorProviderType: user.moderatorProviderType ?? null, moderatorProviderId: user.moderatorProviderId ?? null };
  }

  private async createAccounts() {
    await this.accounts.seedAdmin({ ...ACCOUNTS.A1, password: this.password });
    const admin = await this.userModel.findOne({ email: ACCOUNTS.A1.email }).lean().exec();
    this.ids.A1 = String(admin!._id);
    this.actors.A1 = this.actorFor(admin!);

    for (const key of ['U1', 'U2', 'U3', 'U4', 'U5', 'U6', 'U7'] as const) {
      const created = await this.accounts.register({ ...ACCOUNTS[key], password: this.password, termsAccepted: true });
      this.ids[key] = created.id;
      this.actors[key] = { id: created.id, role: 'user' as any, name: created.name, email: created.email, mustChangePassword: false, emailVerified: true, moderatorProviderType: null, moderatorProviderId: null };
    }
    await this.userModel.updateOne({ _id: this.ids.U1 }, { $set: { preferredCurrency: 'EGP', phone: '+20 100 555 0101' } }).exec();
    for (const c of COMMUNITY) {
      const created = await this.accounts.register({ name: c.name, email: c.email, password: this.password, termsAccepted: true });
      this.ids[c.key] = created.id;
    }
    // Seeded travellers have confirmed their email (ACC-02), so they can book.
    await this.userModel.updateMany({ role: UserRole.USER }, { $set: { emailVerified: true } }).exec();
    // Accounts look like they were made over the last months (ADM-S02 sorts and filters them).
    const all = await this.userModel.find({ role: UserRole.USER }).sort({ _id: 1 }).lean().exec();
    for (const [index, user] of all.entries()) {
      const created = this.at(this.past(120 - index * 4), '09:00');
      await this.userModel.collection.updateOne({ _id: user._id }, { $set: { createdAt: created, updatedAt: created } });
    }
    this.step(`Accounts: admin, U1-U7 and ${COMMUNITY.length} community travellers.`);
    this.note('A1', `${ACCOUNTS.A1.email} - seeded admin (there is no admin registration path).`);
    this.note('U1', `${ACCOUNTS.U1.email} - active, preferred currency EGP.`);
    this.note('U2', `${ACCOUNTS.U2.email} - active, owns none of U1's items.`);
    this.note('U5', `${ACCOUNTS.U5.email} - no upcoming bookings; owns P15, I6, a comment on P2 and a review in RV1.`);
    this.note('U6', `${ACCOUNTS.U6.email} - Confirmed FB4 and published post P16.`);
    this.note('U7', `${ACCOUNTS.U7.email} - active, known password (ADM-S02 admin reset target).`);
  }

  /** A moderator for one provider; seeded moderators skip the first-login password change. */
  private async createModerator(key: 'M1' | 'M2' | 'M3' | 'M4' | 'M5', providerType: 'airline' | 'hotel', providerId: Id) {
    const created = await this.accounts.createModerator({ ...ACCOUNTS[key], temporaryPassword: this.password, providerType, providerId });
    if (providerType === 'airline') await this.airlines.assignModerator(providerId, created.id);
    else await this.hotels.assignModerator(providerId, created.id);
    await this.userModel.updateOne({ _id: created.id }, { $set: { mustChangePassword: false } }).exec();
    this.ids[key] = created.id;
    this.actors[key] = { id: created.id, role: 'moderator' as any, name: created.name, email: created.email, mustChangePassword: false, emailVerified: true, moderatorProviderType: providerType, moderatorProviderId: providerId };
  }

  // ---------------------------------------------------------------- Airlines and flights
  private async createAirlinesAndFlights() {
    const airline = async (key: 'AL1' | 'AL2' | 'AL4', name: string, logo: string, moderator: 'M1' | 'M2' | 'M5', policy: Record<string, unknown>) => {
      const created = await this.airlines.create({ name, code: AIRLINE_CODES[key], logoUrl: `/uploads/${logo}` });
      this.ids[key] = created.id;
      await this.createModerator(moderator, 'airline', created.id);
      await this.airlines.updateOwn(policy as any, this.actors[moderator]);
    };
    const tiers = [{ daysBeforeDeparture: 7, refundPercentage: 100 }, { daysBeforeDeparture: 3, refundPercentage: 50 }, { daysBeforeDeparture: 1, refundPercentage: 20 }];
    await airline('AL1', 'Papyrus Air', 'eval-al1-logo.png', 'M1', { extraBagPrice: 200, maxExtraBags: 2, cancellationTiers: tiers });
    await airline('AL2', 'Oasis Line', 'eval-al2-logo.png', 'M2', { extraBagPrice: 150, maxExtraBags: 1, cancellationTiers: [{ daysBeforeDeparture: 14, refundPercentage: 100 }, { daysBeforeDeparture: 2, refundPercentage: 25 }] });
    await airline('AL4', 'Coral Coast Airways', 'eval-al4-logo.png', 'M5', { extraBagPrice: 250, maxExtraBags: 2, cancellationTiers: [{ daysBeforeDeparture: 7, refundPercentage: 80 }, { daysBeforeDeparture: 2, refundPercentage: 30 }] });
    this.note('AL1', `Papyrus Air (${AIRLINE_CODES.AL1}), moderator M1, logo, tiers 7d=100% / 3d=50% / 1d=20%, extra bag 200 EGP, max 2 extra bags per passenger.`);
    this.note('AL2', `Oasis Line (${AIRLINE_CODES.AL2}), moderator M2; owns F8, F10, F11.`);
    this.note('AL4', `Coral Coast Airways (${AIRLINE_CODES.AL4}), moderator M5; Scheduled searchable flight F9 with FB4.`);

    const cabins = (economy: number, business: number, economySeats = 60) => [
      { category: CabinCategory.ECONOMY, seatCount: economySeats, price: economy, freeBaggageBags: 1, maxBagWeightKg: 23 },
      { category: CabinCategory.BUSINESS, seatCount: 12, price: business, freeBaggageBags: 2, maxBagWeightKg: 32 },
    ];
    const flight = async (key: string, moderator: 'M1' | 'M2' | 'M5', number: string, from: string, to: string, date: string, time: string, minutes: number, cabinList: any[]) => {
      const departureLocal = `${date}T${time}`;
      const departureUtc = localDateTimeToUtc(departureLocal, this.zone.get(from)!);
      const arrivalUtc = new Date(departureUtc.getTime() + minutes * 60_000);
      const arrivalLocal = utcToLocalDateTime(arrivalUtc, this.zone.get(to)!);
      await this.flights.create({ flightNumber: number, departureAirportCode: from, arrivalAirportCode: to, departureLocalDateTime: departureLocal, arrivalLocalDateTime: arrivalLocal, cabins: cabinList } as any, this.actors[moderator]);
      const doc = await this.flightModel.findOne({ flightNumber: number, departureLocalDate: date }).lean().exec();
      this.ids[key] = String(doc!._id);
      return { departureLocal, arrivalLocal, departureUtc, arrivalUtc };
    };

    await flight('F1', 'M1', 'PPR101', 'CAI', ROUTE_AIRPORT, this.day(5), '08:00', 65, cabins(1000, 2000));
    await flight('F2', 'M1', 'PPR102', ROUTE_AIRPORT, 'CAI', this.day(9), '18:00', 65, cabins(1000, 2000));
    await flight('F3', 'M1', 'PPR301', 'CAI', 'DXB', this.day(6), '14:00', 160, cabins(3500, 9000, 1));
    await flight('F4', 'M1', 'PPR401', 'CAI', 'RUH', this.day(5), '09:30', 135, cabins(1000, 2000, 40));
    await flight('F5', 'M1', HOLD_F5_FLIGHT, 'CAI', 'FRA', this.day(12), '07:50', 270, cabins(4000, 11000, 40));
    const f7 = await flight('F7', 'M1', 'PPR701', 'CAI', 'HND', this.day(7), '22:30', 720, cabins(15000, 40000, 50));
    await flight('F8', 'M2', 'OSL801', 'RUH', 'CAI', this.day(6), '16:00', 135, cabins(1800, 4500));
    await flight('F9', 'M5', 'CRL901', 'CAI', 'JFK', this.day(10), '11:00', 660, cabins(18000, 45000, 50));
    await flight('F10', 'M2', 'OSL1001', 'DXB', 'CAI', this.day(5), '09:00', 200, cabins(3200, 8000));
    await flight('F11', 'M2', 'OSL1101', 'CAI', 'DXB', this.day(8), '16:00', 160, cabins(3200, 8000));

    // F6 departed in the past: the service only accepts future departures, so it is written directly.
    const f6Date = this.past(10);
    const f6DepartureUtc = localDateTimeToUtc(`${f6Date}T08:00`, this.zone.get('CAI')!);
    const f6 = await this.flightModel.create({
      airlineId: new Types.ObjectId(this.ids.AL1), flightNumber: 'PPR601', departureAirportCode: 'CAI', arrivalAirportCode: 'DXB',
      departureAt: f6DepartureUtc, arrivalAt: new Date(f6DepartureUtc.getTime() + 160 * 60_000), departureLocalDate: f6Date, status: FlightStatus.DEPARTED,
      cabins: cabins(3500, 9000, 40).map((cabin, index) => ({ ...cabin, bookedSeats: index === 0 ? 1 : 0, heldSeats: 0 })),
    });
    this.ids.F6 = String(f6._id);

    this.step('Airlines AL1, AL2, AL4 with moderators M1, M2, M5; flights F1-F11.');
    this.note('F1', `PPR101 CAI -> ${ROUTE_AIRPORT}, departs ${this.day(5)} 08:00 local. Economy 1,000 EGP (1 free bag, 23 kg, 60 seats), Business 2,000.`);
    this.note('F2', `PPR102 ${ROUTE_AIRPORT} -> CAI, departs ${this.day(9)} 18:00 local; same cabins and prices as F1.`);
    this.note('F3', `PPR301 CAI -> DXB, ${this.day(6)} 14:00; exactly 1 Economy seat (3,500 EGP).`);
    this.note('F4', `PPR401 CAI -> RUH, ${this.day(5)} (moved 09:30 -> 10:00 by M1 after booking, which sent the schedule-change notification); Confirmed FB1 (U1) and FB3 (U2).`);
    this.note('F5', `${HOLD_F5_FLIGHT} CAI -> FRA, ${this.day(12)} 07:50; Confirmed FB5 (U2). HOLD-F5 is created by eval:reapply.`);
    this.note('F6', `PPR601 CAI -> DXB departed ${f6Date} (status Departed); U1 past booking FB6.`);
    this.note('F7', `PPR701 CAI (Africa/Cairo) -> HND (Asia/Tokyo). Departs ${f7.departureLocal.replace('T', ' ')} local = ${f7.departureUtc.toISOString().slice(0, 16).replace('T', ' ')} UTC; arrives ${f7.arrivalLocal.replace('T', ' ')} local = ${f7.arrivalUtc.toISOString().slice(0, 16).replace('T', ' ')} UTC.`);
    this.note('F8', `OSL801 RUH -> CAI, ${this.day(6)} 16:00 (AL2 - for the cross-ownership attempt by M1).`);
    this.note('F9', `CRL901 CAI -> JFK, ${this.day(10)} 11:00 (AL4); Confirmed FB4 (U6).`);
    this.note('F10 / F11', `OSL1001 DXB -> CAI on ${this.day(5)} 09:00; OSL1101 CAI -> DXB on ${this.day(8)} 16:00 (AL2). Itinerary flight search from I1 with origin DXB.`);
    this.note('EMPTY', `CDG -> HND on ${this.day(5)}: no flights on that route or date.`);
  }

  // ---------------------------------------------------------------- Hotels and rooms
  private async createHotels() {
    const tiers = [{ daysBeforeCheckIn: 7, refundPercentage: 100 }, { daysBeforeCheckIn: 3, refundPercentage: 50 }, { daysBeforeCheckIn: 1, refundPercentage: 20 }];
    const h1 = await this.hotels.createHotel({
      name: 'Nile Garden Hotel', cityCode: 'cairo', countryCode: 'EG', address: '18 Corniche El Nil, Garden City, Cairo', starClass: 4,
      description: 'A fictional four-star riverside hotel in Garden City, a short walk from the Egyptian Museum. Created for the course evaluation.',
      amenities: ['Free Wi-Fi', 'Air conditioning', 'Restaurant', 'Rooftop pool', 'Airport shuttle', '24-hour reception'],
      imageUrls: ['/uploads/eval-h1-1.jpg', '/uploads/eval-h1-2.jpg', '/uploads/eval-h1-3.jpg'], checkInTime: '14:00', checkOutTime: '12:00', cancellationTiers: tiers,
    } as any);
    this.ids.H1 = h1.id;
    await this.createModerator('M3', 'hotel', h1.id);
    const h2 = await this.hotels.createHotel({
      name: 'Garden City Inn', cityCode: 'cairo', countryCode: 'EG', address: '7 Qasr El Dobara Street, Cairo', starClass: 3,
      description: 'A fictional small three-star inn in central Cairo. No reviews yet.', amenities: ['Free Wi-Fi', 'Breakfast included'],
      imageUrls: ['/uploads/eval-h2-1.jpg'], checkInTime: '15:00', checkOutTime: '11:00', cancellationTiers: [{ daysBeforeCheckIn: 2, refundPercentage: 100 }],
    } as any);
    this.ids.H2 = h2.id;
    await this.createModerator('M4', 'hotel', h2.id);
    const h4 = await this.hotels.createHotel({
      name: 'Luxor Riverside Lodge', cityCode: SECOND_CITY, countryCode: 'EG', address: '3 Corniche El Nil, Luxor', starClass: 4,
      description: 'A fictional lodge on the east bank of the Nile, close to Luxor Temple.', amenities: ['Free Wi-Fi', 'Garden', 'Restaurant'],
      imageUrls: ['/uploads/eval-h4-1.jpg'], checkInTime: '14:00', checkOutTime: '12:00', cancellationTiers: [{ daysBeforeCheckIn: 3, refundPercentage: 100 }],
    } as any);
    this.ids.H4 = h4.id;

    const room = async (key: string, hotelKey: 'H1' | 'H2' | 'H4', actor: AuthenticatedUser, name: string, price: number, roomCount = 1, type = 'Double') => {
      await this.hotels.createRoom(this.ids[hotelKey], {
        name, type, beds: 1, capacity: 2, roomCount, amenities: ['Air conditioning', 'Private bathroom'],
        availability: [{ startDate: this.day(1), endDate: this.day(31), nightlyPrice: price, availableRooms: roomCount }],
      } as any, actor);
      const doc = await this.roomModel.findOne({ hotelId: this.ids[hotelKey], name }).lean().exec();
      this.ids[key] = String(doc!._id);
    };
    const h1Rooms: [string, number][] = [['R1', 1000], ['R2', 1500], ['R3', 1200], ['R4', 1100], ['R5', 1300], ['R6', 2000], ['R7', 2000], ['R8', 900]];
    for (const [key, price] of h1Rooms) await room(key, 'H1', this.actors.M3, `Room 10${key.slice(1)}`, price);
    await room('H2-ROOMS', 'H2', this.actors.M4, 'Standard Twin', 800, 2, 'Twin');
    await room('H4-ROOMS', 'H4', this.actors.A1, 'Nile View Double', 1400, 3);
    await this.hotels.blockRoomDates(this.ids.H1, this.ids.R5, { startDate: this.day(5), endDate: this.day(9) } as any, this.actors.M3);

    this.step('Hotels H1 (rooms R1-R8), H2 and H4; R5 blocked.');
    this.note('H1', `Nile Garden Hotel, Cairo (cairo), 4 stars, moderator M3, 3 photos, amenities, check-in 14:00 / check-out 12:00, tiers 7d=100% / 3d=50% / 1d=20%. Rooms R1-R8 bookable ${this.day(1)} to ${this.day(30)} (nights).`);
    this.note('H2', `Garden City Inn, Cairo, moderator M4, no reviews; "Standard Twin" x2 rooms, occupancy 2, 800 EGP/night, free ${this.day(1)} to ${this.day(30)}.`);
    this.note('H4', `Luxor Riverside Lodge, ${SECOND_CITY}; "Nile View Double" x3, 1,400 EGP/night, free ${this.day(1)} to ${this.day(30)} (no moderator).`);
    this.note('R1-R8', `Room 101 (1,000), 102 (1,500), 103 (1,200), 104 (1,100; HB5 ${this.day(6)}->${this.day(7)}), 105 (1,300; blocked ${this.day(5)} to ${this.day(8)} nights), 106 (2,000; never reserved), 107 (2,000; past HB1), 108 (900; HB4 ${this.day(5)}->${this.day(6)}). All occupancy 2.`);
  }

  // ---------------------------------------------------------------- Bookings through the real payment flow
  /** Pays a hold with the Stripe 4242 test card and confirms it exactly as the webhook does. */
  private async payHold(user: AuthenticatedUser, bookingId: Id) {
    const intent = await this.payments.createIntent(user.id, bookingId);
    const paid = await stripePost(this.stripeKey, `payment_intents/${intent.paymentIntentId}/confirm`, { payment_method: 'pm_card_visa', return_url: 'http://localhost:3001/bookings' });
    if (paid.status !== 'succeeded') throw new Error(`Stripe test payment for booking ${bookingId} ended as ${paid.status}.`);
    const confirmed = await this.bookings.confirmPayment(bookingId, paid.id, paid.amount_received ?? paid.amount, paid.currency);
    return { intentId: paid.id as string, reference: confirmed?.reference as string };
  }

  private async flightHold(user: AuthenticatedUser, flightKey: string, passengerName: string, cabin = CabinCategory.ECONOMY) {
    const hold = await this.bookings.createFlightHold(user, {
      flightId: this.ids[flightKey], cabinCategory: cabin, acceptPolicies: true,
      passengers: [{ fullName: passengerName, dateOfBirth: '1992-03-14', identityNumber: `EG${randomBytes(4).toString('hex').toUpperCase()}`, extraBags: 0, extraBagWeightsKg: [] }],
    } as any);
    return hold.id as Id;
  }

  private async hotelHold(user: AuthenticatedUser, hotelKey: string, roomKey: string, checkIn: string, checkOut: string) {
    const hold = await this.bookings.createHotelHold(user, { hotelId: this.ids[hotelKey], checkIn, checkOut, acceptPolicies: true, rooms: [{ roomId: this.ids[roomKey], rooms: 1, adults: 2, children: 0 }] } as any);
    return hold.id as Id;
  }

  private async createBookings() {
    const { U1, U2, U6 } = this.actors;
    const confirmed = async (key: string, user: AuthenticatedUser, holdId: Id) => {
      const paid = await this.payHold(user, holdId);
      this.ids[key] = holdId;
      return paid;
    };
    const fb1 = await confirmed('FB1', U1, await this.flightHold(U1, 'F4', ACCOUNTS.U1.name));
    const fb3 = await confirmed('FB3', U2, await this.flightHold(U2, 'F4', ACCOUNTS.U2.name));
    const fb4 = await confirmed('FB4', U6, await this.flightHold(U6, 'F9', ACCOUNTS.U6.name));
    const fb5 = await confirmed('FB5', U2, await this.flightHold(U2, 'F5', ACCOUNTS.U2.name));
    const hb2 = await confirmed('HB2', U1, await this.hotelHold(U1, 'H1', 'R1', this.day(20), this.day(22)));
    const hb4 = await confirmed('HB4', U2, await this.hotelHold(U2, 'H1', 'R8', this.day(5), this.day(6)));
    const hb5 = await confirmed('HB5', U2, await this.hotelHold(U2, 'H1', 'R4', this.day(6), this.day(7)));

    // History: paid, then cancelled by the traveller with a real Stripe refund (STR: refunds in the dashboard).
    const fb2 = await confirmed('FB2', U1, await this.flightHold(U1, 'F2', ACCOUNTS.U1.name));
    const fb2Cancel = await this.payments.cancelBooking(U1.id, this.ids.FB2);
    const hb6 = await confirmed('HB6', U1, await this.hotelHold(U1, 'H1', 'R2', this.day(25), this.day(26)));
    const hb6Cancel = await this.payments.cancelBooking(U1.id, this.ids.HB6);

    // F4 schedule change after booking: FB1 and FB3 holders get the notification (NOT1).
    await this.flights.update(this.ids.F4, { departureLocalDateTime: `${this.day(5)}T10:00`, arrivalLocalDateTime: `${this.day(5)}T13:15` } as any, this.actors.M1);

    // Expired holds: a PaymentIntent was started but never paid; the hold expired, seats/rooms were released and the intent cancelled.
    const expire = async (key: string, user: AuthenticatedUser, holdId: Id) => {
      const intent = await this.payments.createIntent(user.id, holdId);
      const createdAt = new Date(Date.now() - 26 * 3600_000);
      await this.bookingModel.collection.updateOne({ _id: new Types.ObjectId(holdId) }, { $set: { createdAt, updatedAt: createdAt, expiresAt: new Date(createdAt.getTime() + 10 * 60_000) } });
      await this.bookings.expirePendingHolds();
      // The backend's own 30-second job (cancelExpiredIntents) may already have cancelled it.
      await stripePost(this.stripeKey, `payment_intents/${intent.paymentIntentId}/cancel`, {}).catch((error: Error) => {
        if (!/status of canceled/i.test(error.message)) throw error;
      });
      await this.bookingModel.updateOne({ _id: holdId, status: BookingStatus.EXPIRED }, { $set: { stripePaymentStatus: 'canceled' } }).exec();
      const after = await this.bookingModel.findById(holdId).lean().exec();
      if (after?.status !== BookingStatus.EXPIRED) throw new Error(`${key} did not expire.`);
      this.ids[key] = holdId;
      return intent.paymentIntentId;
    };
    const fb7 = await expire('FB7', U2, await this.flightHold(U2, 'F3', ACCOUNTS.U2.name));
    const hb3 = await expire('HB3', U2, await this.hotelHold(U2, 'H1', 'R3', this.day(5), this.day(6)));
    const f3 = await this.flightModel.findById(this.ids.F3).lean().exec();
    const economy = f3!.cabins.find((c) => c.category === CabinCategory.ECONOMY)!;
    if (economy.seatCount - economy.bookedSeats - economy.heldSeats !== 1) throw new Error('F3 must have exactly one free Economy seat.');

    this.step('Bookings FB1-FB5, FB7, HB2-HB6 created through holds and real Stripe test payments.');
    this.note('FB1', `U1, F4, 1 adult Economy, Confirmed ${fb1.reference} (${fb1.intentId}). Never cancel.`);
    this.note('FB2', `U1, F2, Cancelled with a 100% refund of 1,000 EGP (${fb2.reference}, ${fb2.intentId}, refund ${fb2Cancel.refundAmount ?? ''} ${fb2Cancel.refundStatus ?? ''}).`);
    this.note('FB3', `U2, F4, 1 adult Economy one-way, 1,000 EGP, Confirmed ${fb3.reference} (${fb3.intentId}). Cancelling it on D refunds 500 (3-day tier).`);
    this.note('FB4', `U6, F9, Confirmed ${fb4.reference} (${fb4.intentId}).`);
    this.note('FB5', `U2, F5, Confirmed ${fb5.reference} (${fb5.intentId}).`);
    this.note('FB7', `U2, F3 hold older than 10 minutes, Expired, seat released, PaymentIntent ${fb7} cancelled.`);
    this.note('HB2', `U1, H1 Room 101, ${this.day(20)} -> ${this.day(22)}, 2,000 EGP, Confirmed ${hb2.reference} (${hb2.intentId}). Never cancel.`);
    this.note('HB3', `U2, H1 Room 103 hold for ${this.day(5)} -> ${this.day(6)}, Expired, room released, PaymentIntent ${hb3} cancelled.`);
    this.note('HB4', `U2, H1 Room 108, ${this.day(5)} -> ${this.day(6)}, 900 EGP, Confirmed ${hb4.reference} (${hb4.intentId}). Cancelling it on D refunds 450 (3-day tier).`);
    this.note('HB5', `U2, H1 Room 104, ${this.day(6)} -> ${this.day(7)}, Confirmed ${hb5.reference} (${hb5.intentId}).`);
    this.note('HB6', `U1, H1 Room 102, ${this.day(25)} -> ${this.day(26)}, Cancelled with a 100% refund of 1,500 EGP (${hb6.reference}, ${hb6.intentId}, refund ${hb6Cancel.refundAmount ?? ''} ${hb6Cancel.refundStatus ?? ''}).`);
  }

  // ---------------------------------------------------------------- Past bookings (FB6, HB1, RV1)
  /** A past booking with its own real Stripe test payment. Written directly: holds cannot be made in the past. */
  private async pastPaidBooking(label: string, doc: Record<string, any>, createdAt: Date) {
    const _id = new Types.ObjectId();
    const intent = await stripePost(this.stripeKey, 'payment_intents', {
      amount: String(Math.round(doc.amount * 100)), currency: PLATFORM_CURRENCY.toLowerCase(), confirm: 'true', payment_method: 'pm_card_visa',
      'automatic_payment_methods[enabled]': 'true', 'automatic_payment_methods[allow_redirects]': 'never',
      description: `Evaluation seed: ${label}`, 'metadata[seedBookingId]': String(_id), 'metadata[seed]': 'final-evaluation',
    }, `eval-seed-${_id}`);
    if (intent.status !== 'succeeded') throw new Error(`Stripe test payment for ${label} ended as ${intent.status}.`);
    const booking = new this.bookingModel({
      _id, currency: PLATFORM_CURRENCY, policyAcceptedAt: createdAt, expiresAt: new Date(createdAt.getTime() + 10 * 60_000),
      reference: `TP-${randomBytes(6).toString('hex').toUpperCase()}`, stripePaymentIntentId: intent.id, stripePaymentStatus: 'succeeded',
      confirmedAt: new Date(createdAt.getTime() + 2 * 60_000), ...doc,
    });
    await booking.validate();
    await this.bookingModel.collection.insertOne({ ...booking.toObject(), createdAt, updatedAt: createdAt });
    return { id: String(_id), intentId: intent.id as string, reference: booking.reference as string };
  }

  private async pastStay(userId: Id, roomKey: string, price: number, checkIn: string, nights: number, label: string) {
    const days = Array.from({ length: nights }, (_, i) => addDays(checkIn, i));
    const hotel = { checkInTime: '14:00', checkOutTime: '12:00', cancellationTiers: [{ daysBeforeCheckIn: 7, refundPercentage: 100 }, { daysBeforeCheckIn: 3, refundPercentage: 50 }, { daysBeforeCheckIn: 1, refundPercentage: 20 }] };
    const result = await this.pastPaidBooking(label, {
      userId: new Types.ObjectId(userId), type: BookingType.HOTEL, status: BookingStatus.COMPLETED, hotelId: new Types.ObjectId(this.ids.H1),
      items: [{ roomId: new Types.ObjectId(this.ids[roomKey]), rooms: 1, adults: 2, children: 0, occupancies: [{ adults: 2, children: 0 }], nightlyPrices: days.map((day) => ({ day, price })) }],
      checkIn, checkOut: addDays(checkIn, nights), amount: price * nights, policySnapshot: hotel,
    }, this.at(addDays(checkIn, -20), '11:00'));
    await this.roomModel.updateOne({ _id: this.ids[roomKey] }, { $set: { everReserved: true } }).exec();
    return result;
  }

  private async createPastStaysAndReviews() {
    // FB6: U1 on the departed flight F6.
    const f6 = await this.flightModel.findById(this.ids.F6).lean().exec();
    const airline = await this.airlineModel.findById(this.ids.AL1).lean().exec();
    const economy = f6!.cabins[0];
    const baggagePolicy = { extraBagPrice: airline!.extraBagPrice, maxExtraBags: airline!.maxExtraBags, freeBaggageBags: economy.freeBaggageBags, maxBagWeightKg: economy.maxBagWeightKg };
    const fb6 = await this.pastPaidBooking('FB6 past flight', {
      userId: new Types.ObjectId(this.ids.U1), type: BookingType.FLIGHT, status: BookingStatus.COMPLETED, flightId: f6!._id, cabinCategory: CabinCategory.ECONOMY, passengers: 1, flightSeats: 1,
      flightSegments: [{ flightId: f6!._id, airlineId: f6!.airlineId, cabinCategory: CabinCategory.ECONOMY, seats: 1, amount: economy.price, baggageAmount: 0, flightNumber: f6!.flightNumber, departureAirportCode: 'CAI', arrivalAirportCode: 'DXB', departureAt: f6!.departureAt, arrivalAt: f6!.arrivalAt, passengers: [{ passengerType: 'adult', seat: true }], cancellationTiers: airline!.cancellationTiers, baggagePolicy }],
      flightPassengers: [{ fullName: ACCOUNTS.U1.name, dateOfBirth: '1992-03-14', identityNumber: 'EG4F21A9C0', passengerType: 'adult', extraBags: 0, extraBagWeightsKg: [], extraBaggagePrice: 0 }],
      amount: economy.price, policySnapshot: { cancellationTiers: airline!.cancellationTiers, segments: [{ flightNumber: f6!.flightNumber, cancellationTiers: airline!.cancellationTiers, baggagePolicy }] },
    }, this.at(this.past(25), '09:15'));
    this.ids.FB6 = fb6.id;

    // HB1: U1's completed stay in Room 107, not reviewed yet.
    const hb1 = await this.pastStay(this.ids.U1, 'R7', 2000, this.past(6), 2, 'HB1 completed stay');
    this.ids.HB1 = hb1.id;

    // RV1: 12 reviews of H1 from completed stays by different travellers on different dates (one by U5).
    const reviewers = ['U2', 'U5', 'U7', ...COMMUNITY.slice(0, 9).map((c) => c.key)];
    const texts = [
      [5, 'Spotless room and a lovely river view from the terrace.'], [4, 'Great location for the museum; breakfast could start earlier.'],
      [5, 'Friendly staff who helped us book a felucca ride.'], [3, 'Comfortable bed, but street noise at night.'], [4, 'Good value for Garden City.'],
      [5, 'The rooftop pool at sunset was the highlight of our trip.'], [2, 'Check-in took a long time and the room was not ready at 14:00.'],
      [4, 'Clean and quiet, the shuttle from the airport was on time.'], [5, 'Would stay again - excellent service.'], [3, 'Fine for a short stay; Wi-Fi was slow.'],
      [4, 'Nice room, helpful reception, easy taxi access.'], [5, 'Perfect base for exploring Cairo.'],
    ] as const;
    const rooms = ['R2', 'R3', 'R7', 'R4'];
    const prices: Record<string, number> = { R2: 1500, R3: 1200, R7: 2000, R4: 1100 };
    const reviewIds: Record<string, Id> = {};
    for (const [index, key] of reviewers.entries()) {
      const checkIn = this.past(80 - index * 6);
      const roomKey = rooms[index % rooms.length];
      const stay = await this.pastStay(this.ids[key], roomKey, prices[roomKey], checkIn, 2, `RV1 stay by ${key}`);
      const [rating, text] = texts[index];
      const review = await this.hotels.createReview(this.ids[key], this.ids.H1, { bookingId: stay.id, rating, text });
      const reviewedAt = this.at(addDays(checkIn, 3), '18:00');
      await this.reviewModel.collection.updateOne({ _id: (review as any)._id }, { $set: { createdAt: reviewedAt, updatedAt: reviewedAt } });
      reviewIds[key] = String((review as any)._id);
    }
    this.ids['RV1-C02'] = reviewIds.C02;
    this.step('Past flight booking FB6, completed stay HB1 and 12 reviewed stays (RV1), each with a real Stripe test payment.');
    this.note('FB6', `U1, F6, Completed (history: Past), ${fb6.reference} (${fb6.intentId}).`);
    this.note('HB1', `U1, H1 Room 107, ${this.past(6)} -> ${this.past(4)}, Completed, no review yet (${hb1.reference}, ${hb1.intentId}).`);
    this.note('RV1', `12 reviews on H1 from Completed stays by U2, U5, U7 and C01-C09 on different dates (U5: "${texts[1][1]}").`);
    this.note('STR', 'Every Confirmed/Completed booking has a real Stripe test PaymentIntent (4242 card). FB2 and HB6 have real refunds; FB7/HB3 have cancelled intents.');
  }

  // ---------------------------------------------------------------- Itineraries
  private async itinerary(owner: Id, title: string, countries: string[], startDate: string, days: Array<{ city: string; notes: string; activities?: any[]; budgets?: any[]; transports?: any[] }>, visibility = ItineraryVisibility.PRIVATE) {
    const created: any = await this.itineraries.create(owner, { title, countryCodes: countries, startDate });
    const id = String(created._id);
    for (const day of days) {
      const added: any = await this.itineraries.addDay(owner, id, { cityCode: day.city, notes: day.notes });
      const dayId = String(added._id);
      for (const activity of day.activities ?? []) await this.itineraries.addItem(owner, id, dayId, 'activities', activity);
      for (const budget of day.budgets ?? []) await this.itineraries.addItem(owner, id, dayId, 'budgets', budget);
      for (const transport of day.transports ?? []) await this.itineraries.addItem(owner, id, dayId, 'transports', transport);
    }
    if (visibility === ItineraryVisibility.PUBLIC) await this.itineraries.update(owner, id, { visibility });
    return id;
  }

  private async createItineraries() {
    const { U1, U2, U5 } = this.ids;
    this.ids.I1 = await this.itinerary(U1, 'Cairo and Luxor Highlights', ['EG'], this.day(5), [
      { city: 'cairo', notes: 'Arrive, check in and walk along the Corniche.', activities: [{ name: 'Giza Pyramids and Sphinx', time: '09:00', description: 'Official attraction att-1.' }] },
      { city: 'cairo', notes: 'Museums and the old city.', activities: [{ name: 'Egyptian Museum', time: '10:00' }, { name: 'Khan el-Khalili bazaar', time: '17:00' }] },
      { city: SECOND_CITY, notes: 'Morning flight, Karnak in the afternoon.', activities: [{ name: 'Karnak Temple', time: '15:00' }] },
      { city: SECOND_CITY, notes: 'West bank day.', activities: [{ name: 'Valley of the Kings', time: '07:30' }] },
    ]);
    this.ids.I2 = await this.itinerary(U1, 'Nile Valley Journey', ['EG'], this.day(14), [
      { city: 'cairo', notes: 'Pyramids at opening time.', activities: [{ name: 'Pyramids morning walk', time: '08:00', cost: 700, currency: 'EGP', images: ['/uploads/eval-i2-1.jpg'] }], budgets: [{ category: 'food', description: 'Meals', amount: 600, currency: 'EGP' }, { category: 'accommodation', description: 'Nile Garden Hotel', amount: 1500, currency: 'EGP' }] },
      { city: 'cairo', notes: 'Coptic Cairo and a felucca at sunset.', activities: [{ name: 'Felucca ride', time: '17:30', cost: 400, currency: 'EGP', images: ['/uploads/eval-i2-2.jpg'] }], budgets: [{ category: 'food', description: 'Meals', amount: 600, currency: 'EGP' }] },
      { city: SECOND_CITY, notes: 'Fly south.', activities: [{ name: 'Luxor Temple by night', time: '19:00', cost: 500, currency: 'EGP' }], transports: [{ mode: 'Flight', fromCityCode: 'cairo', toCityCode: SECOND_CITY, amount: 2500, currency: 'EGP' }] },
      { city: SECOND_CITY, notes: 'Hot-air balloon at dawn.', activities: [{ name: 'Balloon flight', time: '05:30', cost: 60, currency: 'USD' }], budgets: [{ category: 'transport', description: 'Taxis', amount: 300, currency: 'EGP' }] },
      { city: SECOND_CITY, notes: 'Slow morning, then home.', activities: [{ name: 'Luxor Museum', time: '10:00' }] },
    ], ItineraryVisibility.PUBLIC);
    const sixty = Array.from({ length: 60 }, (_, i) => ({ city: i < 30 ? 'cairo' : SECOND_CITY, notes: `Day ${i + 1} of the long loop.` }));
    this.ids.I3 = await this.itinerary(U1, 'Sixty Days Along the Nile', ['EG'], this.day(40), sixty, ItineraryVisibility.PUBLIC);
    const clone: any = await this.itineraries.clone(U2, this.ids.I3);
    this.ids.I3c = String(clone._id);
    this.ids.I4 = await this.itinerary(U1, 'Budget Check: Cairo and Luxor', ['EG'], this.day(21), [
      { city: 'cairo', notes: '', activities: [{ name: 'Pyramids entry', cost: 700, currency: 'EGP' }], budgets: [{ category: 'food', description: 'Food', amount: 500, currency: 'EGP' }, { category: 'accommodation', description: 'Accommodation', amount: 2000, currency: 'EGP' }, { category: 'transport', description: 'Local transport', amount: 300, currency: 'EGP' }] },
      { city: SECOND_CITY, notes: '', transports: [{ mode: 'Train', fromCityCode: 'cairo', toCityCode: SECOND_CITY, amount: 1000, currency: 'EGP' }] },
    ]);
    this.ids.I5 = await this.itinerary(U1, 'Mixed Currency Evening', ['EG'], this.day(3), [
      { city: 'cairo', notes: 'Dinner cruise priced in dollars.', activities: [{ name: 'Nile dinner cruise', time: '20:00', cost: 50, currency: 'USD' }], budgets: [{ category: 'food', description: 'Food', amount: 1000, currency: 'EGP' }] },
    ]);
    this.ids.I6 = await this.itinerary(U5, 'Long Weekend in Dubai', ['AE'], this.day(30), [
      { city: 'dubai', notes: 'Old Dubai and the creek.', activities: [{ name: 'Burj Khalifa Observation Deck', time: '18:00' }] },
      { city: 'dubai', notes: 'Beach day.', activities: [{ name: 'Jumeirah beach', time: '10:00' }] },
    ], ItineraryVisibility.PUBLIC);
    this.ids.I7 = await this.itinerary(U2, 'Paris in Three Days', ['FR'], this.day(45), [
      { city: 'paris', notes: 'Museums.', activities: [{ name: 'Louvre Museum', time: '09:00' }] },
      { city: 'paris', notes: 'Walking.', activities: [{ name: 'Seine walk', time: '16:00' }] },
      { city: 'paris', notes: 'Markets.', activities: [{ name: 'Saint-Germain market', time: '11:00' }] },
    ], ItineraryVisibility.PUBLIC);
    this.step('Itineraries I1-I7 and the clone I3c.');
    this.note('I1', `U1, private, Egypt, starts ${this.day(5)}, 4 days: Cairo, Cairo, Luxor, Luxor (official IDs cairo/${SECOND_CITY}); notes and activities every day.`);
    this.note('I2', 'U1, public, "Nile Valley Journey", Egypt, 5 days; activities with images, budget and transport entries.');
    this.note('I3 / I3c', 'U1 public "Sixty Days Along the Nile" with exactly 60 days; U2 has cloned it (I3c, private, credited to U1).');
    this.note('I4', 'U1, private: food 500, accommodation 2,000, local transport 300, one activity 700, intercity train 1,000 - all EGP, total 4,500 EGP.');
    this.note('I5', 'U1, private: food 1,000 EGP + one activity costing 50 USD.');
    this.note('I6 / I7', 'I6: U5 public "Long Weekend in Dubai". I7: U2 public "Paris in Three Days" (reported in REP4).');
  }

  // ---------------------------------------------------------------- Blog
  private async post(author: Id, title: string, body: string, tags: string[], images: string[], status: BlogPostStatus, createdAt: Date) {
    const post: any = await this.blog.create(author, { title, body, tags, images, status });
    await this.postModel.collection.updateOne({ _id: post._id }, { $set: { createdAt, updatedAt: createdAt } });
    return String(post._id);
  }

  private async comment(author: Id, postId: Id, body: string, at: Date) {
    const comment: any = await this.blog.comment(author, postId, body);
    await this.commentModel.collection.updateOne({ _id: comment._id }, { $set: { createdAt: at, updatedAt: at } });
    return String(comment._id);
  }

  private async createBlog() {
    const { U1, U2, U5, U6 } = this.ids;
    const published = BlogPostStatus.PUBLISHED;
    this.ids.P1 = await this.post(U1, 'Planning Alexandria next', 'Draft notes for a coastal weekend: the library, the corniche and seafood in Anfoushi.', ['egypt', 'planning'], ['/uploads/eval-p1-1.jpg'], BlogPostStatus.DRAFT, this.at(this.past(2)));
    this.ids.P2 = await this.post(U1, 'Three Days on the Nile', 'We sailed south on a small felucca, stopped at quiet villages and watched the sun set behind the palms every evening. Here is what we packed and what we would change next time.', ['egypt', 'nile'], ['/uploads/eval-p2-1.jpg', '/uploads/eval-p2-2.png'], published, this.at(this.past(20)));
    this.ids.P3 = await this.post(U2, 'First Time in Paris', 'Three museums, two bakeries a day and a lot of walking along the Seine.', ['france', 'cities'], [], published, this.at(this.past(18)));
    this.ids.P15 = await this.post(U5, 'Dubai Skyline Weekend', 'A short guide to the creek, the souks and the best viewpoint at sunset.', ['dubai', 'weekend'], [], published, this.at(this.past(16)));
    this.ids.P16 = await this.post(U6, 'Red Sea Snorkelling Diary', 'Coral gardens, early starts and how we chose a responsible dive centre.', ['redsea', 'diving'], [], published, this.at(this.past(15)));

    // C1 / L1 by U2 on P2, plus U5's comment, C2 (reported in REP2).
    this.ids.C1 = await this.comment(U2, this.ids.P2, 'Lovely photos - which village was your favourite?', this.at(this.past(19), '12:00'));
    await this.blog.toggleLike(U2, this.ids.P2);
    this.ids['U5-comment'] = await this.comment(U5, this.ids.P2, 'Adding this to my list for next spring.', this.at(this.past(18), '08:30'));
    this.ids.C2 = await this.comment(this.ids.C03, this.ids.P2, 'Cheap tours!!! Message me for discount codes, best prices guaranteed!!!', this.at(this.past(17), '22:10'));
    // C3: on P3, for direct moderation (not reported).
    this.ids.C3 = await this.comment(this.ids.C06, this.ids.P3, 'Paris is overrated, nobody should go there.', this.at(this.past(16), '21:00'));

    // P4-P14: 11 published posts by different community authors containing "Luxor", tagged luxor, with distinct scores.
    const scores: Array<[number, number, number]> = [
      // [likes, comments, days ago]
      [8, 4, 30], [7, 4, 28], [6, 4, 26], [6, 3, 24], [5, 3, 22], [4, 3, 20], [4, 2, 18], [3, 2, 16], [2, 2, 14], [1, 1, 3], [2, 0, 12],
    ];
    const titles = ['Luxor at Dawn', 'A Week in Luxor', 'Luxor on a Budget', 'Luxor West Bank by Bicycle', 'Karnak and Beyond: Luxor', 'Luxor with Kids', 'Luxor Food Guide', 'Luxor in Summer', 'Hot-Air Balloons over Luxor', 'Luxor Temple at Night', 'Luxor Museum Notes'];
    const pool = [...COMMUNITY.map((c) => c.key), 'U6', 'U7'];
    for (let i = 0; i < 11; i++) {
      const key = `P${i + 4}`;
      const author = COMMUNITY[i].key;
      const [likes, comments, daysAgo] = scores[i];
      this.ids[key] = await this.post(this.ids[author], titles[i], `${titles[i]}: notes from my trip to Luxor, with tips on timing, tickets and getting around.`, ['luxor', 'egypt'], [], published, this.at(this.past(daysAgo)));
      const others = pool.filter((k) => k !== author);
      for (let l = 0; l < likes; l++) await this.blog.toggleLike(this.ids[others[l]], this.ids[key]);
      for (let c = 0; c < comments; c++) await this.comment(this.ids[others[others.length - 1 - c]], this.ids[key], `Thanks for the Luxor tips (${c + 1}).`, this.at(this.past(daysAgo - 1), `1${c}:00`));
    }
    this.step('Blog posts P1-P16, comments C1-C3 and like L1.');
    this.note('P1', 'U1 draft "Planning Alexandria next", tags egypt + planning, 1 image.');
    this.note('P2', 'U1 published "Three Days on the Nile", tags egypt + nile, 1 JPG + 1 PNG; comment C1 and like L1 by U2, a comment by U5, comment C2 by C03.');
    this.note('P3', 'U2 published "First Time in Paris" (comment C3 by C06).');
    this.note('P4-P14', 'C01-C11 each published one post containing "Luxor", tag luxor. Score (likes + comments): P4 12, P5 11, P6 10, P7 9, P8 8, P9 7, P10 6, P11 5, P12 4, P13 2 (3 days ago), P14 2 (12 days ago).');
    this.note('P15 / P16', 'P15: U5 published "Dubai Skyline Weekend". P16: U6 published "Red Sea Snorkelling Diary".');
    this.note('C1 / L1', 'U2 comment and like on P2.');
  }

  // ---------------------------------------------------------------- Reports and audit log
  private async createReportsAndAudit() {
    const rep = async (key: string, reporter: string, targetType: ReportTargetType, targetId: Id, reason: string) => {
      const report: any = await this.reports.create(this.ids[reporter], { targetType, targetId, reason });
      this.ids[key] = String(report._id);
    };
    await rep('REP1', 'U7', ReportTargetType.POST, this.ids.P5, 'Copied text from another travel site.');
    await rep('REP2', 'C05', ReportTargetType.COMMENT, this.ids.C2, 'Spam advertising.');
    await rep('REP3', 'U2', ReportTargetType.REVIEW, this.ids['RV1-C02'], 'This review mentions the wrong hotel.');
    await rep('REP4', 'C06', ReportTargetType.ITINERARY, this.ids.I7, 'Misleading itinerary title.');

    // LOG1: earlier admin actions, made through the same services the admin endpoints use.
    const admin = this.ids.A1;
    const setStatus = async (key: string, status: UserStatus.ACTIVE | UserStatus.SUSPENDED) => {
      const result = await this.accounts.setRegisteredUserStatus(this.ids[key], status);
      if (!result.changed) return;
      const suspended = status === UserStatus.SUSPENDED;
      await this.audit.recordUserStatusChange(admin, this.ids[key], suspended ? AdminAuditAction.USER_SUSPENDED : AdminAuditAction.USER_REACTIVATED);
      await this.notifications.create({ recipientUserId: this.ids[key], type: suspended ? NotificationType.ACCOUNT_SUSPENDED : NotificationType.ACCOUNT_REACTIVATED, title: suspended ? 'Account suspended' : 'Account reactivated', message: suspended ? 'An administrator has suspended your account.' : 'An administrator has reactivated your account.', entityType: 'account', entityId: this.ids[key] });
    };
    await setStatus('C10', UserStatus.SUSPENDED);
    await setStatus('C10', UserStatus.ACTIVE);
    await setStatus('U3', UserStatus.SUSPENDED);
    const old: any = await this.reports.create(this.ids.C09, { targetType: ReportTargetType.POST, targetId: this.ids.P3, reason: 'I do not like this post.' });
    await this.reports.resolve(admin, String(old._id), ReportResolution.DISMISSED);
    await this.audit.recordContentAction(admin, `report:${ReportTargetType.POST}`, this.ids.P3, AdminAuditAction.REPORT_RESOLVED);
    const events = await this.auditModel.find().sort({ _id: 1 }).lean().exec();
    for (const [index, event] of events.entries()) {
      const at = this.at(this.past(14 - index * 2), '11:30');
      await this.auditModel.collection.updateOne({ _id: event._id }, { $set: { createdAt: at } });
    }
    this.step(`Reports REP1-REP4 (open), ${events.length} earlier admin audit events.`);
    this.note('U3', `${ACCOUNTS.U3.email} - Suspended by the admin (in the audit log).`);
    this.note('REP1-REP4', 'Open reports: post P5 by U7, comment C2 (on P2) by C05, review by C02 in RV1 by U2, itinerary I7 by C06.');
    this.note('MOD1', 'Post P6 (by C03) and comment C3 (by C06 on P3) are not reported - for direct moderation.');
    this.note('LOG1', `${events.length} earlier admin actions: C10 suspended and reactivated, U3 suspended, a report on P3 dismissed.`);
  }

  // ---------------------------------------------------------------- FX and notifications
  private async cacheRates() {
    try {
      const rates: any = await this.rates.dailyRates();
      this.note('FX1', `Rates cached for ${rates.rateDate ?? this.today} (base USD, includes EGP and USD). Refreshed again by eval:reapply on the day.`);
    } catch (error) {
      console.warn(`[eval-seed] Could not cache today's exchange rates (${error instanceof Error ? error.message : error}). Run eval:reapply later.`);
      this.note('FX1', 'Not cached yet - run eval:reapply with internet access.');
    }
    this.note('FXF', 'Set FXRATES_API_BASE_URL=https://fx-unavailable.invalid/latest?base={base}&api_key={key} in the root .env, restart the backend, then run `npm run eval:reapply -- --fx-stale` so the next budget request calls the (broken) API. Remove the line and restart afterwards.');
  }

  private async notificationsSummary() {
    const unread = await this.notifications.unreadCount(this.ids.U1);
    this.note('NOT1', `U1 has ${unread} unread notifications: booking confirmations, a cancellation/refund (FB2, HB6) and the F4 schedule change.`);
    this.note('S1 / U4 / HOLD-F5', 'Created by `npm run eval:reapply` right before the slot (they expire after 30, 15 and 10 minutes).');
    this.note('NEW-MOD', `Not seeded. Moderator: ${LIVE_ITEMS.newModerator.email}, temporary password ${LIVE_ITEMS.newModerator.temporaryPassword}. Live registration: ${LIVE_ITEMS.registration.email}.`);
    this.note('AL3 / H3', `Not seeded. Airline "${LIVE_ITEMS.airline.name}" code ${LIVE_ITEMS.airline.code}, logo backend/evaluation/${LIVE_ITEMS.airline.logo}. Hotel "${LIVE_ITEMS.hotel.name}", ${LIVE_ITEMS.hotel.city}, ${LIVE_ITEMS.hotel.address}, photo backend/evaluation/${LIVE_ITEMS.hotel.photo}.`);
    this.note('ACC-LIST', `${7 + 5 + 1 + COMMUNITY.length} accounts: A1, U1-U7, M1-M5 and C01-C${COMMUNITY.length}.`);
    this.note('BON-*', 'Claimed bonus rows: ACC-02, ACC-07, GEN-01-B, FLT-27, FLT-28, HTL-26, ITN-27, ITN-28, BLG-13, BON-01, BON-02 (see evaluation/README.md step 7). FLT-27 demo: CAI-DXB Business, PPR301 (9,000) and OSL1101 (8,000).');
  }

  // ---------------------------------------------------------------- Output files
  private writeFiles() {
    const accountRows = [
      ['A1', 'admin', ACCOUNTS.A1, 'Seeded admin'], ['U1', 'user', ACCOUNTS.U1, 'Main traveller (EGP)'], ['U2', 'user', ACCOUNTS.U2, 'Second traveller'],
      ['U3', 'user', ACCOUNTS.U3, 'Suspended'], ['U4', 'user', ACCOUNTS.U4, 'Locked by eval:reapply (15 min)'], ['U5', 'user', ACCOUNTS.U5, 'Disposable (deactivation)'],
      ['U6', 'user', ACCOUNTS.U6, 'Suspension target'], ['U7', 'user', ACCOUNTS.U7, 'Admin password reset target'],
      ['M1', 'moderator', ACCOUNTS.M1, 'Airline AL1 Papyrus Air'], ['M2', 'moderator', ACCOUNTS.M2, 'Airline AL2 Oasis Line'], ['M3', 'moderator', ACCOUNTS.M3, 'Hotel H1 Nile Garden Hotel'],
      ['M4', 'moderator', ACCOUNTS.M4, 'Hotel H2 Garden City Inn'], ['M5', 'moderator', ACCOUNTS.M5, 'Airline AL4 Coral Coast Airways'],
      ...COMMUNITY.map((c) => [c.key, 'user', c, 'Community traveller']),
    ] as Array<[string, string, { name: string; email: string }, string]>;
    const accounts = [
      `# Evaluation accounts (evaluation date ${this.D}, database ${this.db})`, '',
      `Every account below uses the same password: \`${this.password}\``, '',
      '| Seed ID | Role | Name | Email | Notes |', '|---|---|---|---|---|',
      ...accountRows.map(([id, role, a, notes]) => `| ${id} | ${role} | ${a.name} | ${a.email} | ${notes} |`), '',
      '## Prepared for live creation (not seeded)', '',
      `- New moderator (ADM-S01): ${LIVE_ITEMS.newModerator.name}, ${LIVE_ITEMS.newModerator.email}, temporary password \`${LIVE_ITEMS.newModerator.temporaryPassword}\``,
      `- Live registration (ACC-S01): ${LIVE_ITEMS.registration.name}, ${LIVE_ITEMS.registration.email}, any valid password`,
      `- New airline (AL3): ${LIVE_ITEMS.airline.name}, code ${LIVE_ITEMS.airline.code}, logo \`backend/evaluation/${LIVE_ITEMS.airline.logo}\``,
      `- New hotel (H3): ${LIVE_ITEMS.hotel.name}, ${LIVE_ITEMS.hotel.city}, ${LIVE_ITEMS.hotel.address}, photo \`backend/evaluation/${LIVE_ITEMS.hotel.photo}\``, '',
      'Stripe test card: 4242 4242 4242 4242, any future expiry, any CVC. Declined card: 4000 0000 0000 0002.', '',
    ].join('\n');
    const manifest = [
      `# Seed manifest (evaluation date D = ${this.D})`, '',
      `Seeded ${new Date().toISOString()} into database \`${this.db}\`. All amounts in ${PLATFORM_CURRENCY}.`, '',
      '| Seed ID | What was created |', '|---|---|', ...this.manifest, '',
      '## Database IDs', '', '| Key | ObjectId |', '|---|---|', ...Object.entries(this.ids).map(([k, v]) => `| ${k} | ${v} |`), '',
    ].join('\n');
    const accountsPath = writeOutput('accounts.md', accounts);
    const manifestPath = writeOutput('manifest.md', manifest);
    writeOutput('ids.json', JSON.stringify({ evaluationDate: this.D, database: this.db, ids: this.ids }, null, 2));
    this.step(`Wrote ${accountsPath} and ${manifestPath}.`);
  }
}

async function main() {
  const args = readArgs();
  guardDatabase(args);
  if (!args.date || !/^\d{4}-\d{2}-\d{2}$/.test(args.date) || addDays(args.date, 0) !== args.date) throw new Error('Pass the evaluation date: npm run eval:seed -- --date YYYY-MM-DD');
  const today = todayIso();
  if (args.date < today || args.date > addDays(today, 7)) throw new Error(`The evaluation date must be between today (${today}) and 7 days from now, so that "past" rows are in the past and "future" rows stay in the future. Seed again closer to the date.`);
  const app = await openApp(args.db);
  try {
    await new EvaluationSeeder(app, args.date, args.db).run();
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => fail('eval-seed', error));
