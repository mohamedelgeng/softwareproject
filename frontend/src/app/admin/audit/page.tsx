import type { Metadata } from "next";
import Link from "next/link";
import { AuditLine } from "@/components/admin/bits";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { AUDIT_LABEL, qs, type AuditAction, type AuditEvent } from "@/lib/admin";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Audit log" };
const field = "h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink";
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** GEN-07: every admin action (suspensions, provider changes, content decisions), newest first. Dynamic SSR. */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const q = await searchParams;
  const action = (Object.keys(AUDIT_LABEL) as AuditAction[]).find((a) => a === q.action) ?? "";
  const from = isDate(q.from) ? q.from : "";
  const to = isDate(q.to) ? q.to : "";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const result = await backendFetch<Page<AuditEvent>>(`/admin/audit-logs${qs({ action, from, to, page, limit: 10 })}`);
  const filtered = Boolean(action || from || to);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Audit log" description="A permanent record of admin actions: who did what, to whom, and when." />
      <form action="/admin/audit" className="flex flex-wrap items-end gap-3">
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">Action</span>
          <select name="action" defaultValue={action} className={field}>
            <option value="">All actions</option>
            {Object.entries(AUDIT_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">From</span>
          <input type="date" name="from" defaultValue={from} className={field} />
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">To</span>
          <input type="date" name="to" defaultValue={to} min={from || undefined} className={field} />
        </label>
        <button type="submit" className={buttonClass("primary")}>
          Filter
        </button>
        {filtered && (
          <Link href="/admin/audit" className={buttonClass("ghost")}>
            Clear
          </Link>
        )}
      </form>
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "The audit log could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title="No admin actions found" description={filtered ? "Try another action or date range." : "Suspensions, provider changes and content decisions are recorded here."} />
      ) : (
        <>
          <p className="text-sm text-muted">
            {result.data.totalItems} action{result.data.totalItems === 1 ? "" : "s"}
          </p>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {result.data.items.map((e) => (
              <AuditLine key={e.id} e={e} />
            ))}
          </ul>
          <Pagination basePath="/admin/audit" params={{ action, from, to }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
