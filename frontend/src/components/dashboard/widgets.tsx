import Link from "next/link";
import type { ReactNode } from "react";
import { PERIODS, amount, percent } from "@/lib/dashboards";
import { shortDate } from "@/lib/format";

/** 7 / 30 / 90-day switch; one row above the charts, the chosen period kept in the URL (?days=). */
export function PeriodFilter({ basePath, days, from, to }: { basePath: string; days: number; from: string; to: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Period" className="inline-flex rounded-full border border-line bg-surface p-1 shadow-card">
        {PERIODS.map((d) => (
          <Link
            key={d}
            href={d === 30 ? basePath : `${basePath}?days=${d}`}
            scroll={false}
            aria-current={d === days ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm transition-colors ${d === days ? "bg-brand text-on-brand" : "text-muted hover:text-ink"}`}
          >
            {d} days
          </Link>
        ))}
      </nav>
      <p className="text-xs text-muted">
        {shortDate(from)} – {shortDate(to)} · compared with the {days} days before
      </p>
    </div>
  );
}

type Delta = {
  current: number | null;
  previous: number | null;
  /** Which direction is good news: "up" for revenue, "down" for refunds. */
  good?: "up" | "down";
  /** "relative" = % change; "points" = difference of two ratios in percentage points. */
  mode?: "relative" | "points";
};

function DeltaLine({ current, previous, good = "up", mode = "relative", days }: Delta & { days: number }) {
  if (current == null || previous == null) return <p className="mt-2 text-xs text-muted">No comparison for the previous {days} days</p>;
  const diff = mode === "points" ? Math.round((current - previous) * 100) : previous === 0 ? null : Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (diff == null) return <p className="mt-2 text-xs text-muted">{current === 0 ? "None in either period" : `New: nothing in the previous ${days} days`}</p>;
  if (diff === 0) return <p className="mt-2 text-xs text-muted">Same as the previous {days} days</p>;
  const better = (diff > 0) === (good === "up");
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
      <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium ${better ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
        <span aria-hidden>{diff > 0 ? "▲" : "▼"}</span>
        {diff > 0 ? "+" : "−"}
        {Math.abs(diff)}
        {mode === "points" ? " pts" : "%"}
        <span className="sr-only">{better ? " (better)" : " (worse)"}</span>
      </span>
      vs previous {days} days
    </p>
  );
}

/** A headline figure with its change against the previous period. */
export function KpiTile({ label, value, unit, hint, delta, days }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode; delta?: Delta; days: number }) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
      <p className="text-xs uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 flex items-baseline gap-1.5 text-ink">
        <span className="font-display text-3xl font-semibold">{value}</span>
        {unit && <span className="text-sm text-muted">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      <div className="mt-auto">{delta && <DeltaLine {...delta} days={days} />}</div>
    </div>
  );
}

/** A titled dashboard panel. */
export function Panel({ title, description, action, children, className = "" }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold tracking-tight text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Items ranked by one measure, as bars of one hue with the value at the tip. */
export function RankedBars({ rows, empty }: { rows: Array<{ key: string; label: ReactNode; sub?: ReactNode; value: number; display?: string }>; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ol className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{r.label}</span>
            <span className="shrink-0 tabular-nums text-ink">{r.display ?? amount(r.value)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-viz-track">
              <span className="block h-full rounded-full bg-viz-1" style={{ width: `${Math.max(2, (Math.max(0, r.value) / max) * 100)}%` }} />
            </span>
            {r.sub && <span className="w-28 shrink-0 text-right text-xs text-muted">{r.sub}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Part of a whole as a thin meter, with the count and share as text. */
export function Meter({ label, value, total, tone = "viz" }: { label: ReactNode; value: number; total: number; tone?: "viz" | "muted" }) {
  const share = total > 0 ? value / total : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink">{label}</span>
        <span className="tabular-nums text-muted">
          <span className="text-ink">{value}</span> · {percent(share)}
        </span>
      </div>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-viz-track">
        <span className={`block h-full rounded-full ${tone === "viz" ? "bg-viz-1" : "bg-muted/50"}`} style={{ width: `${share * 100}%` }} />
      </span>
    </div>
  );
}

/** A small labelled figure inside a panel. */
export function Figure({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 text-xl font-semibold text-ink">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
