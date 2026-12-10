"use client";

import { useState } from "react";
import Link from "next/link";
import { refreshPost } from "@/app/blog/actions";
import { useAuth } from "@/components/auth/auth-provider";
import { ReportButton } from "@/components/content/report-button";
import { api, ApiError } from "@/lib/api";
import { loginUrl } from "@/lib/navigation";
import { HeartIcon } from "./bits";

const pill =
  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60";

/**
 * BLG-06: like a post once and take the like back. The page is cached (ISR), so whether the
 * visitor has liked it is worked out here in the browser from the post's likes. Guests are
 * sent to sign in and come back to the post (ACC-10).
 */
export function LikeButton({ postId, likes, likeCount }: { postId: string; likes: string[]; likeCount: number }) {
  const { user } = useAuth();
  const [state, setState] = useState<{ liked: boolean; count: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const liked = state?.liked ?? (user ? likes.includes(user.id) : false);
  const count = state?.count ?? likeCount;
  const label = `${count} like${count === 1 ? "" : "s"}`;

  if (!user || user.role !== "user") {
    const content = (
      <>
        <HeartIcon className="h-4 w-4" />
        <span className="tabular-nums">{label}</span>
      </>
    );
    // Only travellers can like; staff and the loading state see the count alone.
    return user === null ? (
      <Link href={loginUrl(`/blog/${postId}`)} className={`${pill} border-line bg-surface text-ink hover:border-accent`} title="Sign in to like this story">
        {content}
      </Link>
    ) : (
      <span className={`${pill} border-line bg-surface text-muted`}>{content}</span>
    );
  }

  async function toggle() {
    setBusy(true);
    setError("");
    // Show the change straight away; the backend's answer then sets the exact count.
    setState({ liked: !liked, count: count + (liked ? -1 : 1) });
    try {
      const result = await api<{ liked: boolean; likeCount: number }>(`/blog/posts/${postId}/like`, { method: "POST" });
      setState({ liked: result.liked, count: result.likeCount });
      void refreshPost(postId);
    } catch (e) {
      setState({ liked, count });
      setError(e instanceof ApiError ? e.messages[0] : "Could not update your like.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={liked}
        className={`${pill} ${liked ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-ink hover:border-accent"}`}
      >
        <HeartIcon filled={liked} className={`h-4 w-4 transition-transform ${liked ? "scale-110" : ""}`} />
        <span className="tabular-nums">{label}</span>
        <span className="sr-only">{liked ? " (you like this story; press to remove your like)" : " (press to like this story)"}</span>
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

/** Copy link for everyone, Edit for the author, Report for other travellers (GEN-09). */
export function PostToolbar({ postId, authorId }: { postId: string; authorId: string }) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/blog/${postId}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused; the address bar still has the link.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <button type="button" onClick={() => void copyLink()} className="text-muted underline-offset-2 hover:text-ink hover:underline" aria-live="polite">
        {copied ? "Link copied" : "Copy link"}
      </button>
      {user?.id === authorId ? (
        <Link href={`/blog/mine/${postId}`} className="font-medium text-accent-ink underline-offset-2 hover:underline">
          Edit your story
        </Link>
      ) : (
        <ReportButton targetType="post" targetId={postId} label="Report story" />
      )}
    </div>
  );
}

/** "Write a story" for travellers and guests (guests sign in first, ACC-10), plus "My stories". */
export function WriteActions({ tone = "default" }: { tone?: "default" | "hero" }) {
  const { user } = useAuth();
  if (user === undefined || (user && user.role !== "user")) return null;
  const primary =
    tone === "hero"
      ? "inline-flex items-center rounded-full bg-hero-accent px-5 py-2.5 text-sm font-medium text-hero transition-colors hover:bg-hero-accent/90"
      : "inline-flex items-center rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-on-brand shadow-sm transition-colors hover:bg-brand-strong";
  const secondary =
    tone === "hero"
      ? "inline-flex items-center rounded-full border border-white/30 px-5 py-2.5 text-sm text-white transition-colors hover:border-hero-accent hover:text-hero-accent"
      : "inline-flex items-center rounded-full border border-line bg-surface px-5 py-2.5 text-sm text-ink transition-colors hover:border-accent";
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/blog/new" className={primary}>
        Write a story
      </Link>
      {user && (
        <Link href="/blog/mine" className={secondary}>
          My stories
        </Link>
      )}
    </div>
  );
}
