import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import mongoose, { type Connection } from 'mongoose';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Shared helpers for the final-evaluation scripts (seed, re-apply, reset). See
 * backend/evaluation/README.md for how and when to run them.
 */

/** backend/evaluation (the same relative path works from src/ and from the compiled dist-eval/). */
export const EVAL_DIR = resolve(__dirname, '..', '..', 'evaluation');
export const ASSETS_DIR = resolve(EVAL_DIR, 'assets');
export const TEST_FILES_DIR = resolve(EVAL_DIR, 'test-files');
/** Generated files: credentials, manifest and the reset snapshot. Git-ignored. */
export const OUTPUT_DIR = resolve(EVAL_DIR, 'output');
export const SNAPSHOT_FILE = resolve(OUTPUT_DIR, 'snapshot.json');

/** The evaluation data lives in its own database so the development data is never touched. */
export const DEFAULT_EVAL_DB = 'travel_platform_eval';

/** Every collection the application writes. Reference data (countries, cities, ...) is not listed: it is never wiped. */
export const APP_COLLECTIONS = [
  'users', 'sessions', 'airlines', 'flights', 'hotels', 'hotel_rooms', 'hotel_room_inventory', 'bookings',
  'hotel_reviews', 'itineraries', 'blog_posts', 'blog_comments', 'content_reports', 'admin_audit_events',
  'notifications', 'fx_rate_cache', 'account_tokens', 'favourites', 'seat_assignments',
];

/** Seeded accounts. Every one uses the evaluation password (EVAL_PASSWORD in the root .env). */
export const ACCOUNTS = {
  A1: { name: 'Evaluation Admin', email: 'eval.admin@example.com' },
  U1: { name: 'Laila Hassan', email: 'eval.u1@example.com' },
  U2: { name: 'Omar Farouk', email: 'eval.u2@example.com' },
  U3: { name: 'Karim Adel', email: 'eval.u3.suspended@example.com' },
  U4: { name: 'Salma Nabil', email: 'eval.u4.locked@example.com' },
  U5: { name: 'Youssef Samir', email: 'eval.u5.disposable@example.com' },
  U6: { name: 'Mona Khaled', email: 'eval.u6@example.com' },
  U7: { name: 'Tarek Mostafa', email: 'eval.u7@example.com' },
  M1: { name: 'Papyrus Air Moderator', email: 'eval.m1.papyrus@example.com' },
  M2: { name: 'Oasis Line Moderator', email: 'eval.m2.oasis@example.com' },
  M3: { name: 'Nile Garden Moderator', email: 'eval.m3.nilegarden@example.com' },
  M4: { name: 'Garden City Inn Moderator', email: 'eval.m4.gardencity@example.com' },
  M5: { name: 'Coral Coast Moderator', email: 'eval.m5.coralcoast@example.com' },
} as const;
export type AccountKey = keyof typeof ACCOUNTS;

/** Community travellers: authors of the "Luxor" search posts (P4-P14) and of the H1 reviews (RV1). */
export const COMMUNITY = [
  'Nadia Fawzy', 'Ahmed Ragab', 'Rana Sherif', 'Hossam Lotfy', 'Dina Magdy', 'Sherif Anwar',
  'Yara Helmy', 'Mahmoud Saleh', 'Farida Kamel', 'Bassem Wahba', 'Noha Ezzat',
].map((name, index) => ({ key: `C${String(index + 1).padStart(2, '0')}`, name, email: `eval.c${String(index + 1).padStart(2, '0')}@example.com` }));

/** Values for the items the evaluator creates live (NOT seeded). */
export const LIVE_ITEMS = {
  newModerator: { name: 'Live Moderator', email: 'eval.new.moderator@example.com', temporaryPassword: 'Welcome2Eval' },
  registration: { name: 'Live Traveller', email: 'eval.new.traveller@example.com' },
  airline: { name: 'Lotus Sky Airlines', code: 'LTS', logo: 'test-files/airline-logo.png' },
  hotel: { name: 'Pyramid View Suites', city: 'Cairo (cairo, EG)', address: '5 Pyramids Road, Cairo', photo: 'test-files/hotel-photo.jpg' },
};

/** Airline codes and flight numbers used by the seed (found again by the re-apply script). */
export const AIRLINE_CODES = { AL1: 'PPR', AL2: 'OSL', AL4: 'CRL' } as const;
export const HOLD_F5_FLIGHT = 'PPR501';

export type CliArgs = { date?: string; db: string; force: boolean; flags: Set<string> };

/** --date YYYY-MM-DD, --db <name>, --force, and any other --flag. */
export function readArgs(argv = process.argv.slice(2)): CliArgs {
  const args: CliArgs = { db: DEFAULT_EVAL_DB, force: false, flags: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--date') args.date = argv[++i];
    else if (arg.startsWith('--date=')) args.date = arg.slice(7);
    else if (arg === '--db') args.db = argv[++i];
    else if (arg.startsWith('--db=')) args.db = arg.slice(5);
    else if (arg === '--force') args.force = true;
    else if (arg.startsWith('--')) args.flags.add(arg.slice(2));
    else throw new Error(`Unexpected argument "${arg}".`);
  }
  if (!/^[A-Za-z0-9_-]{1,38}$/.test(args.db ?? '')) throw new Error('--db must be a database name (letters, digits, _ or -).');
  return args;
}

/** Refuses the development database unless --force is given: these scripts wipe and rewrite data. */
export function guardDatabase(args: CliArgs) {
  if (args.db === 'travel_platform' && !args.force) {
    throw new Error('Refusing to wipe the development database "travel_platform". Use the default evaluation database, or pass --force if you really mean it.');
  }
}

/** Starts the backend's modules (no HTTP server) against the chosen database. */
export async function openApp(db: string): Promise<INestApplicationContext> {
  process.env.MONGODB_DB_NAME = db;
  const { AppModule } = await import('../app.module');
  return NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
}

export function connectionOf(app: INestApplicationContext): Connection {
  return app.get<Connection>(getConnectionToken(), { strict: false });
}

export function evaluationPassword(): string {
  const password = (process.env.EVAL_PASSWORD ?? '').trim();
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,128}$/.test(password)) {
    throw new Error('Set EVAL_PASSWORD in the root .env (8-128 characters with at least one letter and one digit). It is the password of every seeded evaluation account.');
  }
  return password;
}

export function stripeTestKey(): string {
  const key = (process.env.STRIPE_SECRET_KEY ?? '').trim();
  if (!key.startsWith('sk_test_')) throw new Error('STRIPE_SECRET_KEY in the root .env must be a Stripe test-mode secret key (sk_test_...).');
  return key;
}

/** A POST to the Stripe API (test mode). Throws with Stripe's own message when the call fails. */
export async function stripePost<T = any>(key: string, path: string, params: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
    body: new URLSearchParams(params),
  });
  const body = (await response.json()) as any;
  if (!response.ok) throw new Error(`Stripe ${path} failed: ${body?.error?.message ?? response.status}`);
  return body as T;
}

/** YYYY-MM-DD plus n days. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function writeOutput(name: string, content: string): string {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const path = resolve(OUTPUT_DIR, name);
  writeFileSync(path, content, 'utf8');
  return path;
}

/** Saves every application collection as Extended JSON, so a reset restores the exact documents and IDs. */
export async function saveSnapshot(connection: Connection, meta: Record<string, unknown>) {
  const collections: Record<string, unknown[]> = {};
  for (const name of APP_COLLECTIONS) collections[name] = await connection.db!.collection(name).find().toArray();
  const { EJSON } = mongoose.mongo.BSON;
  writeOutput('snapshot.json', EJSON.stringify({ meta, collections }, { relaxed: false }));
}

export function readSnapshot(): { meta: Record<string, any>; collections: Record<string, any[]> } {
  if (!existsSync(SNAPSHOT_FILE)) throw new Error(`No snapshot found at ${SNAPSHOT_FILE}. Run the seed first.`);
  const { EJSON } = mongoose.mongo.BSON;
  return EJSON.parse(readFileSync(SNAPSHOT_FILE, 'utf8'), { relaxed: false }) as any;
}

/** Deletes every document of the application collections (indexes stay). */
export async function wipeApplicationData(connection: Connection) {
  for (const name of APP_COLLECTIONS) await connection.db!.collection(name).deleteMany({});
}

export function fail(prefix: string, error: unknown) {
  console.error(`[${prefix}] Failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
