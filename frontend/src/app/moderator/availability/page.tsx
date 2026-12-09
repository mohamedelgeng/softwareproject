import type { Metadata } from "next";
import Link from "next/link";
import { StatusGrid, StatusLegend } from "@/components/moderator/status-grid";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { shortDate, today } from "@/lib/format";
import { addDays, type RoomStatusRow } from "@/lib/moderator";
import { backendFetch } from "@/lib/server/session";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Availability" };
const SPANS = [7, 14, 30, 60];

/** HTL-08: each active room's status per day for a chosen range. SSR per request. */
export default async function AvailabilityPage({ searchParams }: PageProps<"/moderator/availability">) {
  const { providerId } = await requireProvider("hotel");
  const q = await searchParams;
  const from = typeof q.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : today();
  const days = SPANS.includes(Number(q.days)) ? Number(q.days) : 14;
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const to = addDays(from, days);
  const result = await backendFetch<{ rooms: RoomStatusRow[]; page: number; totalPages: number; totalItems: number }>(`/hotels/${providerId}/rooms/status?checkIn=${from}&checkOut=${to}&page=${page}&limit=10`);
  const shift = (n: number) => `/moderator/availability?from=${addDays(from, n)}&days=${days}`;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Hotel" title="Availability" description={`Every active room, ${shortDate(from)} – ${shortDate(addDays(to, -1))}. Hover a booked day to see its reservation.`} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form action="/moderator/availability" className="flex flex-wrap items-end gap-3">
          <label className="space-y-1.5 text-xs font-medium uppercase tracking-[0.12em] text-muted">
            <span className="block">From</span>
            <input type="date" name="from" defaultValue={from} className="h-11 rounded-xl border border-line bg-surface px-3.5 text-sm normal-case tracking-normal text-ink" />
          </label>
          <label className="space-y-1.5 text-xs font-medium uppercase tracking-[0.12em] text-muted">
            <span className="block">Days</span>
            <select name="days" defaultValue={String(days)} className="h-11 rounded-xl border border-line bg-surface px-3.5 text-sm normal-case tracking-normal text-ink">
              {SPANS.map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonClass("primary")}>
            Show
          </button>
        </form>
        <div className="flex gap-2">
          <Link href={shift(-days)} className={buttonClass("secondary", "px-4")}>
            ← Earlier
          </Link>
          <Link href={`/moderator/availability?days=${days}`} className={buttonClass("ghost", "px-4")}>
            Today
          </Link>
          <Link href={shift(days)} className={buttonClass("secondary", "px-4")}>
            Later →
          </Link>
        </div>
      </div>
      <StatusLegend />
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Availability could not be loaded."}</Alert>
      ) : result.data.rooms.length === 0 ? (
        <EmptyState title="No active rooms" description="Add a room or reactivate one to see its availability." />
      ) : (
        <>
          <StatusGrid rows={result.data.rooms} />
          <Pagination basePath="/moderator/availability" params={{ from, days: String(days) }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
