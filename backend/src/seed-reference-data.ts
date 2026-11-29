import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ReferenceDataService } from './modules/reference-data/reference-data.service';

async function seedReferenceData(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const counts = await app.get(ReferenceDataService).seed();
    console.log(
      `[reference-seed] Complete. Database now matches the official dataset: ${counts.countries} countries, ${counts.cities} cities, ${counts.airports} airports, ${counts.attractions} attractions and ${counts.currencies} currencies.`,
    );
    console.log(
      `[reference-seed] Removed ${counts.removed} record(s) not in the dataset; updated ${counts.migratedRecords} hotel/itinerary record(s) that used old city codes.`,
    );
  } finally {
    await app.close();
  }
}

void seedReferenceData().catch((error: unknown) => {
  console.error(
    '[reference-seed] Failed. Check the database connection and the CSV files in backend/reference-data, then try again.',
  );
  if (error instanceof Error) console.error(error.message);
  process.exitCode = 1;
});
