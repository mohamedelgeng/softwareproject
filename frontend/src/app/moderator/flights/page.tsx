import type { Metadata } from "next";
import Link from "next/link";
import { SeatBar, StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { duration, localDateTime, money } from "@/lib/format";
import type { FlightStatus, ModFlight } from "@/lib/moderator";
import { getAirports, getCities } from "@/lib/server/reference";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Flights" };

const TABS: { value: "" | FlightStatus; label: string }[] = [
  { value: "", label: "All" },
  { value: "Scheduled", label: "Scheduled" },
  { value: "Departed", label: "Departed" },
  { value: "Cancelled", label: "Cancelled" },
];

/** FLT-03/FLT-05/FLT-29: the airline's flights, upcoming first, ten per page. SSR per request. */
export default async function FlightsPage({ searchParams }: PageProps<"/moderator/flights">) {
  await requireProvider("airline");
  const q = await searchParams;
  const status = TABS.some((t) => t.value && t.value === q.status) ? String(q.status) : "";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const [result, airports, cities] = await Promise.all([
    backendFetch<Page<ModFlight> & { statusCounts: Record<string, number> }>(`/flights/mine?page=${page}&limit=10${status ? `&status=${status}` : ""}`),
    getAirports(),
    getCities(),
  ]);
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const city = (code: string) => cityName.get(airports.find((a) => a.iataCode === code)?.cityCode ?? "") ?? code;
  const counts = result.ok ? result.data.statusCounts : {};
  const all = Object.values(counts).reduce((s, n) => s + n, 0);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Airline" title="Flights" description="Upcoming flights first. Open a flight to edit it, see its bookings or export the passenger list." actions={<ButtonLink href="/moderator/flights/new">Schedule a flight</ButtonLink>} />
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.label}
            href={t.value ? `/moderator/flights?status=${t.value}` : "/moderator/flights"}
            aria-current={status === t.value ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${status === t.value ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
          >
            {t.label} <span className="tabular-nums opacity-70">{t.value ? (counts[t.value] ?? 0) : all}</span>
          </Link>
        ))}
      </div>
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Flights could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title={status ? `No ${status.toLowerCase()} flights` : "No flights yet"} description="Scheduled flights appear in traveller search straight away." action={<ButtonLink href="/moderator/flights/new">Schedule a flight</ButtonLink>} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
            <table className="stack-table w-full text-sm sm:min-w-[46rem]">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                  <th className="px-5 py-3 font-medium">Flight</th>
                  <th className="px-5 py-3 font-medium">Route</th>
                  <th className="px-5 py-3 font-medium">Departs (local)</th>
                  <th className="px-5 py-3 font-medium">From</th>
                  <th className="px-5 py-3 font-medium">Seats sold</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.data.items.map((f) => {
                  const total = f.cabins.reduce((s, c) => s + c.seatCount, 0);
                  const booked = f.cabins.reduce((s, c) => s + c.bookedSeats, 0);
                  const held = f.cabins.reduce((s, c) => s + c.heldSeats, 0);
                  return (
                    <tr key={f.id} className="hover:bg-surface-2">
                      <td data-label="Flight" className="px-5 py-3">
                        <Link href={`/moderator/flights/${f.id}`} className="font-mono font-semibold text-ink hover:text-accent-ink">
                          {f.flightNumber}
                        </Link>
                      </td>
                      <td data-label="Route" className="px-5 py-3">
                        {city(f.departureAirportCode)} → {city(f.arrivalAirportCode)}
                        <span className="block text-xs text-muted">
                          {f.departureAirportCode}–{f.arrivalAirportCode} · {duration(f.durationMinutes)}
                        </span>
                      </td>
                      <td data-label="Departs (local)" className="px-5 py-3 tabular-nums">{f.departureLocalDateTime ? localDateTime(f.departureLocalDateTime) : "—"}</td>
                      <td data-label="From" className="px-5 py-3 tabular-nums">{money(Math.min(...f.cabins.map((c) => c.price)))}</td>
                      <td data-label="Seats sold" className="w-40 px-5 py-3">
                        <span className="mb-1 block text-xs text-muted">
                          {booked}/{total}
                          {held ? ` · ${held} held` : ""}
                        </span>
                        <SeatBar booked={booked} held={held} total={total} />
                      </td>
                      <td data-label="Status" className="px-5 py-3">
                        <StatusBadge status={f.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination basePath="/moderator/flights" params={{ status }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
