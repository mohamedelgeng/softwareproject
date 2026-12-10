import type { Metadata } from "next";
import Link from "next/link";
import { ReportActions } from "@/components/admin/report-actions";
import { StatusBadge } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { timeAgo, type OpenReport } from "@/lib/admin";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Reports" };
const LABEL = { post: "Story", comment: "Comment", review: "Hotel review", itinerary: "Itinerary" } as const;
const clip = (s = "", n = 280) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/** Where the reported content can be seen, if it is public. */
function viewHref(r: OpenReport): string | null {
  const t = r.target;
  if (!t || t.hidden) return null;
  if (r.targetType === "post") return t.status === "published" ? `/blog/${t._id}` : null;
  if (r.targetType === "comment") return t.postId ? `/blog/${t.postId}#comments` : null;
  if (r.targetType === "review") return t.hotelId ? `/hotels/${t.hotelId}#reviews` : null;
  return t.visibility === "public" ? `/explore/${t._id}` : null;
}

/** GEN-10: open reports, oldest first, with the reported content and the decision buttons. Dynamic SSR. */
export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const q = await searchParams;
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const result = await backendFetch<Page<OpenReport>>(`/admin/reports?page=${page}&limit=10`);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Reports" description="Content travellers reported, oldest first. Hidden content stays visible to its author and admins only." />
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Reports could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title="No open reports" description="Reports on stories, comments, hotel reviews and itineraries appear here." />
      ) : (
        <>
          <p className="text-sm text-muted">
            {result.data.totalItems} open report{result.data.totalItems === 1 ? "" : "s"}
          </p>
          <ul className="space-y-4">
            {result.data.items.map((r) => {
              const t = r.target;
              const author = t?.author?.name ?? "Unknown";
              const href = viewHref(r);
              return (
                <li key={r._id} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink ring-1 ring-line">{LABEL[r.targetType]}</span>
                      {t?.hidden && <StatusBadge status="hidden" />}
                      {!t && <StatusBadge status="Cancelled" label="already removed" />}
                    </span>
                    <span className="text-xs text-muted">
                      Reported {timeAgo(r.createdAt)} by {r.reporter?.name ?? "a traveller"}
                    </span>
                  </div>
                  <blockquote className="mt-3 border-l-2 border-warning pl-3 text-sm text-ink">&ldquo;{r.reason}&rdquo;</blockquote>
                  <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm">
                    {t ? (
                      <>
                        {t.title && <p className="font-medium text-ink">{t.title}</p>}
                        {typeof t.rating === "number" && (
                          <p className="text-accent" aria-label={`${t.rating} out of 5`}>
                            {"★".repeat(t.rating)}
                            <span className="text-line">{"★".repeat(5 - t.rating)}</span>
                          </p>
                        )}
                        {(t.body || t.text) && <p className="mt-1 whitespace-pre-line text-muted">{clip(t.body ?? t.text)}</p>}
                        <p className="mt-2 text-xs text-muted">
                          By {author}
                          {href && (
                            <>
                              {" · "}
                              <Link href={href} className="text-accent-ink hover:underline">
                                View in context
                              </Link>
                            </>
                          )}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted">The {r.targetType} was deleted after it was reported. Close the report to clear it.</p>
                    )}
                  </div>
                  <div className="mt-4">
                    <ReportActions reportId={r._id} targetType={r.targetType} targetId={r.targetId} postId={t?.postId ?? null} contentExists={Boolean(t)} />
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination basePath="/admin/reports" params={{}} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
