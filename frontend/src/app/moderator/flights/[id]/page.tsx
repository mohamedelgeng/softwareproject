import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeatBar, StatusBadge } from "@/components/moderator/bits";
import { CancelFlight } from "@/components/moderator/cancel-flight";
import { FlightForm } from "@/components/moderator/flight-form";
import { Alert } from "@/components/ui/alert";
import { Card, Eyebrow } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { duration, localDateTime, money } from "@/lib/format";
import type { Airline, FlightBooking, ModFlight } from "@/lib/moderator";
import { getAirportOptions, getAirports, getCities } from "@/lib/server/reference";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";
import { requireProvider } from "../../guard";

export const metadata: Metadata = { title: "Flight" };

const BOOKING_TABS = ["", "Confirmed", "Completed", "Cancelled"] as const;

/**
 * FLT-05 edit times, prices and seats; FLT-06 cancel; FLT-29 bookings per flight with seats
 * remaining per cabin and the passenger list as CSV. SSR per request.
 */
export default async function ModeratorFlightPage({ params, searchParams }: PageProps<"/moderator/flights/[id]">) {
  await requireProvider("airline");
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const q = await searchParams;
  const status = BOOKING_TABS.find((t) => t && t === q.status) ?? "";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const [flightResult, bookingsResult, airline, options, airports, cities] = await Promise.all([
    backendFetch<ModFlight>(`/flights/mine/${id}`),
    backendFetch<{ bookings: Page<FlightBooking> & { statusCounts: Record<string, number> } }>(`/flights/${id}/bookings?page=${page}&limit=10${status ? `&status=${status}` : ""}`),
    backendFetch<Airline>("/airlines/me"),
    getAirportOptions(),
    getAirports(),
    getCities(),
  ]);
  if (!flightResult.ok) notFound();
  const f = flightResult.data;
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const zones = Object.fromEntries(airports.map((a) => [a.iataCode, { city: cityName.get(a.cityCode) ?? a.cityCode, timeZone: a.timeZone }]));
  const bookings = bookingsResult.ok ? bookingsResult.data.bookings : null;
  const counts = bookings?.statusCounts ?? {};
  const total = f.cabins.reduce((s, c) => s + c.seatCount, 0);
  const booked = f.cabins.reduce((s, c) => s + c.bookedSeats, 0);
  const held = f.cabins.reduce((s, c) => s + c.heldSeats, 0);

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-10 text-white ring-1 ring-white/10 sm:px-10">
        <span className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-hero-accent/15 blur-3xl" aria-hidden />
        <div className="relative space-y-4">
          <Eyebrow tone="hero">
            <Link href="/moderator/flights" className="hover:underline">
              Flights
            </Link>{" "}
            · {f.flightNumber}
          </Eyebrow>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              {zones[f.departureAirportCode]?.city ?? f.departureAirportCode} → {zones[f.arrivalAirportCode]?.city ?? f.arrivalAirportCode}
            </h1>
            <StatusBadge status={f.status} />
          </div>
          <p className="text-white/75">
            {f.departureAirportCode} {f.departureLocalDateTime ? localDateTime(f.departureLocalDateTime) : ""} → {f.arrivalAirportCode} {f.arrivalLocalDateTime ? localDateTime(f.arrivalLocalDateTime) : ""} · {duration(f.durationMinutes)} · local times
          </p>
          <p className="text-sm text-white/60">
            {booked} of {total} seats sold{held ? `, ${held} held for payment` : ""}
          </p>
        </div>
      </section>

      {q.created && <Alert tone="success">Flight scheduled. It now appears in traveller search.</Alert>}
      {!f.editable && <Alert tone="info">{f.status === "Cancelled" ? "This flight was cancelled. Its bookings were refunded in full." : "This flight has departed, so it can no longer be changed."}</Alert>}

      <Card title="Seats by cabin" description="Seats remaining are what travellers can still book.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-[0.12em] text-muted">
                <th className="py-2 pr-4 font-medium">Cabin</th>
                <th className="py-2 pr-4 font-medium">Price</th>
                <th className="py-2 pr-4 font-medium">Booked</th>
                <th className="py-2 pr-4 font-medium">Held</th>
                <th className="py-2 pr-4 font-medium">Remaining</th>
                <th className="w-40 py-2 font-medium">
                  <span className="sr-only">Sold</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {f.cabins.map((c) => (
                <tr key={c.category}>
                  <td className="py-2.5 pr-4 font-medium">{c.category}</td>
                  <td className="py-2.5 pr-4 tabular-nums">{money(c.price)}</td>
                  <td className="py-2.5 pr-4 tabular-nums">{c.bookedSeats}</td>
                  <td className="py-2.5 pr-4 tabular-nums">{c.heldSeats}</td>
                  <td className="py-2.5 pr-4 tabular-nums font-medium">
                    {c.seatsRemaining} <span className="font-normal text-muted">/ {c.seatCount}</span>
                  </td>
                  <td className="py-2.5">
                    <SeatBar booked={c.bookedSeats} held={c.heldSeats} total={c.seatCount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <section aria-labelledby="bookings" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="bookings" className="font-display text-2xl font-semibold tracking-tight">
            Bookings
          </h2>
          <a href={`/api/flights/${f.id}/passengers/export`} download={`${f.flightNumber}-passengers.csv`} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm hover:border-accent">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M10 3v10m0 0l-4-4m4 4l4-4M4 16h12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Passenger list (CSV)
          </a>
        </div>
        <div className="flex flex-wrap gap-2">
          {BOOKING_TABS.map((t) => (
            <Link
              key={t || "all"}
              href={t ? `/moderator/flights/${f.id}?status=${t}` : `/moderator/flights/${f.id}`}
              aria-current={status === t ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-sm ${status === t ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
            >
              {t || "All"} <span className="tabular-nums opacity-70">{t ? (counts[t] ?? 0) : Object.values(counts).reduce((s, n) => s + n, 0)}</span>
            </Link>
          ))}
        </div>
        {!bookings ? (
          <Alert tone="error">Bookings could not be loaded.</Alert>
        ) : bookings.items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-5 py-6 text-sm text-muted">No {status ? status.toLowerCase() + " " : ""}bookings on this flight yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
              <table className="stack-table w-full text-sm sm:min-w-[44rem]">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                    <th className="px-5 py-3 font-medium">Reference</th>
                    <th className="px-5 py-3 font-medium">Passengers</th>
                    <th className="px-5 py-3 font-medium">Cabin</th>
                    <th className="px-5 py-3 font-medium">Seats</th>
                    <th className="px-5 py-3 font-medium">Booked by</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {bookings.items.map((b) => (
                    <tr key={b.id} className="align-top">
                      <td data-label="Reference" className="px-5 py-3 font-mono text-xs">
                        {b.reference}
                        {b.roundTrip && <span className="mt-1 block font-sans text-[0.65rem] uppercase tracking-wider text-muted">Round trip</span>}
                      </td>
                      <td data-label="Passengers" className="px-5 py-3">
                        {b.passengers.map((p, i) => (
                          <span key={i} className="block">
                            {p.fullName} <span className="text-xs capitalize text-muted">· {p.passengerType}</span>
                          </span>
                        ))}
                      </td>
                      <td data-label="Cabin" className="px-5 py-3">{b.cabinCategory}</td>
                      <td data-label="Seats" className="px-5 py-3 tabular-nums">{b.seats}</td>
                      <td data-label="Booked by" className="px-5 py-3">
                        {b.bookedBy?.name ?? "—"}
                        {b.bookedBy?.email && <span className="block text-xs text-muted">{b.bookedBy.email}</span>}
                      </td>
                      <td data-label="Status" className="px-5 py-3">
                        <StatusBadge status={b.status} />
                        {b.refundAmount != null && <span className="mt-1 block text-xs text-muted">Refund {money(b.refundAmount)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination basePath={`/moderator/flights/${f.id}`} params={{ status }} page={bookings.page} totalPages={bookings.totalPages} />
          </>
        )}
      </section>

      {f.editable && airline.ok && (
        <section aria-labelledby="edit" className="space-y-4">
          <h2 id="edit" className="font-display text-2xl font-semibold tracking-tight">
            Edit flight
          </h2>
          <FlightForm airports={options} zones={zones} airlineCode={airline.data.code} flight={f} />
          <Card title="Cancel flight" description="Cancelling removes the flight from search, refunds every confirmed booking in full and notifies the passengers.">
            <CancelFlight flightId={f.id} flightNumber={f.flightNumber} confirmedBookings={counts.Confirmed ?? 0} />
          </Card>
        </section>
      )}
    </div>
  );
}
