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
      `[reference-seed] Complete. Added ${counts.countries} countries, ${counts.cities} cities, ${counts.currencies} currencies, and ${counts.airports} airports.`,
    );
  } finally {
    await app.close();
  }
}

void seedReferenceData().catch((error: unknown) => {
  console.error(
    '[reference-seed] Failed. Check the database connection and try again.',
  );
  if (error instanceof Error) console.error(error.message);
  process.exitCode = 1;
});
