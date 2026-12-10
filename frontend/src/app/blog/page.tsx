import type { Metadata } from "next";
import Link from "next/link";
import { PostCard } from "@/components/blog/bits";
import { WriteActions } from "@/components/blog/post-actions";
import { Alert } from "@/components/ui/alert";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, Eyebrow } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { normalizeTag, TAG_MAX, type PublicPost } from "@/lib/blog";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Travel stories", description: "Stories, tips and photos from travellers: search by place, tag or author." };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** The tags used most often on this page of posts, for quick filtering. */
function popularTags(posts: PublicPost[], limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const p of posts) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([t]) => t);
}

/**
 * BLG-02, BLG-08, BLG-09: published posts, ten per page, filterable by tag and searchable by
 * keyword in title, tags or author name. The backend orders them by likes + comments, newest
 * first on a tie. Dynamic SSR: the page depends on the query.
 */
export default async function BlogPage({ searchParams }: PageProps<"/blog">) {
  const q = await searchParams;
  const keyword = str(q.keyword).trim().slice(0, 100);
  const tag = normalizeTag(str(q.tag)).slice(0, TAG_MAX);
  const page = Math.max(1, Number.parseInt(str(q.page), 10) || 1);
  const query = new URLSearchParams({ page: String(page), limit: "10" });
  if (keyword) query.set("keyword", keyword);
  if (tag) query.set("tag", tag);

  const response = await fetch(`${BACKEND_URL}/api/blog/posts?${query.toString()}`, { cache: "no-store" }).catch(() => null);
  const data: Page<PublicPost> | null = response?.ok ? await response.json() : null;
  const filtered = Boolean(keyword || tag);
  const lead = data && !filtered && page === 1 && data.items.length > 2 ? data.items[0] : null;
  const rest = data ? (lead ? data.items.slice(1) : data.items) : [];
  const tags = data ? popularTags(data.items).filter((t) => t !== tag) : [];
  const without = (key: "keyword" | "tag") => {
    const params = new URLSearchParams();
    if (key !== "keyword" && keyword) params.set("keyword", keyword);
    if (key !== "tag" && tag) params.set("tag", tag);
    return params.size ? `/blog?${params.toString()}` : "/blog";
  };

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-12 text-white ring-1 ring-white/10 sm:px-12 sm:py-16">
        <span className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-hero-accent/15 blur-3xl" aria-hidden />
        <span className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-hero-accent/10 blur-3xl" aria-hidden />
        <div className="relative grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <div className="space-y-4">
            <Eyebrow tone="hero">The journal</Eyebrow>
            <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Travel stories</h1>
            <p className="max-w-xl text-white/75">Honest notes, hidden corners and the meals worth crossing a city for, written by travellers who have just come back.</p>
            <WriteActions tone="hero" />
          </div>
          <form action="/blog" className="flex flex-col gap-2 sm:flex-row" role="search">
            {tag && <input type="hidden" name="tag" value={tag} />}
            <label htmlFor="blog-keyword" className="sr-only">
              Search stories
            </label>
            <input
              id="blog-keyword"
              name="keyword"
              defaultValue={keyword}
              maxLength={100}
              placeholder="Search by place, tag or author"
              className="h-12 w-full min-w-0 rounded-full border border-white/20 sm:flex-1 bg-white/10 px-5 text-sm text-white placeholder:text-white/55 focus:border-hero-accent focus:outline-none focus:ring-4 focus:ring-hero-accent/20"
            />
            <button type="submit" className="h-12 rounded-full bg-hero-accent px-6 text-sm font-medium text-hero transition-colors hover:bg-hero-accent/90">
              Search
            </button>
          </form>
        </div>
      </section>

      {(filtered || tags.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {filtered ? (
            <>
              <span className="text-muted">Showing</span>
              {tag && (
                <Link href={without("tag")} className="inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3 py-1 text-accent-ink" aria-label={`Remove tag filter ${tag}`}>
                  #{tag} <span aria-hidden>×</span>
                </Link>
              )}
              {keyword && (
                <Link href={without("keyword")} className="inline-flex items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3 py-1 text-accent-ink" aria-label={`Remove search for ${keyword}`}>
                  “{keyword}” <span aria-hidden>×</span>
                </Link>
              )}
              <Link href="/blog" className="ml-1 text-muted underline-offset-2 hover:text-ink hover:underline">
                Clear all
              </Link>
            </>
          ) : (
            <span className="text-muted">Popular tags</span>
          )}
          {tags.length > 0 && filtered && <span className="mx-1 h-4 w-px bg-line" aria-hidden />}
          {tags.map((t) => (
            <Link key={t} href={`/blog?tag=${encodeURIComponent(t)}`} className="rounded-full border border-line bg-surface px-3 py-1 text-muted transition-colors hover:border-accent hover:text-accent-ink">
              #{t}
            </Link>
          ))}
        </div>
      )}

      {!data ? (
        <Alert tone="error">Stories could not be loaded. Please try again.</Alert>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No results" : "No stories yet"}
          description={filtered ? "No published story matches. Try another place, tag or author name." : "Be the first to share a trip: what you saw, where you ate and what you would do again."}
          action={
            filtered ? (
              <Link href="/blog" className={buttonClass("secondary")}>
                See all stories
              </Link>
            ) : (
              <WriteActions />
            )
          }
        />
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted">
            {data.totalItems} {data.totalItems === 1 ? "story" : "stories"} · most liked and discussed first
          </p>
          {lead && <PostCard post={lead} featured />}
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((p) => (
              <li key={p._id}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
          <Pagination basePath="/blog" params={{ keyword, tag }} page={data.page} totalPages={data.totalPages} />
        </div>
      )}
    </div>
  );
}
