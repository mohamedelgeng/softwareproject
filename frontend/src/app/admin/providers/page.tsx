import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ProviderStatus } from "@/components/admin/provider-status";
import { StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { qs, type ProvidersPage } from "@/lib/admin";
import { cityPhoto } from "@/lib/destinations";
import { shortDate } from "@/lib/format";
import { getCities } from "@/lib/server/reference";
import { backendFetch } from "@/lib/server/session";

export const metadata: Metadata = { title: "Providers" };
const field = "h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink";

/** ACC-15: hotels and airlines with their moderator; deactivate or reactivate each. Dynamic SSR. */
export default async function ProvidersPage({ searchParams }: PageProps<"/admin/providers">) {
  const q = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const type = q.type === "airline" ? "airline" : "hotel";
  const status = q.status === "active" || q.status === "deactivated" ? q.status : "";
  const search = str(q.q).slice(0, 100);
  const page = Math.max(1, Number.parseInt(str(q.page), 10) || 1);
  const [result, other, cities] = await Promise.all([
    backendFetch<ProvidersPage>(`/admin/providers${qs({ type, status, search, page, limit: 10 })}`),
    backendFetch<ProvidersPage>(`/admin/providers?type=${type === "hotel" ? "airline" : "hotel"}&limit=1`),
    getCities(),
  ]);
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const created = str(q.created);
  const count = (p: typeof result) => (p.ok ? p.data.statusCounts.active + p.data.statusCounts.deactivated : 0);
  const tabs = [
    { type: "hotel", label: "Hotels", n: type === "hotel" ? count(result) : count(other) },
    { type: "airline", label: "Airlines", n: type === "airline" ? count(result) : count(other) },
  ];
  const noun = type === "hotel" ? "hotel" : "airline";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Providers"
        description="Deactivated providers are hidden from search and cannot be booked; their confirmed bookings stay valid."
        actions={
          <Link href={`/admin/providers/new?type=${type}`} className={buttonClass("primary")}>
            Add {noun}
          </Link>
        }
      />
      {created && result.ok && (
        <Alert tone="success">
          {type === "hotel" ? "Hotel" : "Airline"} added.{" "}
          <Link href={`/admin/accounts/new?type=${type}&provider=${encodeURIComponent(created)}`} className="font-medium underline">
            Create its moderator
          </Link>
        </Alert>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex gap-2">
          {tabs.map((t) => (
            <Link
              key={t.type}
              href={`/admin/providers?type=${t.type}`}
              aria-current={type === t.type ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-sm ${type === t.type ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
            >
              {t.label} <span className="tabular-nums opacity-70">{t.n}</span>
            </Link>
          ))}
        </div>
        <form action="/admin/providers" className="flex flex-wrap items-end gap-2" role="search">
          <input type="hidden" name="type" value={type} />
          <input type="search" name="q" defaultValue={search} maxLength={100} placeholder={type === "hotel" ? "Name or city" : "Name or code"} aria-label="Search providers" className={`${field} w-56`} />
          <select name="status" defaultValue={status} aria-label="Status" className={field}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="deactivated">Deactivated</option>
          </select>
          <button type="submit" className={buttonClass("secondary")}>
            Filter
          </button>
        </form>
      </div>
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Providers could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title={`No ${noun}s found`} description={search || status ? "Try another search or status." : `Add the first ${noun}.`} />
      ) : (
        <>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            {result.data.items.map((p) => {
              const photo = p.imageUrl ?? (p.type === "hotel" ? cityPhoto(p.cityCode)?.thumb : null);
              return (
                <li key={p.id} className={`flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 ${p.id === created ? "bg-accent-soft/40" : ""}`}>
                  <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand font-display text-sm font-semibold text-on-brand">
                    {p.type === "airline" && p.logoUrl ? (
                      <Image src={p.logoUrl} alt="" fill sizes="48px" className="bg-white object-contain p-1" unoptimized />
                    ) : photo ? (
                      <Image src={photo} alt="" fill sizes="48px" className="object-cover" unoptimized={photo.startsWith("/uploads")} />
                    ) : (
                      (p.code ?? p.name.slice(0, 2)).toUpperCase()
                    )}
                  </span>
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{p.name}</span>
                      <StatusBadge status={p.status} />
                    </span>
                    <span className="block text-xs text-muted">
                      {p.type === "airline" ? `Code ${p.code}` : `${"★".repeat(p.starClass ?? 0)} · ${cityName.get(p.cityCode ?? "") ?? p.cityCode}, ${p.countryCode}${p.reviewCount ? ` · ${p.averageRating?.toFixed(1)} from ${p.reviewCount} review${p.reviewCount === 1 ? "" : "s"}` : ""}`} · added {shortDate(p.createdAt.slice(0, 10))}
                    </span>
                  </span>
                  <span className="min-w-0 basis-56 text-sm">
                    {p.moderator ? (
                      <>
                        <span className="flex items-center gap-2">
                          {p.moderator.name}
                          {p.moderator.status !== "active" && <StatusBadge status={p.moderator.status} />}
                        </span>
                        <span className="block truncate text-xs text-muted">{p.moderator.email}</span>
                      </>
                    ) : (
                      <span className="text-muted">
                        No moderator ·{" "}
                        {p.status === "active" ? (
                          <Link href={`/admin/accounts/new?type=${p.type}&provider=${p.id}`} className="text-accent-ink hover:underline">
                            Create one
                          </Link>
                        ) : (
                          "reactivate first"
                        )}
                      </span>
                    )}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    {p.type === "hotel" && p.status === "active" && (
                      <Link href={`/hotels/${p.id}`} className={buttonClass("ghost", "px-3.5 py-1.5 text-xs")}>
                        View
                      </Link>
                    )}
                    <ProviderStatus provider={p} />
                  </span>
                </li>
              );
            })}
          </ul>
          <Pagination basePath="/admin/providers" params={{ type, status, q: search }} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
