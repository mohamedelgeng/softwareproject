import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';
import { Airport } from './schemas/airport.schema';
import { Attraction } from './schemas/attraction.schema';
import { City } from './schemas/city.schema';
import { Country } from './schemas/country.schema';
import { Currency } from './schemas/currency.schema';
import { CURRENCY_DETAILS, LEGACY_CITY_CODES, PLATFORM_CURRENCY } from './reference-data.constants';
import { loadReferenceDataset, ReferenceDataset } from './reference-data.loader';
import { normalizeCityCode } from './city-code';

export type SeedSummary = {
  countries: number;
  cities: number;
  airports: number;
  attractions: number;
  currencies: number;
  removed: number;
  migratedRecords: number;
};

@Injectable()
export class ReferenceDataService {
  constructor(
    @InjectModel(Country.name) private readonly countries: Model<Country>,
    @InjectModel(City.name) private readonly cities: Model<City>,
    @InjectModel(Currency.name) private readonly currencies: Model<Currency>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectModel(Attraction.name) private readonly attractions: Model<Attraction>,
    @InjectConnection() private readonly connection: Connection,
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

  /** City IDs whose name contains the given text (case-insensitive), for keyword searches. */
  async cityCodesMatchingName(text: string): Promise<string[]> {
    const pattern = new RegExp(text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const rows = await this.cities.find({ name: pattern }).select('code').lean().exec();
    return rows.map((row) => row.code);
  }

  listCurrencies() {
    return this.currencies.find().sort({ code: 1 }).lean().exec();
  }

  listAirports(filters: { countryCode?: string; cityCode?: string }) {
    const query: Record<string, string> = {};
    if (filters.countryCode) query.countryCode = filters.countryCode;
    if (filters.cityCode) query.cityCode = normalizeCityCode(filters.cityCode);
    return this.airports.find(query).sort({ iataCode: 1 }).lean().exec();
  }

  async listAttractions(filters: { countryCode?: string; cityCode?: string }) {
    const cityCode = filters.cityCode ? normalizeCityCode(filters.cityCode) : undefined;
    let cityFilter: unknown = cityCode;
    if (filters.countryCode) {
      // Attractions only store a city, so a country filter means "any city in that country".
      const countryCities = (await this.cities.find({ countryCode: filters.countryCode }).select('code').lean().exec()).map((c) => c.code);
      cityFilter = { $in: cityCode ? countryCities.filter((code) => code === cityCode) : countryCities };
    }
    return this.attractions.find(cityFilter === undefined ? {} : { cityCode: cityFilter }).sort({ attractionId: 1 }).lean().exec();
  }

  findAirportByCode(iataCode: string) {
    return this.airports.findOne({ iataCode: iataCode.toUpperCase() }).lean().exec();
  }

  findCityByCode(code: string) {
    return this.cities.findOne({ code: normalizeCityCode(code) }).lean().exec();
  }

  /**
   * Makes the database match the official reference CSVs exactly (GEN-12, FLT-02):
   * upserts every official record, removes records that are not in the files,
   * derives the supported currencies from the countries, and rewrites stored
   * hotels/itineraries that still use pre-dataset city codes. Safe to run repeatedly.
   */
  async seed(dataset: ReferenceDataset = loadReferenceDataset()): Promise<SeedSummary> {
    const currencyCodes = [...new Set([...dataset.countries.map((c) => c.currency), PLATFORM_CURRENCY])].sort();
    const currencies = currencyCodes.map((code) => ({
      code,
      name: CURRENCY_DETAILS[code]?.name ?? code,
      symbol: CURRENCY_DETAILS[code]?.symbol ?? code,
    }));

    const sync = async <T extends Record<string, unknown>>(model: Model<any>, key: keyof T & string, records: T[]) => {
      if (records.length) {
        await model.bulkWrite(records.map((record) => ({
          updateOne: { filter: { [key]: record[key] }, update: { $set: record }, upsert: true },
        })));
      }
      const removed = await model.deleteMany({ [key]: { $nin: records.map((record) => record[key]) } }).exec();
      return removed.deletedCount ?? 0;
    };

    // Countries before cities before airports/attractions, so nothing references a missing parent.
    let removed = 0;
    removed += await sync(this.countries, 'code', dataset.countries);
    removed += await sync(this.cities, 'code', dataset.cities);
    removed += await sync(this.airports, 'iataCode', dataset.airports);
    removed += await sync(this.attractions, 'attractionId', dataset.attractions);
    removed += await sync(this.currencies, 'code', currencies);

    const migratedRecords = await this.migrateLegacyCityCodes();
    return {
      countries: dataset.countries.length,
      cities: dataset.cities.length,
      airports: dataset.airports.length,
      attractions: dataset.attractions.length,
      currencies: currencies.length,
      removed,
      migratedRecords,
    };
  }

  /** Rewrites pre-dataset city codes (e.g. CAI) to official city IDs (e.g. cairo) in stored data. */
  private async migrateLegacyCityCodes(): Promise<number> {
    const db = this.connection.db;
    if (!db) return 0;
    let modified = 0;
    for (const [legacy, official] of Object.entries(LEGACY_CITY_CODES)) {
      modified += (await db.collection('hotels').updateMany({ cityCode: legacy }, { $set: { cityCode: official } })).modifiedCount;
      modified += (await db.collection('itineraries').updateMany(
        { 'days.cityCode': legacy },
        { $set: { 'days.$[day].cityCode': official } },
        { arrayFilters: [{ 'day.cityCode': legacy }] },
      )).modifiedCount;
      for (const field of ['fromCityCode', 'toCityCode']) {
        modified += (await db.collection('itineraries').updateMany(
          { [`days.transports.${field}`]: legacy },
          { $set: { [`days.$[].transports.$[transport].${field}`]: official } },
          { arrayFilters: [{ [`transport.${field}`]: legacy }] },
        )).modifiedCount;
      }
    }
    return modified;
  }
}
