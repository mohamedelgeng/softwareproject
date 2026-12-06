export type Airport = { iataCode: string; name: string; cityCode: string; countryCode: string; timeZone: string };

export const CABINS = ["Economy", "Premium Economy", "Business", "First"] as const;
export type CabinCategory = (typeof CABINS)[number];

export type CancellationTier = { daysBeforeDeparture: number; refundPercentage: number };

export type CabinOffer = {
  category: CabinCategory;
  price: number;
  seatsRemaining: number;
  freeBaggageBags: number;
  maxBagWeightKg: number;
};

/** One flight in search results (GET /flights/search). */
export type FlightResult = {
  id: string;
  airline: { id: string; name: string; code: string };
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  departureLocalDateTime: string;
  arrivalLocalDateTime: string;
  departureTimeZone: string;
  arrivalTimeZone: string;
  durationMinutes: number;
  cabins: CabinOffer[];
};

/** GET /flights/:id (FLT-17). */
export type FlightDetail = {
  id: string;
  airline: {
    id: string;
    name: string;
    code: string;
    logoUrl: string | null;
    cancellationTiers: CancellationTier[];
    extraBagPrice: number;
    maxExtraBags: number;
  };
  flightNumber: string;
  status: "Scheduled" | "Cancelled" | "Departed";
  departureAirport: Airport;
  arrivalAirport: Airport;
  departureAt: string;
  arrivalAt: string;
  departureLocalDateTime: string;
  arrivalLocalDateTime: string;
  durationMinutes: number;
  cabins: CabinOffer[];
};

type PagedList = { page: number; limit: number; totalItems: number; totalPages: number };
export type OneWaySearch = PagedList & { items: FlightResult[] };
export type RoundTripSearch = {
  roundTrip: true;
  outbound: FlightResult[];
  return: FlightResult[];
  outboundPage: PagedList;
  returnPage: PagedList;
  noFlightsFound: boolean;
};

export type PassengerType = "adult" | "child" | "infant";

/**
 * FLT-12: adult 12+, child 2-11, infant under 2, by age on the departure date. The backend
 * decides the same way; this copy only drives the form and the price preview.
 */
export function passengerType(dateOfBirth: string, departureAt: string): PassengerType | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const birth = new Date(`${dateOfBirth}T00:00:00Z`);
  const at = new Date(departureAt);
  if (Number.isNaN(birth.getTime()) || birth >= at) return null;
  let age = at.getUTCFullYear() - birth.getUTCFullYear();
  if (at.getUTCMonth() < birth.getUTCMonth() || (at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() < birth.getUTCDate())) age--;
  return age >= 12 ? "adult" : age >= 2 ? "child" : "infant";
}

/** Infants pay 10% of the fare and take no seat (FLT-12). */
export const fareFor = (type: PassengerType, cabinPrice: number) => (type === "infant" ? cabinPrice * 0.1 : cabinPrice);

/**
 * Human-readable cancellation policy (FLT-09 / HTL-10 rule): the tier with the highest
 * threshold not exceeding the days remaining applies; below the lowest threshold, no refund.
 */
export function describeTiers(tiers: { days: number; refundPercentage: number }[], event = "departure"): string[] {
  if (!tiers.length) return ["Cancellations are not refunded."];
  const sorted = [...tiers].sort((a, b) => b.days - a.days);
  const lines = sorted.map((t) =>
    t.days === 0 ? `Until ${event}: ${t.refundPercentage}% refund` : `${t.days} or more days before ${event}: ${t.refundPercentage}% refund`,
  );
  const lowest = sorted[sorted.length - 1].days;
  if (lowest > 0) lines.push(`Less than ${lowest} day${lowest === 1 ? "" : "s"} before ${event}: no refund`);
  return lines;
}

export const flightTiers = (tiers: CancellationTier[]) => tiers.map((t) => ({ days: t.daysBeforeDeparture, refundPercentage: t.refundPercentage }));
