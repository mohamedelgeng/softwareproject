/** Shapes and helpers for the airline and hotel moderator dashboards (step 6). */

export const CABINS = ["Economy", "Premium Economy", "Business", "First"] as const;
export type CabinName = (typeof CABINS)[number];
export type FlightStatus = "Scheduled" | "Departed" | "Cancelled";

export type Airline = {
  id: string;
  name: string;
  code: string;
  logoUrl: string | null;
  status: string;
  extraBagPrice: number;
  maxExtraBags: number;
  cancellationTiers: { daysBeforeDeparture: number; refundPercentage: number }[];
};

export type ModCabin = {
  category: CabinName;
  seatCount: number;
  price: number;
  freeBaggageBags: number;
  maxBagWeightKg: number;
  bookedSeats: number;
  heldSeats: number;
  seatsRemaining: number;
};

/** GET /flights/mine and /flights/mine/:id (FLT-03, FLT-05). */
export type ModFlight = {
  id: string;
  flightNumber: string;
  status: FlightStatus;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  departureLocalDateTime: string | null;
  arrivalLocalDateTime: string | null;
  durationMinutes: number;
  cabins: ModCabin[];
  editable: boolean;
};

/** GET /flights/:id/bookings (FLT-29). */
export type FlightBooking = {
  id: string;
  reference: string;
  status: "Confirmed" | "Completed" | "Cancelled";
  cabinCategory: CabinName;
  seats: number;
  passengers: { fullName: string; passengerType: string }[];
  bookedBy: { name: string; email: string | null } | null;
  roundTrip: boolean;
  confirmedAt: string | null;
  refundStatus: string | null;
  refundAmount: number | null;
};

export type HotelTier = { daysBeforeCheckIn: number; refundPercentage: number };
export type ModHotel = {
  id: string;
  name: string;
  description: string;
  cityCode: string;
  countryCode: string;
  address: string;
  starClass: number;
  amenities: string[];
  imageUrls: string[];
  status: string;
  averageRating: number;
  reviewCount: number;
  checkInTime: string;
  checkOutTime: string;
  cancellationTiers: HotelTier[];
};

export type Availability = { startDate: string; endDate: string; nightlyPrice: number; availableRooms: number };
export type ModRoom = {
  id: string;
  hotelId: string;
  name: string;
  type: string;
  beds: number;
  capacity: number;
  roomCount: number;
  everReserved: boolean;
  amenities: string[];
  availability: Availability[];
  status: "active" | "inactive";
};

export type BookingStatus = "Pending Payment" | "Confirmed" | "Completed" | "Cancelled" | "Expired";

/** GET /bookings/provider/all for a hotel (HTL-22). */
export type Reservation = {
  id: string;
  reference: string | null;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  amount: number;
  currency: string;
  createdAt: string;
  items: { roomId: string; rooms: number; adults: number; children: number }[];
  guest: { _id: string; name: string; email: string } | null;
  refundAmount: number | null;
};

export type DayStatus = "Available" | "Booked" | "Blocked" | "Unavailable";
export type RoomStatusRow = { room: ModRoom; days: { date: string; status: DayStatus; reservationReference: string | null }[] };

/** Nights between two YYYY-MM-DD dates. */
export function nightsBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "2027-01-20" plus n days. */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The refund a tier list gives for a cancellation `days` before departure/check-in: the tier
 * with the highest threshold not exceeding the days left, otherwise 0% (FLT-09, HTL-10).
 */
export function refundFor(tiers: { days: number; refundPercentage: number }[], days: number): number {
  const tier = [...tiers].sort((a, b) => b.days - a.days).find((t) => t.days <= days);
  return tier?.refundPercentage ?? 0;
}

export const STATUS_TONE: Record<string, string> = {
  Scheduled: "bg-accent-soft text-accent-ink",
  Confirmed: "bg-success-soft text-success",
  Completed: "bg-surface-2 text-muted ring-1 ring-line",
  Departed: "bg-surface-2 text-muted ring-1 ring-line",
  Cancelled: "bg-danger-soft text-danger",
  Expired: "bg-surface-2 text-muted ring-1 ring-line",
  "Pending Payment": "bg-warning-soft text-warning",
  active: "bg-success-soft text-success",
  inactive: "bg-surface-2 text-muted ring-1 ring-line",
  suspended: "bg-warning-soft text-warning",
  deactivated: "bg-danger-soft text-danger",
  hidden: "bg-warning-soft text-warning",
};
