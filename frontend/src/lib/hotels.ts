export type HotelTier = { daysBeforeCheckIn: number; refundPercentage: number };

export type Hotel = {
  id: string;
  name: string;
  description: string;
  cityCode: string;
  countryCode: string;
  address: string;
  starClass: number;
  amenities: string[];
  imageUrls: string[];
  averageRating: number;
  reviewCount: number;
  checkInTime: string;
  checkOutTime: string;
  cancellationTiers: HotelTier[];
};

/** A room type: `roomCount` identical units; dated fields appear when dates are given (HTL-15). */
export type Room = {
  id: string;
  name: string;
  type: string;
  beds: number;
  capacity: number;
  roomCount: number;
  amenities: string[];
  availableRooms?: number;
  nightlyPrice?: number;
  totalStayPrice?: number;
};

/** One result of GET /hotels/search (HTL-11, HTL-12). */
export type HotelResult = Hotel & { cheapestQualifyingPrice: number; matchingRooms: Room[] };

export type HotelRoomsPage = { hotel: Hotel; rooms: Room[]; page: number; limit: number; totalItems: number; totalPages: number };

export type Review = { _id: string; rating: number; text: string; author: string; createdAt: string; bookingId?: string; reply?: { text: string; repliedAt: string } | null };

export const hotelTiers = (tiers: HotelTier[]) => tiers.map((t) => ({ days: t.daysBeforeCheckIn, refundPercentage: t.refundPercentage }));

/** Nights between two YYYY-MM-DD dates. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000);
}

/** "★★★★☆" style label with an accessible text alternative. */
export const stars = (n: number) => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));

/** Selected rooms in a URL: "roomId:2,roomId:1". */
export const encodeSelection = (sel: Record<string, number>) =>
  Object.entries(sel)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${id}:${n}`)
    .join(",");

export function decodeSelection(value: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of value.split(",")) {
    const [id, n] = part.split(":");
    if (/^[a-f0-9]{24}$/i.test(id ?? "") && Number(n) > 0) out[id] = Math.min(10, Math.floor(Number(n)));
  }
  return out;
}
