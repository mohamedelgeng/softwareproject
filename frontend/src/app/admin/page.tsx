import type { Metadata } from "next";
import Link from "next/link";
import { AuditLine, SeeAll } from "@/components/admin/bits";
import { Stat, StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import type { AdminBooking, AuditEvent, OpenReport, ProvidersPage } from "@/lib/admin";
import { money, shortDate } from "@/lib/format";
import { backendFetch, requireUser } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Admin" };

const total = (r: { ok: boolean; data?: { totalItems: number } }) => (r.ok && r.data ? r.data.totalItems : 0);

/** Administrator overview (ACC-04): headline numbers, open reports, latest bookings and admin activity. Dynamic SSR. */
export default async function AdminHomePage() {
  const user = await requireUser({ roles: ["admin"] });
  const [users, suspended, moderators, hotels, airlines, reports, bookings, confirmed, audit] = await Promise.all([
    backendFetch<Page<unknown>>("/admin/accounts?limit=1&role=user"),
    backendFetch<Page<unknown>>("/admin/accounts?limit=1&status=suspended"),
    backendFetch<Page<unknown>>("/admin/accounts?limit=1&role=moderator"),
    backendFetch<ProvidersPage>("/admin/providers?type=hotel&limit=1"),
    backendFetch<ProvidersPage>("/admin/providers?type=airline&limit=1"),
    backendFetch<Page<OpenReport>>("/admin/reports?limit=3"),
    backendFetch<Page<AdminBooking>>("/bookings/admin/all?limit=5"),
    backendFetch<Page<unknown>>("/bookings/admin/all?limit=1&status=Confirmed"),
    backendFetch<Page<AuditEvent>>("/admin/audit-logs?limit=6"),
  ]);
  const counts = (p: typeof hotels) => (p.ok ? p.data.statusCounts : { active: 0, deactivated: 0 });
  const h = counts(hotels), a = counts(airlines);
  const openReports = total(reports);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Administration" title={`Welcome, ${user.name.split(" ")[0]}`} description="Accounts, providers, bookings and reported content across the platform." />
      {openReports > 0 && (
        <Alert tone="warning">
          {openReports} open report{openReports === 1 ? "" : "s"} waiting for review.{" "}
          <Link href="/admin/reports" className="font-medium underline">
            Review reports
          </Link>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Travellers" value={total(users)} hint={`${total(suspended)} suspended account${total(suspended) === 1 ? "" : "s"}`} />
        <Stat label="Moderators" value={total(moderators)} hint="Hotel and airline staff" />
        <Stat label="Providers" value={h.active + a.active} hint={`${h.active} hotels · ${a.active} airlines active${h.deactivated + a.deactivated ? ` · ${h.deactivated + a.deactivated} deactivated` : ""}`} />
        <Stat label="Confirmed bookings" value={total(confirmed)} hint={`${total(bookings)} bookings in total`} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href="/admin/accounts/new" className={buttonClass("primary")}>
          Create moderator
        </Link>
        <Link href="/admin/providers/new?type=hotel" className={buttonClass("secondary")}>
          Add hotel
        </Link>
        <Link href="/admin/providers/new?type=airline" className={buttonClass("secondary")}>
          Add airline
        </Link>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-2xl font-semibold">Latest bookings</h2>
            <SeeAll href="/admin/bookings" />
          </div>
          {bookings.ok && bookings.data.items.length > 0 ? (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {bookings.data.items.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {b.type === "hotel" ? "Stay" : "Flight"} · {b.provider?.name ?? "—"}
                    </span>
                    <span className="block text-xs text-muted">
                      {b.user?.name ?? "Deleted user"} · {b.travelDate ? shortDate(b.travelDate.slice(0, 10)) : "—"} · {money(b.amount, b.currency)}
                    </span>
                  </span>
                  <StatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No bookings yet.</p>
          )}
        </section>
        <section className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-2xl font-semibold">Recent admin activity</h2>
            <SeeAll href="/admin/audit" />
          </div>
          {audit.ok && audit.data.items.length > 0 ? (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {audit.data.items.map((e) => (
                <AuditLine key={e.id} e={e} />
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">Suspensions, provider changes and content decisions appear here.</p>
          )}
        </section>
      </div>
    </div>
  );
}
