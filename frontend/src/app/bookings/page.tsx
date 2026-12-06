import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/bookings/status-badge";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import type { Booking, BookingList } from "@/lib/bookings";
import { inZone, money, shortDate } from "@/lib/format";
import { getAirports } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "My trips" };

/** FLT-25, HTL-20: bookings grouped as Upcoming, Past and Cancelled. Dynamic SSR (per user). */
export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  await requireUser({ roles: ["user"] });
  const page = Math.max(1, Number.parseInt(String((await searchParams).page ?? "1"), 10) || 1);
  const [result, airports] = await Promise.all([backendFetch<BookingList>(`/bookings/me?page=${page}&limit=10`), getAirports()]);
  const zone = new Map(airports.map((a) => [a.iataCode, a.timeZone]));

  if (!result.ok) {
    return (
      <div>
        <PageHeader title="My bookings" />
        <Alert tone="error">Your bookings could not be loaded. Please try again.</Alert>
      </div>
    );
  }

  const { groups } = result.data;
  const row = (b: Booking) => {
    const first = b.flightSegments[0];
    const hotel = typeof b.hotelId === "object" ? b.hotelId : null;
    return (
      <li key={b.id}>
        <Link href={`/bookings/${b.id}`} className="block rounded-xl border border-line bg-surface p-4 hover:border-brand">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {b.type === "flight" && first
                ? `${first.departureAirportCode} → ${b.flightSegments.length === 2 ? `${first.arrivalAirportCode} → ${b.flightSegments[1].arrivalAirportCode}` : first.arrivalAirportCode}`
                : (hotel?.name ?? "Hotel reservation")}
            </p>
            <StatusBadge status={b.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {b.type === "flight" && first
              ? `${first.flightNumber}${b.flightSegments.length === 2 ? ` + ${b.flightSegments[1].flightNumber}` : ""} · ${inZone(first.departureAt, zone.get(first.departureAirportCode) ?? "UTC")} · ${b.flightPassengers.length} passenger${b.flightPassengers.length === 1 ? "" : "s"} · ${first.cabinCategory}`
              : b.checkIn && b.checkOut
                ? `${shortDate(b.checkIn)} – ${shortDate(b.checkOut)}`
                : ""}
          </p>
          <p className="mt-1 text-sm">
            {b.reference ? <span className="font-mono">{b.reference}</span> : <span className="text-muted">No reference yet</span>} · {money(b.amount, b.currency)}
          </p>
        </Link>
      </li>
    );
  };
  const section = (title: string, list: Booking[], empty: string) => (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {list.length ? <ul className="space-y-3">{list.map(row)}</ul> : <p className="text-sm text-muted">{empty}</p>}
    </section>
  );

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Your travel" title="My trips" actions={<ButtonLink href="/flights">Book a flight</ButtonLink>} />
      {result.data.totalItems === 0 ? (
        <EmptyState title="You have no bookings yet" description="Search for a flight to plan your next trip." action={<ButtonLink href="/flights">Search flights</ButtonLink>} />
      ) : (
        <>
          {section("Upcoming", groups.upcoming, "No upcoming bookings on this page.")}
          {section("Past", groups.past, "No past bookings on this page.")}
          {section("Cancelled", groups.cancelled, "No cancelled or expired bookings on this page.")}
          <Pagination basePath="/bookings" params={{}} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
