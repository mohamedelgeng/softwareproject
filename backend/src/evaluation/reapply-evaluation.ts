import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { User } from '../modules/accounts/schemas/user.schema';
import { AuthService } from '../modules/auth/auth.service';
import { Session } from '../modules/auth/schemas/session.schema';
import { BookingsService } from '../modules/bookings/bookings.service';
import { Booking, BookingStatus } from '../modules/bookings/schemas/booking.schema';
import { CabinCategory, Flight } from '../modules/flights/schemas/flight.schema';
import { ExchangeRatesService } from '../modules/reference-data/exchange-rates.service';
import { FxRateCache } from '../modules/reference-data/schemas/fx-rate-cache.schema';
import { ACCOUNTS, HOLD_F5_FLIGHT, addDays, evaluationPassword, fail, guardDatabase, openApp, readArgs, todayIso, writeOutput } from './eval-common';

/**
 * Re-creates the Seed List rows that expire, right before the evaluation slot:
 *
 *   npm run eval:reapply
 *
 * - U4: five wrong passwords through the real login, so the account is locked for 15 minutes.
 * - S1: a new U2 session whose last activity is 31 minutes ago (the 30-minute inactivity limit
 *   has passed). Its cookies are written to backend/evaluation/output/s1-session.md. Add
 *   --expire-u2-browser to also expire every other U2 session (e.g. a browser already logged in).
 * - HOLD-F5: a fresh 10-minute Pending Payment hold on F5 (by U7); an older one is expired first.
 * - FX1: today's exchange rates cached. With --fx-stale it instead marks the cache as not fetched
 *   today, so the next budget request calls the FX API (used for the FXF failure test).
 */
async function main() {
  const args = readArgs();
  guardDatabase(args);
  const app = await openApp(args.db);
  try {
    const model = <T>(name: string) => app.get<Model<T>>(getModelToken(name), { strict: false });
    const users = model<User>(User.name);
    const sessions = model<Session>(Session.name);
    const bookingModel = model<Booking>(Booking.name);
    const flights = model<Flight>(Flight.name);
    const fxCache = model<FxRateCache>(FxRateCache.name);
    const auth = app.get(AuthService);
    const bookings = app.get(BookingsService);
    const password = evaluationPassword();
    const now = new Date();
    const local = (date: Date) => date.toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'medium' }) + ' (Cairo)';
    const lines: string[] = [];

    // U4: lock through the real login path.
    const u4 = await users.findOne({ email: ACCOUNTS.U4.email }).lean().exec();
    if (!u4) throw new Error('U4 not found. Run eval:seed first (and check --db).');
    await users.updateOne({ _id: u4._id }, { $set: { failedLoginAttempts: 0, lockUntil: null } }).exec();
    for (let attempt = 1; attempt <= 5; attempt++) {
      try { await auth.login(ACCOUNTS.U4.email, `wrong-password-${attempt}`); } catch { /* expected: 401, then 423 on the fifth */ }
    }
    const locked = await users.findById(u4._id).lean().exec();
    if (!locked?.lockUntil || locked.lockUntil <= now) throw new Error('U4 did not get locked.');
    lines.push(`U4 locked after 5 failed logins until ${local(locked.lockUntil)}.`);

    // S1: a U2 session idle for 31 minutes.
    const u2 = await users.findOne({ email: ACCOUNTS.U2.email }).lean().exec();
    if (!u2) throw new Error('U2 not found.');
    const tokens = await auth.login(ACCOUNTS.U2.email, password);
    const session = await sessions.findOne({ userId: u2._id, revokedAt: null }).sort({ createdAt: -1 }).lean().exec();
    const idleSince = new Date(now.getTime() - 31 * 60_000);
    const keepRecordUntil = new Date(now.getTime() + 4 * 3600_000);
    await sessions.updateOne({ _id: session!._id }, { $set: { lastActivityAt: idleSince, expiresAt: keepRecordUntil } }).exec();
    if (args.flags.has('expire-u2-browser')) {
      const result = await sessions.updateMany({ userId: u2._id, revokedAt: null }, { $set: { lastActivityAt: idleSince, expiresAt: keepRecordUntil } }).exec();
      lines.push(`S1: ${result.modifiedCount} U2 session(s) set idle since ${local(idleSince)}.`);
    } else {
      lines.push(`S1: U2 session ${session!._id} idle since ${local(idleSince)} - cookies in backend/evaluation/output/s1-session.md.`);
    }
    writeOutput('s1-session.md', [
      '# S1 - inactive U2 session', '',
      `Session \`${session!._id}\` (collection \`sessions\`): lastActivityAt ${idleSince.toISOString()} (${local(idleSince)}), more than 30 minutes ago.`, '',
      'Use it in a private browser window on http://localhost:3001 - open the console and run:', '',
      '```js', `document.cookie = "access_token=${tokens.accessToken}; path=/";`, `document.cookie = "refresh_token=${tokens.refreshToken}; path=/";`, 'location.reload();', '```', '',
      'Any request with these cookies is rejected with 401 "Session expired. Please log in again." and the session is revoked. With curl:', '',
      '```bash', `curl -i http://localhost:3000/api/auth/me -H "Cookie: access_token=${tokens.accessToken}"`, '```', '',
    ].join('\n'));

    // HOLD-F5: a fresh 10-minute hold on F5 by U7.
    const u7 = await users.findOne({ email: ACCOUNTS.U7.email }).lean().exec();
    const f5 = await flights.findOne({ flightNumber: HOLD_F5_FLIGHT }).sort({ departureAt: -1 }).lean().exec();
    if (!u7 || !f5) throw new Error('U7 or F5 not found.');
    const previous = await bookingModel.updateMany({ userId: u7._id, flightId: f5._id, status: BookingStatus.PENDING_PAYMENT }, { $set: { expiresAt: new Date(now.getTime() - 1000) } }).exec();
    if (previous.modifiedCount) await bookings.expirePendingHolds();
    const hold = await bookings.createFlightHold(
      { id: String(u7._id), role: 'user' as any, name: u7.name, email: u7.email, mustChangePassword: false, emailVerified: true, moderatorProviderType: null, moderatorProviderId: null },
      { flightId: String(f5._id), cabinCategory: CabinCategory.ECONOMY, acceptPolicies: true, passengers: [{ fullName: u7.name, dateOfBirth: '1988-07-02', identityNumber: 'EG7HOLD05', extraBags: 0, extraBagWeightsKg: [] }] } as any,
    );
    lines.push(`HOLD-F5: Pending Payment hold ${hold.id} by U7 on ${HOLD_F5_FLIGHT}, expires ${local(new Date(hold.expiresAt))}.`);

    // FX1 / FXF
    if (args.flags.has('fx-stale')) {
      const result = await fxCache.updateMany({}, { $set: { fetchedOn: addDays(todayIso(), -1) } }).exec();
      lines.push(`FX: ${result.modifiedCount} cached rate set(s) marked as fetched yesterday; the next budget request calls the FX API.`);
    } else {
      try {
        const rates: any = await app.get(ExchangeRatesService).dailyRates();
        lines.push(`FX1: exchange rates cached (rate date ${rates.rateDate ?? todayIso()}).`);
      } catch (error) {
        lines.push(`FX1: could not refresh rates (${error instanceof Error ? error.message : error}).`);
      }
    }

    for (const line of lines) console.log(`[eval-reapply] ${line}`);
    console.log('[eval-reapply] The lock lasts 15 minutes, the hold 10 minutes: run this again if the slot starts later.');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => fail('eval-reapply', error));
