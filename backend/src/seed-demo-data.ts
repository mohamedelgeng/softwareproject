import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { ConflictException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { AppModule } from './app.module';
import { AccountsService } from './modules/accounts/accounts.service';
import { User, UserRole } from './modules/accounts/schemas/user.schema';
import type { AuthenticatedUser } from './modules/auth/auth.types';
import { AirlinesService } from './modules/flights/airlines.service';
import { FlightsService } from './modules/flights/flights.service';
import { Airline } from './modules/flights/schemas/airline.schema';
import { CabinCategory } from './modules/flights/schemas/flight.schema';
import { localDateTimeToUtc, utcToLocalDateTime } from './modules/flights/local-time';
import { HotelsService } from './modules/hotels/hotels.service';
import { Hotel } from './modules/hotels/schemas/hotel.schema';
import { Room } from './modules/hotels/schemas/room.schema';
import { ReferenceDataService } from './modules/reference-data/reference-data.service';

/**
 * Demo data for trying the app and for evaluation: two fictional airlines with daily flights
 * between the official airports, one fictional hotel per official city, and demo accounts.
 * Everything goes through the normal services, so every business rule applies. Safe to rerun:
 * existing demo records are reused, and rerunning later adds flights for the new dates.
 *
 * All names are invented for this course project and do not refer to real companies.
 */

const FLIGHT_DAYS = 14;
const ROOM_DAYS = 90;

const AIRLINES = [
  {
    code: 'SDL',
    name: 'Sandline Airways',
    moderator: { name: 'Sandline Demo Moderator', email: 'airline.sandline.demo@example.com' },
    policy: { extraBagPrice: 35, maxExtraBags: 2, cancellationTiers: [{ daysBeforeDeparture: 30, refundPercentage: 90 }, { daysBeforeDeparture: 7, refundPercentage: 50 }, { daysBeforeDeparture: 1, refundPercentage: 10 }] },
  },
  {
    code: 'AZC',
    name: 'Azure Coast Air',
    moderator: { name: 'Azure Coast Demo Moderator', email: 'airline.azurecoast.demo@example.com' },
    policy: { extraBagPrice: 25, maxExtraBags: 3, cancellationTiers: [{ daysBeforeDeparture: 14, refundPercentage: 75 }, { daysBeforeDeparture: 3, refundPercentage: 25 }] },
  },
];

/** [from, to, block time in minutes, departure local time, airline code, flight-number base]. Each runs both ways. */
const ROUTES: [string, string, number, string, string, number][] = [
  ['CAI', 'DXB', 230, '08:30', 'SDL', 100],
  ['CAI', 'LHR', 330, '10:15', 'SDL', 110],
  ['CAI', 'RUH', 150, '13:40', 'SDL', 120],
  ['CAI', 'FRA', 270, '07:50', 'AZC', 200],
  ['DXB', 'LHR', 450, '09:05', 'AZC', 210],
  ['DXB', 'HND', 580, '22:30', 'SDL', 130],
  ['LHR', 'JFK', 480, '11:20', 'AZC', 220],
  ['CDG', 'FRA', 75, '17:45', 'AZC', 230],
  ['JFK', 'CDG', 445, '18:30', 'AZC', 240],
  ['RUH', 'DXB', 105, '15:10', 'SDL', 140],
];

const HOTELS = [
  { cityCode: 'cairo', countryCode: 'EG', name: 'Nile Courtyard Hotel', address: '12 Corniche Street, Garden City', star: 4, moderator: { name: 'Nile Courtyard Demo Moderator', email: 'hotel.nilecourtyard.demo@example.com' } },
  { cityCode: 'dubai', countryCode: 'AE', name: 'Creekside Tower Hotel', address: '40 Creek Road, Deira', star: 5 },
  { cityCode: 'london', countryCode: 'GB', name: 'Thameswalk Hotel', address: '8 Riverside Lane, Southwark', star: 4 },
  { cityCode: 'new_york', countryCode: 'US', name: 'Hudson Row Hotel', address: '215 West 44th Street, Midtown', star: 4 },
  { cityCode: 'paris', countryCode: 'FR', name: 'Maison Rive Gauche', address: '17 Rue des Libraires, 6th arrondissement', star: 3 },
  { cityCode: 'tokyo', countryCode: 'JP', name: 'Sakura Gate Hotel', address: '3-5 Kanda, Chiyoda', star: 4 },
  { cityCode: 'riyadh', countryCode: 'SA', name: 'Palm Oasis Residence', address: '90 King Fahd Road, Olaya', star: 5 },
  { cityCode: 'frankfurt', countryCode: 'DE', name: 'Mainbridge Hotel', address: '22 Uferstrasse, Sachsenhausen', star: 3 },
];

const ROOM_TYPES = [
  { name: 'Standard Double', type: 'Double', beds: 1, capacity: 2, roomCount: 6, price: 1.0 },
  { name: 'Twin Room', type: 'Twin', beds: 2, capacity: 2, roomCount: 4, price: 1.05 },
  { name: 'Deluxe King', type: 'King', beds: 1, capacity: 3, roomCount: 3, price: 1.6 },
  { name: 'Family Suite', type: 'Suite', beds: 3, capacity: 5, roomCount: 2, price: 2.4 },
];

const TRAVELLER = { name: 'Demo Traveller', email: 'traveller.demo@example.com' };

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

function cabinsFor(minutes: number) {
  const economy = Math.round(60 + minutes * 0.35);
  const cabins = [
    { category: CabinCategory.ECONOMY, seatCount: 120, price: economy, freeBaggageBags: 1, maxBagWeightKg: 23 },
    { category: CabinCategory.PREMIUM_ECONOMY, seatCount: 24, price: Math.round(economy * 1.6), freeBaggageBags: 2, maxBagWeightKg: 23 },
    { category: CabinCategory.BUSINESS, seatCount: 16, price: Math.round(economy * 3), freeBaggageBags: 2, maxBagWeightKg: 32 },
  ];
  if (minutes >= 400) cabins.push({ category: CabinCategory.FIRST, seatCount: 6, price: Math.round(economy * 5), freeBaggageBags: 3, maxBagWeightKg: 32 });
  return cabins;
}

async function seedDemoData(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const password = app.get(ConfigService).get<string>('DEMO_PASSWORD')?.trim() ?? '';
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/.test(password)) {
      throw new Error('Set DEMO_PASSWORD in the root .env (8-128 characters with at least one letter and one digit). It is the password of every demo account.');
    }
    const users = app.get<Model<User>>(getModelToken(User.name), { strict: false });
    const airlineModel = app.get<Model<Airline>>(getModelToken(Airline.name), { strict: false });
    const hotelModel = app.get<Model<Hotel>>(getModelToken(Hotel.name), { strict: false });
    const roomModel = app.get<Model<Room>>(getModelToken(Room.name), { strict: false });
    const accounts = app.get(AccountsService);
    const airlines = app.get(AirlinesService);
    const flights = app.get(FlightsService);
    const hotels = app.get(HotelsService);
    const reference = app.get(ReferenceDataService);

    const admin = await users.findOne({ role: UserRole.ADMIN }).lean().exec();
    if (!admin) throw new Error('No admin account exists. Run `npm run seed:admin` first.');
    const adminActor: AuthenticatedUser = { id: String(admin._id), role: 'admin', name: admin.name, email: admin.email, mustChangePassword: false, emailVerified: true, moderatorProviderType: null, moderatorProviderId: null };
    if ((await reference.listAirports({})).length === 0) throw new Error('No airports found. Run `npm run seed:reference-data` first.');

    /** A moderator for one provider. Demo moderators skip the first-login password change so evaluators can sign straight in. */
    async function ensureModerator(m: { name: string; email: string }, providerType: 'hotel' | 'airline', providerId: string): Promise<AuthenticatedUser> {
      let user = await users.findOne({ email: m.email }).lean().exec();
      if (!user) {
        const created = await accounts.createModerator({ ...m, temporaryPassword: password, providerType, providerId });
        if (providerType === 'airline') await airlines.assignModerator(providerId, created.id);
        else await hotels.assignModerator(providerId, created.id);
        await users.updateOne({ _id: created.id }, { $set: { mustChangePassword: false } }).exec();
        user = await users.findById(created.id).lean().exec();
      }
      return { id: String(user!._id), role: 'moderator', name: user!.name, email: user!.email, mustChangePassword: false, emailVerified: true, moderatorProviderType: providerType, moderatorProviderId: providerId };
    }

    // Airlines, their moderators and policies
    const airlineActors = new Map<string, AuthenticatedUser>();
    for (const a of AIRLINES) {
      const existing = await airlineModel.findOne({ code: a.code }).lean().exec();
      const id = existing ? String(existing._id) : (await airlines.create({ name: a.name, code: a.code })).id;
      const actor = await ensureModerator(a.moderator, 'airline', id);
      await airlines.updateOwn(a.policy, actor);
      airlineActors.set(a.code, actor);
    }

    // Daily flights in both directions; duplicates (same number and date) are skipped.
    const zone = new Map((await reference.listAirports({})).map((a) => [a.iataCode, a.timeZone]));
    let createdFlights = 0;
    let skippedFlights = 0;
    for (let day = 1; day <= FLIGHT_DAYS; day++) {
      for (const [from, to, minutes, time, code, base] of ROUTES) {
        for (const [dep, arr, number] of [[from, to, base], [to, from, base + 1]] as const) {
          const departureLocal = `${isoDay(day)}T${dep === from ? time : `${pad((Number(time.slice(0, 2)) + 6) % 24)}${time.slice(2)}`}`;
          const departureUtc = localDateTimeToUtc(departureLocal, zone.get(dep)!);
          const arrivalLocal = utcToLocalDateTime(new Date(departureUtc.getTime() + minutes * 60_000), zone.get(arr)!);
          try {
            await flights.create({ flightNumber: `${code}${number}`, departureAirportCode: dep, arrivalAirportCode: arr, departureLocalDateTime: departureLocal, arrivalLocalDateTime: arrivalLocal, cabins: cabinsFor(minutes) }, airlineActors.get(code)!);
            createdFlights++;
          } catch (error) {
            if (error instanceof ConflictException) skippedFlights++;
            else throw error;
          }
        }
      }
    }

    // One hotel per official city, with rooms bookable for the next ROOM_DAYS days.
    let createdHotels = 0;
    let createdRooms = 0;
    for (const [index, h] of HOTELS.entries()) {
      const existing = await hotelModel.findOne({ name: h.name, cityCode: h.cityCode }).lean().exec();
      const hotelId = existing
        ? String(existing._id)
        : (
            await hotels.createHotel({
              name: h.name,
              description: `A ${h.star}-star demo hotel in ${h.cityCode.replace('_', ' ')} for trying the platform. All details are fictional.`,
              cityCode: h.cityCode,
              countryCode: h.countryCode,
              address: h.address,
              starClass: h.star,
              amenities: ['Free Wi-Fi', 'Air conditioning', '24-hour reception', ...(h.star >= 4 ? ['Restaurant', 'Fitness centre'] : []), ...(h.star === 5 ? ['Pool', 'Spa'] : [])],
              checkInTime: index % 2 ? '14:00' : '15:00',
              checkOutTime: index % 2 ? '12:00' : '11:00',
              cancellationTiers: index % 2 ? [{ daysBeforeCheckIn: 7, refundPercentage: 100 }, { daysBeforeCheckIn: 2, refundPercentage: 50 }] : [{ daysBeforeCheckIn: 3, refundPercentage: 100 }],
            })
          ).id;
      if (!existing) createdHotels++;
      if (h.moderator) await ensureModerator(h.moderator, 'hotel', hotelId);
      if ((await roomModel.countDocuments({ hotelId }).exec()) === 0) {
        const basePrice = 40 + h.star * 25;
        for (const r of ROOM_TYPES) {
          await hotels.createRoom(
            hotelId,
            { name: r.name, type: r.type, beds: r.beds, capacity: r.capacity, roomCount: r.roomCount, amenities: [], availability: [{ startDate: isoDay(0), endDate: isoDay(ROOM_DAYS), nightlyPrice: Math.round(basePrice * r.price), availableRooms: r.roomCount }] },
            adminActor,
          );
          createdRooms++;
        }
      }
    }

    // A traveller account for booking.
    if (!(await users.findOne({ email: TRAVELLER.email }).lean().exec())) {
      const traveller = await accounts.register({ ...TRAVELLER, password, termsAccepted: true });
      await accounts.markEmailVerified(traveller.id);
    }

    console.log(`[demo-seed] Flights: ${createdFlights} created, ${skippedFlights} already existed (next ${FLIGHT_DAYS} days, ${ROUTES.length * 2} routes).`);
    console.log(`[demo-seed] Hotels: ${createdHotels} created, ${createdRooms} room types added (bookable for the next ${ROOM_DAYS} days).`);
    console.log('[demo-seed] Demo accounts (password: DEMO_PASSWORD from .env):');
    for (const email of [TRAVELLER.email, ...AIRLINES.map((a) => a.moderator.email), HOTELS[0].moderator!.email]) console.log(`  - ${email}`);
  } finally {
    await app.close();
  }
}

void seedDemoData().catch((error: unknown) => {
  console.error('[demo-seed] Failed.', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
