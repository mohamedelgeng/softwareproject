/** Private / Public label; "Hidden" when an admin has hidden it (GEN-10). */
export function VisibilityBadge({ visibility, hidden = false }: { visibility: "private" | "public"; hidden?: boolean }) {
  if (hidden) return <span className="shrink-0 rounded-full border border-danger/30 bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-danger">Hidden by an admin</span>;
  return visibility === "public" ? (
    <span className="shrink-0 rounded-full border border-success/30 bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success">Public</span>
  ) : (
    <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted">Private</span>
  );
}

/** A thin bar showing one share of a total, e.g. a budget category. */
export function ShareBar({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.max(value > 0 ? 2 : 0, Math.round((value / total) * 100)) : 0;
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
      <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </span>
  );
}
