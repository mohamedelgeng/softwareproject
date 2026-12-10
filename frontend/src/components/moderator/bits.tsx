import type { ReactNode } from "react";
import { STATUS_TONE } from "@/lib/moderator";

/** A status pill (Scheduled, Confirmed, Cancelled, active, ...). */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_TONE[status] ?? "bg-surface-2 text-muted"}`}>{label ?? status}</span>;
}

/** A headline number on a dashboard. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <p className="text-xs uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-ink">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Seats sold out of capacity, as a thin bar (FLT-29). */
export function SeatBar({ booked, held, total }: { booked: number; held: number; total: number }) {
  const pct = (n: number) => (total > 0 ? `${Math.min(100, (n / total) * 100)}%` : "0%");
  return (
    <span className="flex h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
      <span className="h-full bg-accent" style={{ width: pct(booked) }} />
      <span className="h-full bg-accent/40" style={{ width: pct(held) }} />
    </span>
  );
}
