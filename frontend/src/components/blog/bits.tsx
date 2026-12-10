import Image from "next/image";
import Link from "next/link";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { excerpt, longDate, paragraphs, photoForPost, readingTime } from "@/lib/blog";

export function HeartIcon({ filled = false, className = "h-4 w-4" }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path strokeLinejoin="round" d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.8 3.6 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z" />
    </svg>
  );
}

export function CommentIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path strokeLinejoin="round" d="M4 5.5h16v10H9l-5 4v-14z" />
    </svg>
  );
}

/** The first letter of a name in a gold-ringed circle. */
export function Avatar({ name, size = "h-10 w-10 text-lg" }: { name: string; size?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-display font-semibold text-accent-ink ring-1 ring-accent/40 ${size}`} aria-hidden>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** BLG-08: tags are clickable and list matching posts. */
export function TagList({ tags, tone = "default", className = "" }: { tags: string[]; tone?: "default" | "hero"; className?: string }) {
  if (!tags.length) return null;
  const style =
    tone === "hero"
      ? "border-white/25 bg-white/10 text-white/90 hover:border-hero-accent hover:text-hero-accent"
      : "border-line bg-surface text-muted hover:border-accent hover:text-accent-ink";
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`} aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag}>
          <Link href={`/blog?tag=${encodeURIComponent(tag)}`} className={`relative inline-block rounded-full border px-3 py-1 text-xs tracking-wide transition-colors ${style}`}>
            #{tag}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * A plain-text post body: blank lines start a new paragraph and single line breaks are kept.
 * Text is rendered as text, never as HTML. The first paragraph opens with a drop cap.
 */
export function PostBody({ body }: { body: string }) {
  return (
    <div className="space-y-5 text-[1.0625rem] leading-[1.85] text-ink/90">
      {paragraphs(body).map((p, i) => (
        <p
          key={i}
          className={`whitespace-pre-line ${i === 0 ? "first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-display first-letter:text-6xl first-letter:font-semibold first-letter:leading-[0.8] first-letter:text-accent-ink" : ""}`}
        >
          {p}
        </p>
      ))}
    </div>
  );
}

/**
 * A post's cover filling its (relative) parent: its first uploaded image, otherwise a
 * destination photo matching its tags or title. Returns false when there is neither, so the
 * caller can fall back to a plain design.
 */
export function PostCover({ post, overlay = "tile", priority = false, sizes, zoomOnHover = false }: { post: { images: string[]; tags: string[]; title: string }; overlay?: "tile" | "hero"; priority?: boolean; sizes?: string; zoomOnHover?: boolean }) {
  const own = post.images[0];
  const photo = own ? undefined : photoForPost(post);
  if (!own && !photo) return null;
  if (photo) return <PhotoBackdrop photo={photo} overlay={overlay} priority={priority} sizes={sizes} zoomOnHover={zoomOnHover} />;
  return (
    <>
      <Image src={own} alt="" fill unoptimized priority={priority} className={`object-cover ${zoomOnHover ? "transition-transform duration-700 ease-out group-hover:scale-105" : ""}`} />
      <span
        className={`pointer-events-none absolute inset-0 ${overlay === "hero" ? "bg-gradient-to-r from-hero via-hero/80 to-hero/30" : "bg-gradient-to-t from-black/85 via-black/35 to-black/5"}`}
        aria-hidden
      />
    </>
  );
}

export function hasCover(post: { images: string[]; tags: string[]; title: string }) {
  return Boolean(post.images[0] || photoForPost(post));
}

/** Likes and comments, e.g. on cards. */
export function Counts({ likes, comments, className = "" }: { likes: number; comments: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-3 tabular-nums ${className}`}>
      <span className="inline-flex items-center gap-1" title={`${likes} like${likes === 1 ? "" : "s"}`}>
        <HeartIcon className="h-3.5 w-3.5" />
        {likes}
        <span className="sr-only"> likes</span>
      </span>
      <span className="inline-flex items-center gap-1" title={`${comments} comment${comments === 1 ? "" : "s"}`}>
        <CommentIcon className="h-3.5 w-3.5" />
        {comments}
        <span className="sr-only"> comments</span>
      </span>
    </span>
  );
}

type CardPost = { _id: string; title: string; body: string; tags: string[]; images: string[]; likeCount: number; commentCount: number; createdAt: string; authorId?: { _id: string; name: string } | string };

/**
 * BLG-09: a search result or list entry showing title, author, date, excerpt, tags and the
 * interaction counts. `featured` is the large lead story on the first page.
 */
export function PostCard({ post, featured = false, showAuthor = true }: { post: CardPost; featured?: boolean; showAuthor?: boolean }) {
  const author = typeof post.authorId === "object" ? post.authorId : null;
  const cover = hasCover(post);
  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-float ${featured ? "lg:flex-row" : ""}`}
    >
      <div
        className={`relative overflow-hidden bg-hero ${featured ? "min-h-64 lg:min-h-96 lg:w-3/5" : "h-44"}`}
      >
        {cover ? (
          <PostCover post={post} zoomOnHover sizes={featured ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--hero-accent)_22%,transparent),transparent_65%)]" aria-hidden>
            <span className="font-display text-7xl font-semibold text-hero-accent/70">{post.title.charAt(0).toUpperCase()}</span>
          </span>
        )}
        {featured && <span className="absolute left-5 top-5 rounded-full bg-hero-accent px-3 py-1 text-xs font-medium uppercase tracking-[0.16em] text-hero">Most loved</span>}
      </div>
      <div className={`flex flex-1 flex-col ${featured ? "p-7 sm:p-9 lg:justify-center" : "p-6"}`}>
        <p className="text-xs uppercase tracking-[0.16em] text-accent-ink">
          {longDate(post.createdAt)} · {readingTime(post.body)}
        </p>
        <h3 className={`mt-2 font-display font-semibold tracking-tight text-ink ${featured ? "text-3xl sm:text-4xl" : "text-xl"}`}>
          {/* The whole card is clickable; tags stay separate links above this overlay. */}
          <Link href={`/blog/${post._id}`} className="after:absolute after:inset-0">
            {post.title}
          </Link>
        </h3>
        <p className={`mt-3 text-muted ${featured ? "text-base leading-relaxed" : "text-sm"}`}>{excerpt(post.body, featured ? 260 : 150)}</p>
        <TagList tags={post.tags} className="mt-4" />
        <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-sm text-muted">
          {showAuthor && author ? (
            <span className="flex items-center gap-2">
              <Avatar name={author.name} size="h-7 w-7 text-sm" />
              <span className="text-ink">{author.name}</span>
            </span>
          ) : (
            <span />
          )}
          <Counts likes={post.likeCount} comments={post.commentCount} />
        </div>
      </div>
    </article>
  );
}
