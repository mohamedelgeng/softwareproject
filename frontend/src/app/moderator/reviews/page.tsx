import type { Metadata } from "next";
import Link from "next/link";
import { ReviewReply } from "@/components/moderator/review-reply";
import { Alert } from "@/components/ui/alert";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { backendFetch } from "@/lib/server/session";
import type { Page } from "@/lib/types";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Reviews" };

type ModReview = { id: string; rating: number; text: string; author: string; createdAt: string; reply: { text: string; repliedAt: string } | null };

/** HTL-26: the hotel's guest reviews, with a public reply for each. SSR per request. */
export default async function ModeratorReviewsPage({ searchParams }: PageProps<"/moderator/reviews">) {
  await requireProvider("hotel");
  const q = await searchParams;
  const filter = q.filter === "unanswered" ? "unanswered" : "all";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const result = await backendFetch<Page<ModReview> & { unanswered: number }>(`/hotels/reviews/mine?page=${page}&limit=10&filter=${filter}`);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Hotel" title="Guest reviews" description="Thank guests and answer concerns. Replies appear under the review on your public hotel page, and the guest is notified." />
      <div className="flex flex-wrap gap-2">
        {(["all", "unanswered"] as const).map((f) => (
          <Link
            key={f}
            href={f === "all" ? "/moderator/reviews" : "/moderator/reviews?filter=unanswered"}
            aria-current={filter === f ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${filter === f ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
          >
            {f === "all" ? "All reviews" : `Awaiting a reply${result.ok ? ` (${result.data.unanswered})` : ""}`}
          </Link>
        ))}
      </div>
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Reviews could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title={filter === "unanswered" ? "Every review has a reply" : "No reviews yet"} description={filter === "unanswered" ? "Nice work. New reviews will show up here." : "Guests can review your hotel after a completed stay."} />
      ) : (
        <>
          <ul className="space-y-4">
            {result.data.items.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{r.author}</p>
                  <p className="text-sm text-accent" aria-label={`${r.rating} out of 5`}>
                    {"★".repeat(r.rating)}
                    <span className="text-line">{"★".repeat(5 - r.rating)}</span>
                    <span className="ml-2 text-xs text-muted">{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                  </p>
                </div>
                {r.text ? <p className="mt-2 text-sm text-ink">{r.text}</p> : <p className="mt-2 text-sm italic text-muted">Rating only, no comment.</p>}
                <ReviewReply reviewId={r.id} reply={r.reply} />
              </li>
            ))}
          </ul>
          <Pagination basePath="/moderator/reviews" params={filter === "unanswered" ? { filter } : {}} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
