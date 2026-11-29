/**
 * Countries, cities, airports and attractions come from the official reference CSVs in
 * `backend/reference-data/` (see reference-data.loader.ts). This file only holds what
 * those files do not provide.
 */

/** Platform currency for all prices, payments and refunds (PAY-04). Always supported. */
export const PLATFORM_CURRENCY = 'USD';

/** Display names and symbols for currencies used by the reference countries. */
export const CURRENCY_DETAILS: Record<string, { name: string; symbol: string }> = {
  AED: { name: 'UAE dirham', symbol: 'د.إ' },
  EGP: { name: 'Egyptian pound', symbol: 'E£' },
  EUR: { name: 'Euro', symbol: '€' },
  GBP: { name: 'Pound sterling', symbol: '£' },
  JPY: { name: 'Japanese yen', symbol: '¥' },
  SAR: { name: 'Saudi riyal', symbol: '﷼' },
  USD: { name: 'United States dollar', symbol: '$' },
};

/**
 * City codes used before the official dataset was adopted, mapped to the official
 * city IDs. The seed rewrites any stored data that still uses an old code.
 */
export const LEGACY_CITY_CODES: Record<string, string> = {
  CAI: 'cairo',
  DXB: 'dubai',
  LON: 'london',
  NYC: 'new_york',
  PAR: 'paris',
  TYO: 'tokyo',
  RUH: 'riyadh',
};
