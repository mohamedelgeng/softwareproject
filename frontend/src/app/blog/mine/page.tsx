import type { Metadata } from "next";
import Link from "next/link";
import { Counts, hasCover, PostCover } from "@/components/blog/bits";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { excerpt, longDate, type Post } from "@/lib/blog";
import { backendFetch, requireUser } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "My stories" };

function StatusBadge({ post }: { post: Post }) {
  if (post.hidden) return <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-medium text-danger">Hidden by an admin</span>;
  return post.status === "published" ? (
    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-ink">Published</span>
  ) : (
    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-muted ring-1 ring-line">Draft</span>
  );
}

/** BLG-03: the user's own posts, drafts included, with status, date, likes and comments. SSR per request. */
export default async function MyStoriesPage({ searchParams }: PageProps<"/blog/mine">) {
  await requireUser({ roles: ["user"] });
  const page = Math.max(1, Number.parseInt(String((await searchParams).page ?? ""), 10) || 1);
  const result = await backendFetch<Page<Post>>(`/blog/me/posts?page=${page}&limit=10`);

  return (
    <div>
      <PageHeader
        eyebrow="Journal"
        title="My stories"
        description="Drafts stay private until you publish them. Published stories appear in the journal, in search and on your author page."
        actions={<ButtonLink href="/blog/new">Write a story</ButtonLink>}
      />
      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Your stories could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState title="No stories yet" description="Write about a trip you have taken: where you went, what surprised you and what you would tell a friend." action={<ButtonLink href="/blog/new">Write your first story</ButtonLink>} />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-4">
            {result.data.items.map((post) => (
              <li key={post._id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:flex-row">
                <div className="relative h-32 shrink-0 overflow-hidden bg-hero sm:h-auto sm:w-48">
                  {hasCover(post) ? (
                    <PostCover post={post} sizes="192px" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center font-display text-5xl font-semibold text-hero-accent/70" aria-hidden>
                      {post.title.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge post={post} />
                    <span className="text-xs text-muted">
                      Written {longDate(post.createdAt)} · updated {longDate(post.updatedAt)}
                    </span>
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-semibold tracking-tight">{post.title}</h2>
                    <p className="mt-1 text-sm text-muted">{excerpt(post.body, 160)}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 text-sm">
                    <Counts likes={post.likeCount} comments={post.commentCount} className="text-muted" />
                    <div className="flex gap-4">
                      {post.status === "published" && !post.hidden && (
                        <Link href={`/blog/${post._id}`} className="text-muted underline-offset-2 hover:text-ink hover:underline">
                          View
                        </Link>
                      )}
                      <Link href={`/blog/mine/${post._id}`} className="font-medium text-accent-ink underline-offset-2 hover:underline">
                        Edit
                      </Link>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination basePath="/blog/mine" params={{}} page={result.data.page} totalPages={result.data.totalPages} />
        </div>
      )}
    </div>
  );
}
