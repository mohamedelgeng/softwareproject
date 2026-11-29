import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ReferenceDataController } from './reference-data.controller';
import { ReferenceDataService } from './reference-data.service';
import { Airport, AirportSchema } from './schemas/airport.schema';
import { Attraction, AttractionSchema } from './schemas/attraction.schema';
import { City, CitySchema } from './schemas/city.schema';
import { Country, CountrySchema } from './schemas/country.schema';
import { Currency, CurrencySchema } from './schemas/currency.schema';
import { FxRateCache, FxRateCacheSchema } from './schemas/fx-rate-cache.schema';
import { ExchangeRatesService } from './exchange-rates.service';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule,
    MongooseModule.forFeature([
      { name: Country.name, schema: CountrySchema },
      { name: City.name, schema: CitySchema },
      { name: Currency.name, schema: CurrencySchema },
      { name: Airport.name, schema: AirportSchema },
      { name: Attraction.name, schema: AttractionSchema },
      { name: FxRateCache.name, schema: FxRateCacheSchema },
    ]),
  ],
  controllers: [ReferenceDataController],
  providers: [ReferenceDataService,ExchangeRatesService],
  exports: [ReferenceDataService,ExchangeRatesService],
})
export class ReferenceDataModule {}
