import { money } from "./format";

export type Activity = {
  _id: string;
  name: string;
  description: string;
  /** "HH:mm", 24-hour local time, or null. */
  time: string | null;
  cost: number | null;
  currency: string | null;
  images: string[];
};

export const BUDGET_CATEGORIES = ["food", "accommodation", "transport", "activities"] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<BudgetCategory, string> = {
  food: "Food",
  accommodation: "Accommodation",
  transport: "Transport",
  activities: "Activities",
};

export type BudgetEntry = { _id: string; category: BudgetCategory; description: string; amount: number; currency: string; /** ITN-27: from a linked booking. */ bookingId?: string | null };
export type Transport = { _id: string; mode: string; fromCityCode: string; toCityCode: string; amount: number; currency: string; /** ITN-27: from a linked booking. */ bookingId?: string | null };

export type Day = {
  _id: string;
  dayNumber: number;
  cityCode: string;
  notes: string;
  /** YYYY-MM-DD, derived from the start date (ITN-05). */
  date: string;
  activities: Activity[];
  budgets: BudgetEntry[];
  transports: Transport[];
  budgetSubtotalByCurrency: Record<string, number>;
};

/** Consecutive days in the same city (ITN-09). */
export type CityGroup = {
  cityCode: string;
  dayCount: number;
  startDate: string;
  endDate: string;
  budgetSubtotalByCurrency: Record<string, number>;
  days: Day[];
};

export type Author = { _id: string; name: string; createdAt: string };

export type Itinerary = {
  _id: string;
  ownerId: string | Author;
  title: string;
  countryCodes: string[];
  /** ISO timestamp at midnight UTC. */
  startDate: string;
  visibility: "private" | "public";
  hidden: boolean;
  clonedFrom: string | null;
  creditedAuthorName: string | null;
  days: Day[];
  cityGroups: CityGroup[];
  createdAt: string;
  updatedAt: string;
};

export type PublicItinerary = Itinerary & { author: Author };

export type BudgetSummary = {
  itineraryId: string;
  currency: string;
  /** YYYY-MM-DD of the exchange rates used (ITN-18). */
  rateDate: string;
  total: number;
  byCategory: Record<BudgetCategory, number>;
  byDay: Record<string, number>;
};

/** "2027-06-01T00:00:00.000Z" -> "2027-06-01". */
export const isoDay = (value: string) => value.slice(0, 10);

/** The date of the last day, or the start date when there are no days yet. */
export function endDate(it: Pick<Itinerary, "startDate" | "days">): string {
  return it.days.length ? it.days[it.days.length - 1].date : isoDay(it.startDate);
}

/** The day after a date, e.g. a hotel check-out after a city group's last night (ITN-25). */
export function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** "Tue" for a YYYY-MM-DD date. */
export function weekday(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}

/** {"EUR": 20, "USD": 10} -> "20.00 EUR · 10.00 USD"; amounts in different currencies are never added together. */
export function formatSubtotals(byCurrency: Record<string, number>): string {
  const entries = Object.entries(byCurrency).filter(([, v]) => v > 0);
  return entries.length ? entries.map(([c, v]) => money(v, c)).join(" · ") : "Nothing budgeted";
}

/** Adds per-currency totals together, e.g. for a whole itinerary. */
export function sumByCurrency(list: Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of list) for (const [c, v] of Object.entries(item)) out[c] = Math.round(((out[c] ?? 0) + v) * 100) / 100;
  return out;
}

/** Activities in time order; untimed activities keep their order at the end. */
export function byTime(activities: Activity[]): Activity[] {
  return [...activities].sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
}

export const MAX_DAYS = 60;
