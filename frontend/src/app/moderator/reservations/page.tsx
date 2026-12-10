import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { money, shortDate } from "@/lib/format";
import { nightsBetween, type BookingStatus, type ModHotel, type ModRoom, type Reservation } from "@/lib/moderator";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Reservations" };
const TABS: ("" | BookingStatus)[] = ["", "Confirmed", "Pending Payment", "Completed", "Cancelled", "Expired"];

/** HTL-22: the hotel's reservations with guest, dates, rooms and status, newest first. SSR per request. */
export default async function ReservationsPage({ searchParams }: PageProps<"/moderator/reservations">) {
  const { providerId } = await requireProvider("hotel");
  const q = await searchParams;
  const status = TABS.find((t) => t && t === q.status) ?? "";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const [result, manage] = await Promise.all([
    backendFetch<Page<Reservation>>(`/bookings/provider/all?page=${page}&limit=10${status ? `&status=${encodeURIComponent(status)}` : ""}`),
    backendFetch<{ hotel: ModHotel; rooms: ModRoom[] }>(`/hotels/${providerId}/manage`),
  ]);
  const roomName = new Map((manage.ok ? manage.data.rooms : []).map((r) => [r.id, r.name]));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Hotel" title="Reservations" description="Every booking for your hotel, newest first. Pending payment means the guest has 10 minutes to pay before the rooms are released." />
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t || "all"}
            href={t ? `/moderator/reservations?status=${encodeURIComponent(t)}` : "/moderator/reservations"}
            aria-current={status === t ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${status === t ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
          >
            {t || "All"}
          </Link>
        ))}
      </div>
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Reservations could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title={status ? `No ${status.toLowerCase()} reservations` : "No reservations yet"} description="Reservations appear here as soon as guests hold rooms." />
      ) : (
        <>
          <p className="text-sm text-muted">
            {result.data.totalItems} reservation{result.data.totalItems === 1 ? "" : "s"}
          </p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
            <table className="stack-table w-full text-sm sm:min-w-[48rem]">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                  <th className="px-5 py-3 font-medium">Guest</th>
                  <th className="px-5 py-3 font-medium">Stay</th>
                  <th className="px-5 py-3 font-medium">Rooms</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.data.items.map((r) => {
                  const nights = nightsBetween(r.checkIn, r.checkOut);
                  const guests = r.items.reduce((s, i) => s + i.adults + i.children, 0);
                  return (
                    <tr key={r.id} className="align-top">
                      <td data-label="Guest" className="px-5 py-3">
                        <span className="font-medium">{r.guest?.name ?? "Guest"}</span>
                        {r.guest?.email && <span className="block text-xs text-muted">{r.guest.email}</span>}
                      </td>
                      <td data-label="Stay" className="px-5 py-3 tabular-nums">
                        {shortDate(r.checkIn)} – {shortDate(r.checkOut)}
                        <span className="block text-xs text-muted">
                          {nights} night{nights === 1 ? "" : "s"} · {guests} guest{guests === 1 ? "" : "s"}
                        </span>
                      </td>
                      <td data-label="Rooms" className="px-5 py-3">
                        {r.items.map((i) => (
                          <span key={String(i.roomId)} className="block">
                            {i.rooms}× {roomName.get(String(i.roomId)) ?? "Room"}
                          </span>
                        ))}
                      </td>
                      <td data-label="Total" className="px-5 py-3 tabular-nums">
                        {money(r.amount, r.currency)}
                        {r.refundAmount != null && <span className="block text-xs text-muted">Refunded {money(r.refundAmount, r.currency)}</span>}
                      </td>
                      <td data-label="Reference" className="px-5 py-3 font-mono text-xs">{r.reference ?? "—"}</td>
                      <td data-label="Status" className="px-5 py-3">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination basePath="/moderator/reservations" params={{ status }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
