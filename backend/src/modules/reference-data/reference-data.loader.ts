import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CITY_CODE_PATTERN } from './city-code';

export type CountryRecord = { code: string; name: string; currency: string };
export type CityRecord = { code: string; name: string; countryCode: string };
export type AirportRecord = { iataCode: string; name: string; cityCode: string; countryCode: string; timeZone: string };
export type AttractionRecord = { attractionId: string; name: string; cityCode: string };
export type ReferenceDataset = {
  countries: CountryRecord[];
  cities: CityRecord[];
  airports: AirportRecord[];
  attractions: AttractionRecord[];
};

/**
 * Directory holding the official reference CSVs. Defaults to `backend/reference-data`
 * (the same relative path works from both `src/` and the compiled `dist/`).
 */
export function referenceDataDirectory(): string {
  return process.env.REFERENCE_DATA_DIR
    ? resolve(process.env.REFERENCE_DATA_DIR)
    : resolve(__dirname, '..', '..', '..', 'reference-data');
}

/** Reads and validates the official countries, cities, airports and attractions CSVs. */
export function loadReferenceDataset(directory = referenceDataDirectory()): ReferenceDataset {
  const countries = readTable(directory, 'countries.csv', ['code', 'name', 'currency']).map((row) => ({
    code: row.code.toUpperCase(),
    name: row.name,
    currency: row.currency.toUpperCase(),
  }));
  const cities = readTable(directory, 'cities.csv', ['city_id', 'name', 'country_code']).map((row) => ({
    code: row.city_id.toLowerCase(),
    name: row.name,
    countryCode: row.country_code.toUpperCase(),
  }));
  const airports = readTable(directory, 'airports.csv', ['iata_code', 'name', 'city_id', 'country_code', 'time_zone']).map((row) => ({
    iataCode: row.iata_code.toUpperCase(),
    name: row.name,
    cityCode: row.city_id.toLowerCase(),
    countryCode: row.country_code.toUpperCase(),
    timeZone: row.time_zone,
  }));
  const attractions = readTable(directory, 'attractions.csv', ['attraction_id', 'name', 'city_id']).map((row) => ({
    attractionId: row.attraction_id,
    name: row.name,
    cityCode: row.city_id.toLowerCase(),
  }));

  const problems: string[] = [];
  const check = (ok: boolean, message: string) => { if (!ok) problems.push(message); };
  unique(countries.map((c) => c.code), 'countries.csv code', problems);
  unique(cities.map((c) => c.code), 'cities.csv city_id', problems);
  unique(airports.map((a) => a.iataCode), 'airports.csv iata_code', problems);
  unique(attractions.map((a) => a.attractionId), 'attractions.csv attraction_id', problems);

  const countryCodes = new Set(countries.map((c) => c.code));
  const cityByCode = new Map(cities.map((c) => [c.code, c]));
  for (const c of countries) {
    check(/^[A-Z]{2}$/.test(c.code), `countries.csv: "${c.code}" is not a 2-letter country code.`);
    check(/^[A-Z]{3}$/.test(c.currency), `countries.csv: ${c.code} has invalid currency "${c.currency}".`);
  }
  for (const c of cities) {
    check(CITY_CODE_PATTERN.test(c.code), `cities.csv: "${c.code}" is not a valid city_id.`);
    check(countryCodes.has(c.countryCode), `cities.csv: ${c.code} references unknown country ${c.countryCode}.`);
  }
  for (const a of airports) {
    check(/^[A-Z]{3}$/.test(a.iataCode), `airports.csv: "${a.iataCode}" is not a 3-letter IATA code.`);
    const city = cityByCode.get(a.cityCode);
    check(Boolean(city), `airports.csv: ${a.iataCode} references unknown city ${a.cityCode}.`);
    check(!city || city.countryCode === a.countryCode, `airports.csv: ${a.iataCode} country ${a.countryCode} does not match its city's country.`);
    check(isTimeZone(a.timeZone), `airports.csv: ${a.iataCode} has invalid IANA time zone "${a.timeZone}".`);
  }
  for (const a of attractions) {
    check(cityByCode.has(a.cityCode), `attractions.csv: ${a.attractionId} references unknown city ${a.cityCode}.`);
  }
  if (problems.length) {
    throw new Error(`Reference data in ${directory} is invalid:\n- ${problems.join('\n- ')}`);
  }
  return { countries, cities, airports, attractions };
}

function readTable(directory: string, file: string, columns: string[]): Record<string, string>[] {
  const path = join(directory, file);
  if (!existsSync(path)) throw new Error(`Reference data file not found: ${path}`);
  const rows = parseCsv(readFileSync(path, 'utf8').replace(/^﻿/, ''))
    .filter((row) => row.some((cell) => cell.trim() !== ''));
  if (!rows.length) throw new Error(`${file} is empty.`);
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const missing = columns.filter((column) => !header.includes(column));
  if (missing.length) throw new Error(`${file} is missing column(s): ${missing.join(', ')}.`);
  return rows.slice(1).map((row, index) => {
    const record: Record<string, string> = {};
    for (const column of columns) {
      const value = (row[header.indexOf(column)] ?? '').trim();
      if (!value) throw new Error(`${file} row ${index + 2}: "${column}" is empty.`);
      record[column] = value;
    }
    return record;
  });
}

/** Minimal RFC 4180 parser: handles quoted fields, escaped quotes and CRLF/LF line endings. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function unique(values: string[], label: string, problems: string[]) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) problems.push(`Duplicate ${label}: ${value}.`);
    seen.add(value);
  }
}

function isTimeZone(value: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true; } catch { return false; }
}
