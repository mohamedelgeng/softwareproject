import { ConfigService } from '@nestjs/config';
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_COLLECTIONS, ASSETS_DIR, connectionOf, fail, guardDatabase, openApp, readArgs, readSnapshot, wipeApplicationData } from './eval-common';

/**
 * Restores the evaluation database to the state saved right after `eval:seed`:
 *
 *   npm run eval:reset
 *
 * Every application collection is emptied and refilled from backend/evaluation/output/snapshot.json
 * with the same documents and IDs, so rows changed during the evaluation ("Yes - restore") come
 * back and items created live ("Yes - remove") disappear. Stripe is not touched: payments and
 * refunds made during the evaluation stay in the Stripe dashboard. Everyone is logged out.
 * Run `eval:reapply` afterwards for the time-limited rows.
 */
async function main() {
  const args = readArgs();
  guardDatabase(args);
  const snapshot = readSnapshot();
  if (snapshot.meta.database !== args.db && !args.force) {
    throw new Error(`The snapshot was taken from database "${snapshot.meta.database}", not "${args.db}". Pass --db ${snapshot.meta.database} (or --force).`);
  }
  const app = await openApp(args.db);
  try {
    const connection = connectionOf(app);
    await wipeApplicationData(connection);
    let total = 0;
    for (const name of APP_COLLECTIONS) {
      const documents = snapshot.collections[name] ?? [];
      if (documents.length) await connection.db!.collection(name).insertMany(documents);
      total += documents.length;
    }
    const uploads = resolve(app.get(ConfigService).get<string>('UPLOAD_DIR', 'uploads'));
    mkdirSync(uploads, { recursive: true });
    for (const file of readdirSync(ASSETS_DIR)) copyFileSync(resolve(ASSETS_DIR, file), resolve(uploads, file));
    console.log(`[eval-reset] Restored ${total} documents in "${args.db}" from the seed of ${snapshot.meta.seededAt} (evaluation date ${snapshot.meta.evaluationDate}).`);
    console.log('[eval-reset] Everyone is logged out. Run `npm run eval:reapply` for U4, S1, HOLD-F5 and today\'s FX rates.');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => fail('eval-reset', error));
