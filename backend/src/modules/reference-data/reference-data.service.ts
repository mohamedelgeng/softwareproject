import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Airport } from './schemas/airport.schema';
import { City } from './schemas/city.schema';
import { Country } from './schemas/country.schema';
import { Currency } from './schemas/currency.schema';
import { AIRPORTS, CITIES, COUNTRIES, CURRENCIES } from './reference-data.constants';

@Injectable()
export class ReferenceDataService {
  constructor(
    @InjectModel(Country.name) private readonly countries: Model<Country>,
    @InjectModel(City.name) private readonly cities: Model<City>,
    @InjectModel(Currency.name) private readonly currencies: Model<Currency>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
  ) {}

  listCountries() {
    return this.countries.find().sort({ name: 1 }).lean().exec();
  }

  listCities(filters: { countryCode?: string }) {
    return this.cities
      .find(filters.countryCode ? { countryCode: filters.countryCode } : {})
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  listCurrencies() {
    return this.currencies.find().sort({ code: 1 }).lean().exec();
  }

  listAirports(filters: { countryCode?: string; cityCode?: string }) {
    const query: Record<string, string> = {};
    if (filters.countryCode) query.countryCode = filters.countryCode;
    if (filters.cityCode) query.cityCode = filters.cityCode;
    return this.airports.find(query).sort({ iataCode: 1 }).lean().exec();
  }

  findAirportByCode(iataCode: string) {
    return this.airports.findOne({ iataCode: iataCode.toUpperCase() }).lean().exec();
  }

  findCityByCode(code: string) {
    return this.cities.findOne({ code: code.toUpperCase() }).lean().exec();
  }

  async seed(): Promise<{ countries: number; cities: number; currencies: number; airports: number }> {
    const [countries, cities, currencies, airports] = await Promise.all([
      this.countries.bulkWrite(
        COUNTRIES.map((record) => ({
          updateOne: {
            filter: { code: record.code },
            update: { $setOnInsert: record },
            upsert: true,
          },
        })),
      ),
      this.cities.bulkWrite(
        CITIES.map((record) => ({
          updateOne: {
            filter: { code: record.code },
            update: { $setOnInsert: record },
            upsert: true,
          },
        })),
      ),
      this.currencies.bulkWrite(
        CURRENCIES.map((record) => ({
          updateOne: {
            filter: { code: record.code },
            update: { $setOnInsert: record },
            upsert: true,
          },
        })),
      ),
      this.airports.bulkWrite(
        AIRPORTS.map((record) => ({
          updateOne: {
            filter: { iataCode: record.iataCode },
            update: { $setOnInsert: record },
            upsert: true,
          },
        })),
      ),
    ]);
    return {
      countries: countries.upsertedCount,
      cities: cities.upsertedCount,
      currencies: currencies.upsertedCount,
      airports: airports.upsertedCount,
    };
  }
}
