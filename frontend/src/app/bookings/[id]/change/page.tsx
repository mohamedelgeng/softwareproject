import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/card";
import type { Booking } from "@/lib/bookings";
import { getAirports } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";
import { ChangeFlight } from "./change-flight";

export const metadata: Metadata = { title: "Change flight" };

/** FLT-27: move a confirmed flight booking to another date or flight on the same route and cabin. */
export default async function ChangeFlightPage({ params, searchParams }: PageProps<"/bookings/[id]/change">) {
  await requireUser({ roles: ["user"] });
  const { id } = await params;
  const query = await searchParams;
  const [result, airports] = await Promise.all([backendFetch<Booking>(`/bookings/${encodeURIComponent(id)}`), getAirports()]);
  if (!result.ok) notFound();
  const booking = result.data;
  if (booking.type !== "flight" || booking.status !== "Confirmed") redirect(`/bookings/${booking.id}`);
  const now = new Date();
  const legs = booking.flightSegments
    .map((s, index) => ({ index, flightNumber: s.flightNumber, from: s.departureAirportCode, to: s.arrivalAirportCode, departureAt: s.departureAt, departed: new Date(s.departureAt) <= now }))
    .filter((leg) => !leg.departed);
  if (legs.length === 0) redirect(`/bookings/${booking.id}`);
  const zones = Object.fromEntries(airports.map((a) => [a.iataCode, a.timeZone]));
  const requested = Number(query.segment);
  const initial = legs.some((leg) => leg.index === requested) ? requested : legs[0].index;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow={booking.reference ?? undefined}
        title="Change your flight"
        description="Move to another date or flight on the same route and in the same cabin. A higher fare is paid by card; a lower fare is refunded to your card."
      />
      <ChangeFlight bookingId={booking.id} legs={legs} initialSegment={initial} zones={zones} changeCount={booking.changes?.length ?? 0} />
    </div>
  );
}
