import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, CommentIcon, hasCover, PostBody, PostCard, PostCover, TagList } from "@/components/blog/bits";
import { AttachedItinerary } from "@/components/blog/itinerary-card";
import { getCities } from "@/lib/server/reference";
import { Comments } from "@/components/blog/comments";
import { LikeButton, PostToolbar } from "@/components/blog/post-actions";
import { Eyebrow } from "@/components/ui/card";
import { excerpt, longDate, monthYear, readingTime, type PostPage, type PublicPost } from "@/lib/blog";
import type { Page } from "@/lib/types";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

/**
 * ISR (description §9): a published post is the same for every reader, so its page is cached
 * and regenerated at most every five minutes, and straight away after a like, a comment or an
 * edit (app/blog/actions.ts). Pages are generated on their first visit. Who is reading
 * (liked or not, own comments, Edit) is decided in the browser.
 */
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

async function getPost(id: string): Promise<PostPage | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const response = await fetch(`${BACKEND_URL}/api/blog/posts/${id}?page=1&limit=10`, { next: { revalidate: 300 } }).catch(() => null);
  return response?.ok ? response.json() : null;
}

/** Up to three other stories sharing the post's first tag. */
async function getRelated(post: PostPage): Promise<PublicPost[]> {
  const tag = post.tags[0];
  if (!tag) return [];
  const response = await fetch(`${BACKEND_URL}/api/blog/posts?tag=${encodeURIComponent(tag)}&page=1&limit=4`, { next: { revalidate: 300 } }).catch(() => null);
  const data: Page<PublicPost> | null = response?.ok ? await response.json() : null;
  return (data?.items ?? []).filter((p) => p._id !== post._id).slice(0, 3);
}

export async function generateMetadata({ params }: PageProps<"/blog/[id]">): Promise<Metadata> {
  const post = await getPost((await params).id);
  return post ? { title: post.title, description: excerpt(post.body, 160) } : { title: "Story" };
}

/** BLG-02: a published post with title, author, date, body, tags, images, likes and comments. */
export default async function PostPageView({ params }: PageProps<"/blog/[id]">) {
  const post = await getPost((await params).id);
  if (!post) notFound();
  const [related, cities] = await Promise.all([getRelated(post), post.itinerary ? getCities() : Promise.resolve([])]);
  const cityNames = new Map(cities.map((c) => [c.code, c.name]));
  const author = post.authorId;
  const cover = hasCover(post);

  return (
    <article className="space-y-12">
      <header className={`relative overflow-hidden rounded-[2rem] bg-hero px-6 text-white ring-1 ring-white/10 sm:px-12 ${cover ? "py-16 sm:py-24" : "py-12 sm:py-16"}`}>
        <PostCover post={post} overlay="hero" priority sizes="(min-width: 1152px) 1152px, 100vw" />
        <div className="relative max-w-3xl space-y-6">
          <Eyebrow tone="hero">
            <Link href="/blog" className="hover:underline">
              Travel stories
            </Link>
          </Eyebrow>
          <h1 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">{post.title}</h1>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
            <Link href={`/blog/authors/${author._id}`} className="group flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-hero-accent font-display text-lg text-hero">{author.name.charAt(0).toUpperCase()}</span>
              <span>
                <span className="block text-white group-hover:underline">{author.name}</span>
                <span className="block text-white/60">Member since {monthYear(author.createdAt)}</span>
              </span>
            </Link>
            <span className="text-white/70">
              <time dateTime={post.createdAt}>{longDate(post.createdAt)}</time> · {readingTime(post.body)}
            </span>
          </div>
          <TagList tags={post.tags} tone="hero" />
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-10">
        <PostBody body={post.body} />

        {post.itinerary && <AttachedItinerary itinerary={post.itinerary} cityName={(code) => cityNames.get(code) ?? code.toUpperCase()} />}

        {post.images.length > 0 && (
          <section aria-label="Photos" className={`grid gap-3 ${post.images.length === 1 ? "" : "sm:grid-cols-2"}`}>
            {post.images.map((src, i) => (
              <a
                key={src}
                href={src}
                target="_blank"
                rel="noreferrer"
                className={`group relative block overflow-hidden rounded-2xl border border-line bg-surface-2 ${post.images.length === 1 || (post.images.length % 2 === 1 && i === 0) ? "aspect-[16/9] sm:col-span-2" : "aspect-[4/3]"}`}
              >
                <Image src={src} alt={`${post.title}, photo ${i + 1} of ${post.images.length}`} fill unoptimized className="object-cover transition-transform duration-700 group-hover:scale-105" />
                <span className="sr-only"> (opens the full-size photo)</span>
              </a>
            ))}
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-line py-5">
          <div className="flex items-center gap-3">
            <LikeButton postId={post._id} likes={post.likes} likeCount={post.likeCount} />
            <a href="#comments-heading" className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink hover:border-accent">
              <CommentIcon />
              <span className="tabular-nums">{post.commentCount}</span>
              <span className="sr-only">comments</span>
            </a>
          </div>
          <PostToolbar postId={post._id} authorId={author._id} />
        </div>

        <aside className="flex flex-wrap items-center gap-5 rounded-2xl border border-line bg-surface p-6 shadow-card">
          <Avatar name={author.name} size="h-14 w-14 text-2xl" />
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-[0.16em] text-accent-ink">Written by</p>
            <p className="font-display text-xl font-semibold">{author.name}</p>
            <p className="text-sm text-muted">Member since {monthYear(author.createdAt)}</p>
          </div>
          <Link href={`/blog/authors/${author._id}`} className="text-sm font-medium text-accent-ink underline-offset-2 hover:underline">
            Stories and itineraries →
          </Link>
        </aside>

        <Comments postId={post._id} postAuthorId={author._id} initial={{ comments: post.comments, commentPage: post.commentPage }} />
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="space-y-6 border-t border-line pt-10">
          <div className="space-y-2">
            <Eyebrow>Keep reading</Eyebrow>
            <h2 id="related" className="font-display text-3xl font-semibold tracking-tight">
              More about #{post.tags[0]}
            </h2>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <li key={p._id}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
