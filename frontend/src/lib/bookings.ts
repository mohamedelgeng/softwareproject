import type { CancellationTier, PassengerType } from "./flights";

export type BookingStatus = "Pending Payment" | "Confirmed" | "Completed" | "Cancelled" | "Expired";

export type FlightSegment = {
  flightId: string;
  cabinCategory: string;
  seats: number;
  amount: number;
  baggageAmount: number;
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  passengers: { passengerType: PassengerType; seat: boolean }[];
  cancellationTiers: CancellationTier[];
};

export type FlightPassenger = {
  fullName: string;
  dateOfBirth: string;
  identityNumber: string;
  passengerType: PassengerType;
  extraBags: number;
  extraBagWeightsKg: number[];
  extraBaggagePrice: number;
};

/** A booking as returned by GET /bookings/me and GET /bookings/:id. */
export type Booking = {
  id: string;
  type: "flight" | "hotel";
  status: BookingStatus;
  reference: string | null;
  amount: number;
  currency: string;
  expiresAt: string;
  createdAt: string;
  confirmedAt: string | null;
  policyAcceptedAt: string;
  flightSegments: FlightSegment[];
  flightPassengers: FlightPassenger[];
  hotelId: { _id: string; name: string; cityCode: string; countryCode: string; checkInTime: string; checkOutTime: string } | string | null;
  checkIn: string | null;
  checkOut: string | null;
  items: { roomId: string; rooms: number; adults: number; children: number; occupancies: { adults: number; children: number }[]; nightlyPrices: { day: string; price: number }[] }[];
  stripePaymentStatus: string | null;
  refundStatus: "Pending" | "Refunded" | "Failed" | null;
  refundAmount: number | null;
  /** FLT-27: completed flight changes, oldest first. */
  changes?: FlightChange[];
  /** FLT-27: a change waiting for its fare-difference payment. */
  pendingChange?: { id: string; difference: number; expiresAt: string; segment: { flightNumber: string } } | null;
};

export type FlightChange = {
  at: string;
  segmentIndex: number;
  fromFlightNumber: string;
  fromDepartureAt: string;
  toFlightNumber: string;
  toDepartureAt: string;
  difference: number;
  refundStatus: "Pending" | "Refunded" | "Failed" | null;
};

/** FLT-28: GET /bookings/:id/seats. */
export type BookingSeats = {
  bookingId: string;
  status: BookingStatus;
  segments: Array<{
    segmentIndex: number;
    flightNumber: string;
    departureAirportCode: string;
    arrivalAirportCode: string;
    departureAt: string;
    cabinCategory: string;
    editable: boolean;
    cabin: { letters: string[]; aisleAfter: number; rows: Array<{ row: number; seats: Array<{ label: string; taken: boolean }> }> } | null;
    passengers: Array<{ index: number; fullName: string; passengerType: PassengerType; needsSeat: boolean; seat: string | null }>;
  }>;
};

/** FLT-27: GET /bookings/:id/change-options. */
export type ChangeOption = {
  flightId: string;
  flightNumber: string;
  airlineName: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  departureAt: string;
  arrivalAt: string;
  departureLocalDate: string;
  seatsLeft: number;
  amount: number;
  difference: number;
};
export type ChangeOptions = {
  bookingId: string;
  segmentIndex: number;
  cabinCategory: string;
  currency: string;
  current: { flightId: string; flightNumber: string; departureAt: string; arrivalAt: string; amount: number };
  pendingChange: { flightNumber: string; difference: number; expiresAt: string } | null;
  options: ChangeOption[];
};
export type ChangeResult =
  | { status: "changed"; booking: Booking }
  | { status: "payment_required"; changeId: string; clientSecret: string; amount: number; currency: string; expiresAt: string };

export type BookingList = {
  items: Booking[];
  groups: { upcoming: Booking[]; past: Booking[]; cancelled: Booking[] };
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
};

export type CancellationQuote = { bookingId: string; reference: string; amount: number; currency: string; refundPercentage: number; refundAmount: number };

export const STATUS_TONE: Record<BookingStatus, string> = {
  "Pending Payment": "bg-warning-soft text-warning",
  Confirmed: "bg-success-soft text-success",
  Completed: "bg-brand-soft text-brand-strong",
  Cancelled: "bg-danger-soft text-danger",
  Expired: "bg-page text-muted",
};
