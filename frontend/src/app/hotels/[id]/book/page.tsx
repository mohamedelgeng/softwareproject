import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { decodeSelection, nightsBetween, type HotelRoomsPage } from "@/lib/hotels";
import { today } from "@/lib/format";
import { requireUser } from "@/lib/server/session";
import { HotelBookingForm, type SelectedRoom } from "./hotel-booking-form";

export const metadata: Metadata = { title: "Guest details" };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/**
 * HTL-16, HTL-18, PAY-02. Registered users only (guests sign in and come back here, ACC-10).
 * Dynamic SSR: availability and prices are read for this request.
 */
export default async function BookHotelPage({ params, searchParams }: PageProps<"/hotels/[id]/book">) {
  const user = await requireUser();
  const { id } = await params;
  const q = await searchParams;
  const back = (
    <ButtonLink href={`/hotels/${id}`} variant="secondary">
      Back to the hotel
    </ButtonLink>
  );

  if (user.role !== "user") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Alert tone="warning" title="Bookings need a traveller account">
          Administrator and moderator accounts cannot book stays. Sign in with a registered traveller account.
        </Alert>
        {back}
      </div>
    );
  }

  const checkIn = str(q.checkIn);
  const checkOut = str(q.checkOut);
  const guests = Math.max(1, Math.min(20, Number.parseInt(str(q.guests), 10) || 1));
  const selection = decodeSelection(str(q.rooms));
  const datesOk = /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(checkOut) && checkIn >= today() && checkOut > checkIn;

  let data: HotelRoomsPage | null = null;
  if (datesOk && /^[a-f0-9]{24}$/i.test(id)) {
    const response = await fetch(`${BACKEND_URL}/api/hotels/${id}/rooms?${new URLSearchParams({ checkIn, checkOut, page: "1", limit: "10" })}`, { cache: "no-store" });
    if (response.ok) data = await response.json();
  }
  const selected: SelectedRoom[] = data
    ? Object.entries(selection).flatMap(([roomId, count]) => {
        const room = data.rooms.find((r) => r.id === roomId);
        return room && (room.availableRooms ?? 0) >= count ? [{ room, count }] : [];
      })
    : [];

  if (!data || !selected.length || selected.length !== Object.keys(selection).length) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Alert tone="error" title="These rooms can no longer be booked">
          The dates may be invalid, or the rooms were booked by someone else. Choose rooms again for current availability.
        </Alert>
        {back}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow={data.hotel.name} title="Complete your stay" description="Tell us who is staying in each room, then review and confirm." />
      <HotelBookingForm hotel={data.hotel} selected={selected} checkIn={checkIn} checkOut={checkOut} nights={nightsBetween(checkIn, checkOut)} guests={guests} />
    </div>
  );
}
