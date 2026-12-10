import type { Metadata } from "next";
import Link from "next/link";
import { AccountActions } from "@/components/admin/account-actions";
import { StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { qs, type AdminAccount } from "@/lib/admin";
import { shortDate } from "@/lib/format";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Accounts" };
const ROLES = [
  { value: "", label: "All roles" },
  { value: "user", label: "Travellers" },
  { value: "moderator", label: "Moderators" },
  { value: "admin", label: "Admins" },
];
const STATUSES = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "deactivated", label: "Deleted by the user" },
];
const ROLE_LABEL: Record<string, string> = { user: "Traveller", moderator: "Moderator", admin: "Admin" };
const field = "h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink";

/** ACC-14: every account, searchable by name or email and filterable by role and status. Dynamic SSR. */
export default async function AccountsPage({ searchParams }: PageProps<"/admin/accounts">) {
  const q = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const search = str(q.q).slice(0, 100);
  const role = ROLES.some((r) => r.value === q.role) ? str(q.role) : "";
  const status = STATUSES.some((s) => s.value === q.status) ? str(q.status) : "";
  const page = Math.max(1, Number.parseInt(str(q.page), 10) || 1);
  const result = await backendFetch<Page<AdminAccount>>(`/admin/accounts${qs({ search, role, status, page, limit: 10 })}`);
  const filtered = Boolean(search || role || status);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Accounts"
        description="Travellers, moderators and admins. Suspended accounts cannot sign in; their bookings stay valid."
        actions={
          <Link href="/admin/accounts/new" className={buttonClass("primary")}>
            Create moderator
          </Link>
        }
      />
      <form action="/admin/accounts" className="flex flex-wrap items-end gap-3" role="search">
        <label className="min-w-0 flex-1 basis-64 space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">Name or email</span>
          <input type="search" name="q" defaultValue={search} maxLength={100} placeholder="Search accounts" className={`${field} w-full`} />
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">Role</span>
          <select name="role" defaultValue={role} className={field}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">Status</span>
          <select name="status" defaultValue={status} className={field}>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClass("primary")}>
          Search
        </button>
        {filtered && (
          <Link href="/admin/accounts" className={buttonClass("ghost")}>
            Clear
          </Link>
        )}
      </form>
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Accounts could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title="No accounts found" description={filtered ? "Try another name, email, role or status." : "No accounts yet."} />
      ) : (
        <>
          <p className="text-sm text-muted">
            {result.data.totalItems} account{result.data.totalItems === 1 ? "" : "s"}
          </p>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
            <table className="stack-table w-full text-sm sm:min-w-[52rem]">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                  <th className="px-5 py-3 font-medium">Account</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Registered</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.data.items.map((a) => (
                  <tr key={a.id} className="align-top">
                    <td data-label="Account" className="px-5 py-3.5">
                      <span className="block font-medium">{a.name}</span>
                      <span className="block text-xs text-muted">{a.email}</span>
                    </td>
                    <td data-label="Role" className="px-5 py-3.5">
                      {ROLE_LABEL[a.role] ?? a.role}
                      {a.provider && (
                        <span className="block text-xs text-muted">
                          {a.provider.type === "airline" ? "Airline" : "Hotel"} · {a.provider.name}
                        </span>
                      )}
                      {a.role === "moderator" && !a.provider && <span className="block text-xs text-muted">No provider linked</span>}
                    </td>
                    <td data-label="Status" className="px-5 py-3.5">
                      <StatusBadge status={a.status} label={a.status === "deactivated" ? "deleted" : a.status} />
                    </td>
                    <td data-label="Registered" className="px-5 py-3.5 tabular-nums text-muted">{shortDate(a.registeredAt.slice(0, 10))}</td>
                    <td data-label="Actions" className="px-5 py-3.5 text-right">
                      <AccountActions account={a} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination basePath="/admin/accounts" params={{ q: search, role, status }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
