import "server-only";
import type { AirportOption } from "@/components/search/airport-combobox";
import type { Airport } from "../flights";
import type { Currency, Page } from "../types";
import { cityPhoto, countryPhoto } from "../destinations";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

export type City = { code: string; name: string; countryCode: string };
export type Country = { code: string; name: string; currency: string };

/** Every page of a read-only reference list. Public data, cached for an hour. */
async function getAll<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const response = await fetch(`${BACKEND_URL}/api/reference-data/${path}?page=${page}&limit=10`, { next: { revalidate: 3600 } });
    if (!response.ok) break;
    const data = (await response.json()) as Page<T>;
    items.push(...data.items);
    if (page >= data.totalPages) break;
  }
  return items;
}

/** The official airports (FLT-02). */
export const getAirports = () => getAll<Airport>("airports");
/** The official cities (GEN-12). */
export const getCities = () => getAll<City>("cities");
/** The official countries (GEN-12). */
export const getCountries = () => getAll<Country>("countries");
/** The supported currencies (ACC-09, ITN-14). */
export const getCurrencies = () => getAll<Currency>("currencies");

/** Airports labelled with their city and country names, for the airport picker. */
export async function getAirportOptions(): Promise<AirportOption[]> {
  const [airports, cities, countries] = await Promise.all([getAirports(), getCities(), getCountries()]);
  const city = new Map(cities.map((c) => [c.code, c.name]));
  const country = new Map(countries.map((c) => [c.code, c.name]));
  return airports
    .map((a) => ({ code: a.iataCode, name: a.name, cityCode: a.cityCode, city: city.get(a.cityCode) ?? a.cityCode, country: country.get(a.countryCode) ?? a.countryCode }))
    .sort((a, b) => a.city.localeCompare(b.city));
}

export type Attraction = { attractionId: string; name: string; cityCode: string };
/** The official attractions (reference dataset). */
export const getAttractions = () => getAll<Attraction>("attractions");

export type DestinationOption = { value: string; title: string; subtitle?: string; tag?: string; display: string; keywords?: string[]; image?: string };

/**
 * Hotel destinations (HTL-11 searches by city or country): every official city, then every
 * country. Values are "city:<cityId>" or "country:<code>".
 */
export async function getDestinationOptions(): Promise<DestinationOption[]> {
  const [cities, countries] = await Promise.all([getCities(), getCountries()]);
  const country = new Map(countries.map((c) => [c.code, c.name]));
  return [
    ...cities
      .map((c) => ({ value: `city:${c.code}`, title: c.name, subtitle: country.get(c.countryCode), tag: "City", display: c.name, keywords: [country.get(c.countryCode) ?? ""], image: cityPhoto(c.code)?.thumb }))
      .sort((a, b) => a.title.localeCompare(b.title)),
    ...countries
      .map((c) => ({ value: `country:${c.code}`, title: c.name, subtitle: "Every city", tag: "Country", display: c.name, keywords: [c.code], image: countryPhoto(c.code)?.thumb }))
      .sort((a, b) => a.title.localeCompare(b.title)),
  ];
}
