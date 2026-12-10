import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { dateTime, qs, type AdminBooking } from "@/lib/admin";
import { money, shortDate } from "@/lib/format";
import { nightsBetween, type BookingStatus } from "@/lib/moderator";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "All bookings" };
const STATUSES: BookingStatus[] = ["Confirmed", "Pending Payment", "Completed", "Cancelled", "Expired"];
const field = "h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink";
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** ACC-17: read-only list of every flight and hotel booking, filterable by type, status and travel dates. Dynamic SSR. */
export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  const q = await searchParams;
  const type = q.type === "flight" || q.type === "hotel" ? q.type : "";
  const status = STATUSES.find((s) => s === q.status) ?? "";
  const from = isDate(q.from) ? q.from : "";
  const to = isDate(q.to) ? q.to : "";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const badRange = Boolean(from && to && from > to);
  const result = badRange ? null : await backendFetch<Page<AdminBooking>>(`/bookings/admin/all${qs({ type, status, from, to, page, limit: 10 })}`);
  const filtered = Boolean(type || status || from || to);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="All bookings" description="Every flight and hotel booking on the platform, newest first. Read-only: travellers and providers manage their own bookings." />
      <form action="/admin/bookings" className="flex flex-wrap items-end gap-3">
        {[
          { name: "type", label: "Type", value: type, options: [["", "Flights and stays"], ["flight", "Flights"], ["hotel", "Stays"]] },
          { name: "status", label: "Status", value: status, options: [["", "Any status"], ...STATUSES.map((s) => [s, s])] },
        ].map((s) => (
          <label key={s.name} className="space-y-1.5">
            <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">{s.label}</span>
            <select name={s.name} defaultValue={s.value} className={field}>
              {s.options.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">Travel from</span>
          <input type="date" name="from" defaultValue={from} className={field} />
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">Travel to</span>
          <input type="date" name="to" defaultValue={to} min={from || undefined} className={field} />
        </label>
        <button type="submit" className={buttonClass("primary")}>
          Filter
        </button>
        {filtered && (
          <Link href="/admin/bookings" className={buttonClass("ghost")}>
            Clear
          </Link>
        )}
      </form>
      {badRange ? (
        <Alert tone="error">The &ldquo;travel from&rdquo; date must be on or before the &ldquo;travel to&rdquo; date.</Alert>
      ) : !result?.ok ? (
        <Alert tone="error">{result?.messages[0] ?? "Bookings could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title="No bookings found" description={filtered ? "Try another type, status or date range." : "Bookings appear here as travellers make them."} />
      ) : (
        <>
          <p className="text-sm text-muted">
            {result.data.totalItems} booking{result.data.totalItems === 1 ? "" : "s"}
            {from || to ? ` travelling ${from ? `from ${shortDate(from)}` : ""}${from && to ? " " : ""}${to ? `until ${shortDate(to)}` : ""}` : ""}
          </p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
            <table className="stack-table w-full text-sm sm:min-w-[60rem]">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium">Traveller</th>
                  <th className="px-5 py-3 font-medium">Provider</th>
                  <th className="px-5 py-3 font-medium">Travel</th>
                  <th className="px-5 py-3 font-medium">Amount</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.data.items.map((b) => {
                  const nights = b.type === "hotel" && b.checkIn && b.checkOut ? nightsBetween(b.checkIn, b.checkOut) : 0;
                  return (
                    <tr key={b.id} className="align-top">
                      <td data-label="Reference" className="px-5 py-3.5">
                        <span className="block font-mono text-xs">{b.reference ?? "—"}</span>
                        <span className="block text-xs text-muted">Booked {dateTime(b.createdAt)}</span>
                      </td>
                      <td data-label="Traveller" className="px-5 py-3.5">
                        <span className="block">{b.user?.name ?? "Deleted user"}</span>
                        {b.user?.email && <span className="block text-xs text-muted">{b.user.email}</span>}
                      </td>
                      <td data-label="Provider" className="px-5 py-3.5">
                        <span className="block">{b.provider?.name ?? "—"}</span>
                        <span className="block text-xs text-muted">{b.type === "hotel" ? "Stay" : b.flights.map((f) => `${f.flightNumber} ${f.from}→${f.to}`).join(" · ") || "Flight"}</span>
                      </td>
                      <td data-label="Travel" className="px-5 py-3.5 tabular-nums">
                        {b.type === "hotel" && b.checkIn && b.checkOut ? (
                          <>
                            {shortDate(b.checkIn)} – {shortDate(b.checkOut)}
                            <span className="block text-xs text-muted">
                              {nights} night{nights === 1 ? "" : "s"}
                            </span>
                          </>
                        ) : b.flights.length ? (
                          b.flights.map((f) => (
                            <span key={f.id} className="block">
                              {dateTime(f.departureAt)}
                            </span>
                          ))
                        ) : (
                          "—"
                        )}
                      </td>
                      <td data-label="Amount" className="px-5 py-3.5 tabular-nums">
                        {money(b.amount, b.currency)}
                        {b.refundAmount != null && (
                          <span className="block text-xs text-muted">
                            Refund {money(b.refundAmount, b.currency)}
                            {b.refundStatus ? ` · ${b.refundStatus}` : ""}
                          </span>
                        )}
                      </td>
                      <td data-label="Status" className="px-5 py-3.5">
                        <StatusBadge status={b.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination basePath="/admin/bookings" params={{ type, status, from, to }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
