/** Response shapes of GET /dashboards/admin and GET /dashboards/provider (backend DashboardsService). */

export const PERIODS = [7, 30, 90] as const;
export type PeriodDays = (typeof PERIODS)[number];

/** The `?days=` query value, or 30 when it is missing or not one of the offered periods. */
export function periodFrom(value: string | string[] | undefined): PeriodDays {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return (PERIODS as readonly number[]).includes(n) ? (n as PeriodDays) : 30;
}

export type Period = { days: number; from: string; to: string };

export type Totals = {
  gross: number;
  refunds: number;
  net: number;
  paidBookings: number;
  units: number;
  cancellations: number;
  holds: number;
  conversionRate: number | null;
};

export type DailySeries = { series: string[]; points: Array<{ day: string; values: number[] }> };

export type AdminDashboard = {
  currency: string;
  period: Period;
  current: Totals;
  previous: Totals;
  daily: DailySeries;
  topProviders: Array<{ type: "hotel" | "flight"; providerId: string; name: string; net: number; bookings: number }>;
  outcomes: Array<{ status: string; count: number }>;
  accounts: { travellers: number; newTravellers: number; suspended: number; moderators: number };
  providers: { hotels: { active: number; deactivated: number }; airlines: { active: number; deactivated: number } };
  reports: { open: number; byType: Record<string, number>; oldestOpenAt: string | null };
  nextSevenDays: { departures: number; checkIns: number };
};

export type AirlineDashboard = {
  kind: "airline";
  currency: string;
  period: Period;
  current: Totals;
  previous: Totals;
  daily: DailySeries;
  routes: Array<{ name: string; revenue: number; seats: number }>;
  cabins: Array<{ name: string; revenue: number; seats: number }>;
  upcoming: { flights: number; capacity: number; booked: number; held: number; loadFactor: number | null };
  fullestFlights: Array<{ id: string; flightNumber: string; route: string; departureAt: string; departureLocalDate: string; load: number; sold: number; held: number; capacity: number }>;
};

export type HotelDashboard = {
  kind: "hotel";
  currency: string;
  period: Period;
  current: Totals & { adr: number | null; averageStay: number | null };
  previous: Totals & { adr: number | null };
  daily: DailySeries;
  occupancy: { nights: Array<{ day: string; sold: number; sellable: number; occupancy: number }>; average: number | null };
  rooms: Array<{ name: string; revenue: number; nights: number }>;
  ratings: { distribution: Array<{ stars: number; count: number }>; latest: Array<{ rating: number; text: string; author: string; createdAt: string }> };
  arriving: Array<{ id: string; reference: string; guest: string; checkIn: string; checkOut: string; rooms: string; amount: number }>;
};

/** Whole number with thousands separators: 64900 -> "64,900". */
export function amount(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** Short form for axis ticks: 12500 -> "12.5k". */
export function compact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${+(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

/** 0.913 -> "91%". */
export function percent(ratio: number | null | undefined): string {
  return ratio == null ? "—" : `${Math.round(ratio * 100)}%`;
}
