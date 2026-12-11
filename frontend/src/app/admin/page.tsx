import type { Metadata } from "next";
import Link from "next/link";
import { AuditLine, SeeAll } from "@/components/admin/bits";
import { ColumnChart } from "@/components/dashboard/column-chart";
import { Figure, KpiTile, Meter, Panel, PeriodFilter, RankedBars } from "@/components/dashboard/widgets";
import { StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import type { AdminBooking, AuditEvent } from "@/lib/admin";
import { amount, percent, periodFrom, type AdminDashboard } from "@/lib/dashboards";
import { money, shortDate } from "@/lib/format";
import { backendFetch, requireUser } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Admin" };

const REPORT_TYPES: Record<string, string> = { post: "Blog posts", comment: "Comments", review: "Hotel reviews", itinerary: "Itineraries" };

/** Whole days since an ISO instant, as "today", "1 day", "5 days". */
function age(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? "today" : `${days} day${days === 1 ? "" : "s"}`;
}

/**
 * Administrator overview (ACC-04): sales, conversion and refunds for a chosen period against
 * the one before, revenue per provider, what happened to payment holds, platform health and the
 * latest bookings and admin activity. Dynamic SSR.
 */
export default async function AdminHomePage({ searchParams }: PageProps<"/admin">) {
  const user = await requireUser({ roles: ["admin"] });
  const days = periodFrom((await searchParams).days);
  const [dash, bookings, audit] = await Promise.all([
    backendFetch<AdminDashboard>(`/dashboards/admin?days=${days}`),
    backendFetch<Page<AdminBooking>>("/bookings/admin/all?limit=5"),
    backendFetch<Page<AuditEvent>>("/admin/audit-logs?limit=6"),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Administration"
        title={`Welcome, ${user.name.split(" ")[0]}`}
        description="How the platform is selling, and what needs your attention."
        actions={
          <div className="flex flex-wrap gap-2">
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
        }
      />

      {!dash.ok ? (
        <Alert tone="error">{dash.messages[0] ?? "The dashboard figures could not be loaded."}</Alert>
      ) : (
        <AdminFigures d={dash.data} />
      )}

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

function AdminFigures({ d }: { d: AdminDashboard }) {
  const { current: c, previous: p, period } = d;
  const holdsTotal = d.outcomes.reduce((s, o) => s + o.count, 0);
  const paidOutcomes = d.outcomes.filter((o) => o.status === "Confirmed" || o.status === "Completed").reduce((s, o) => s + o.count, 0);

  return (
    <>
      {d.reports.open > 0 && (
        <Alert tone="warning">
          {d.reports.open} open report{d.reports.open === 1 ? "" : "s"} waiting for review
          {d.reports.oldestOpenAt ? `, the oldest for ${age(d.reports.oldestOpenAt)}` : ""}.{" "}
          <Link href="/admin/reports" className="font-medium underline">
            Review reports
          </Link>
        </Alert>
      )}

      <PeriodFilter basePath="/admin" days={period.days} from={period.from} to={period.to} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Net revenue" value={amount(c.net)} unit={d.currency} hint={`${amount(c.gross)} paid, ${amount(c.refunds)} refunded`} delta={{ current: c.net, previous: p.net }} days={period.days} />
        <KpiTile label="Paid bookings" value={c.paidBookings} hint={`${c.holds} checkout${c.holds === 1 ? "" : "s"} started`} delta={{ current: c.paidBookings, previous: p.paidBookings }} days={period.days} />
        <KpiTile
          label="Checkout conversion"
          value={percent(c.conversionRate)}
          hint="Holds paid before the 10-minute expiry"
          delta={{ current: c.conversionRate, previous: p.conversionRate, mode: "points" }}
          days={period.days}
        />
        <KpiTile label="Refunds" value={amount(c.refunds)} unit={d.currency} hint={`${c.cancellations} cancellation${c.cancellations === 1 ? "" : "s"}`} delta={{ current: c.refunds, previous: p.refunds, good: "down" }} days={period.days} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Revenue by day" description={`Payments received, ${d.currency}. Refunds are not deducted here.`}>
          <ColumnChart label={`Revenue by day over the last ${period.days} days, flights and stays`} series={d.daily.series} points={d.daily.points} currency={d.currency} emptyText="No payments in this period" />
        </Panel>
        <Panel title="Top providers" description={`Net revenue in the period, ${d.currency}`} action={<SeeAll href="/admin/providers" />}>
          <RankedBars
            empty="No sales in this period."
            rows={d.topProviders.map((r) => ({
              key: `${r.type}:${r.providerId}`,
              label: (
                <>
                  <span className="mr-1.5 text-xs text-muted">{r.type === "hotel" ? "Hotel" : "Airline"}</span>
                  {r.name}
                </>
              ),
              value: r.net,
              sub: `${r.bookings} booking${r.bookings === 1 ? "" : "s"}`,
            }))}
          />
        </Panel>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Checkout outcomes" description={`Where the ${holdsTotal} checkout${holdsTotal === 1 ? "" : "s"} started in the period stand now; ${percent(holdsTotal ? paidOutcomes / holdsTotal : null)} are confirmed or completed`}>
          <div className="space-y-3">
            {d.outcomes.map((o) => (
              <Meter key={o.status} label={o.status} value={o.count} total={holdsTotal} tone={o.status === "Confirmed" || o.status === "Completed" ? "viz" : "muted"} />
            ))}
          </div>
        </Panel>

        <Panel title="Platform" action={<SeeAll href="/admin/accounts" />}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-5">
            <Figure label="Travellers" value={amount(d.accounts.travellers)} hint={`${d.accounts.newTravellers} new in the period`} />
            <Figure label="Moderators" value={d.accounts.moderators} hint={d.accounts.suspended ? `${d.accounts.suspended} account${d.accounts.suspended === 1 ? "" : "s"} suspended` : "No suspended accounts"} />
            <Figure label="Hotels" value={d.providers.hotels.active} hint={d.providers.hotels.deactivated ? `${d.providers.hotels.deactivated} deactivated` : "All active"} />
            <Figure label="Airlines" value={d.providers.airlines.active} hint={d.providers.airlines.deactivated ? `${d.providers.airlines.deactivated} deactivated` : "All active"} />
          </div>
        </Panel>

        <Panel title="Coming up" description="Confirmed trips in the next 7 days" className="md:col-span-2 xl:col-span-1">
          <div className="grid grid-cols-2 gap-x-4 gap-y-5">
            <Figure label="Flight departures" value={d.nextSevenDays.departures} />
            <Figure label="Hotel check-ins" value={d.nextSevenDays.checkIns} />
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs text-muted">Open reports</p>
            {d.reports.open === 0 ? (
              <p className="mt-1 text-sm text-ink">Nothing to review.</p>
            ) : (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {Object.entries(d.reports.byType).map(([type, count]) => (
                  <li key={type}>
                    <Link href="/admin/reports" className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning hover:underline">
                      {REPORT_TYPES[type] ?? type} <span className="tabular-nums">{count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
