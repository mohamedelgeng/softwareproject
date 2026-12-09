"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { refreshPost } from "@/app/blog/actions";
import { useAuth } from "@/components/auth/auth-provider";
import { ReportButton } from "@/components/content/report-button";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";
import { COMMENT_MAX, commentAuthorId, longDate, type Comment, type PostPage } from "@/lib/blog";
import { loginUrl } from "@/lib/navigation";
import { Avatar } from "./bits";

type Paging = PostPage["commentPage"];

/** A comment must have text and at most 500 characters (BLG-05). */
function commentProblem(text: string): string | null {
  if (!text.trim()) return "Write something before posting.";
  if (text.trim().length > COMMENT_MAX) return `Use at most ${COMMENT_MAX} characters.`;
  return null;
}

/**
 * BLG-05, BLG-07: comments on a published post, oldest first, ten per page. Travellers can
 * comment, and edit or delete their own comments; others' comments can be reported (GEN-09).
 * The first page arrives with the cached post; other pages are loaded here.
 */
export function Comments({ postId, postAuthorId, initial }: { postId: string; postAuthorId: string; initial: { comments: Comment[]; commentPage: Paging } }) {
  const { user } = useAuth();
  const [comments, setComments] = useState(initial.comments);
  const [paging, setPaging] = useState(initial.commentPage);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  async function load(page: number, scroll = true) {
    setLoading(true);
    setErrors([]);
    try {
      const data = await api<PostPage>(`/blog/posts/${postId}?page=${Math.max(1, page)}&limit=10`);
      setComments(data.comments);
      setPaging(data.commentPage);
      if (scroll) heading.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Comments could not be loaded."]);
    } finally {
      setLoading(false);
    }
  }

  async function post(event: React.FormEvent) {
    event.preventDefault();
    const problem = commentProblem(draft);
    if (problem) return setDraftError([problem]);
    setPosting(true);
    setDraftError([]);
    try {
      await api(`/blog/posts/${postId}/comments`, { method: "POST", body: { body: draft.trim() } });
      setDraft("");
      // Comments are oldest first, so the new one is on the last page.
      await load(Math.ceil((paging.totalItems + 1) / paging.limit), false);
      void refreshPost(postId);
    } catch (error) {
      setDraftError(error instanceof ApiError ? error.messages : ["Could not post your comment. Please try again."]);
    } finally {
      setPosting(false);
    }
  }

  function changed() {
    void refreshPost(postId);
  }

  return (
    <section aria-labelledby="comments-heading" className="space-y-6">
      <h2 id="comments-heading" ref={heading} className="scroll-mt-24 font-display text-2xl font-semibold tracking-tight">
        {paging.totalItems ? `${paging.totalItems} comment${paging.totalItems === 1 ? "" : "s"}` : "Comments"}
      </h2>

      {user?.role === "user" ? (
        <form onSubmit={post} className="space-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div className="flex gap-3">
            <Avatar name={user.name} size="h-9 w-9 text-base" />
            <div className="flex-1">
              <TextAreaField
                label="Add a comment"
                rows={3}
                maxLength={COMMENT_MAX}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                errors={draftError}
                placeholder="Share a tip, a question or a memory of the place…"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={posting}>
              Post comment
            </Button>
          </div>
        </form>
      ) : user === null ? (
        <p className="rounded-2xl border border-dashed border-line px-5 py-4 text-sm text-muted">
          <Link href={loginUrl(`/blog/${postId}`)} className="font-medium text-accent-ink underline-offset-2 hover:underline">
            Sign in
          </Link>{" "}
          to join the conversation.
        </p>
      ) : null}

      <ErrorList messages={errors} />

      {comments.length === 0 ? (
        <p className="text-sm text-muted">No comments yet. Be the first to say something.</p>
      ) : (
        <ol className={`space-y-4 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
          {comments.map((c) => (
            <CommentItem key={c._id} postId={postId} comment={c} isPostAuthor={commentAuthorId(c) === postAuthorId} onChanged={changed} onDeleted={() => void load(comments.length === 1 && paging.page > 1 ? paging.page - 1 : paging.page, false).then(changed)} />
          ))}
        </ol>
      )}

      {paging.totalPages > 1 && (
        <nav aria-label="Comment pages" className="flex items-center justify-between gap-3 text-sm">
          <Button variant="secondary" disabled={paging.page <= 1 || loading} onClick={() => void load(paging.page - 1)}>
            Earlier comments
          </Button>
          <span className="text-muted">
            Page {paging.page} of {paging.totalPages}
          </span>
          <Button variant="secondary" disabled={paging.page >= paging.totalPages || loading} onClick={() => void load(paging.page + 1)}>
            Later comments
          </Button>
        </nav>
      )}
    </section>
  );
}

function CommentItem({ postId, comment, isPostAuthor, onChanged, onDeleted }: { postId: string; comment: Comment; isPostAuthor: boolean; onChanged: () => void; onDeleted: () => void }) {
  const { user } = useAuth();
  const [body, setBody] = useState(comment.body);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.body);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [edited, setEdited] = useState(new Date(comment.updatedAt).getTime() - new Date(comment.createdAt).getTime() > 1000);
  const authorId = commentAuthorId(comment);
  const mine = Boolean(user && authorId === user.id);
  const deleted = comment.authorName === "Deleted user";

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const problem = commentProblem(text);
    if (problem) return setErrors([problem]);
    setBusy(true);
    setErrors([]);
    try {
      await api(`/blog/posts/${postId}/comments/${comment._id}`, { method: "PATCH", body: { body: text.trim() } });
      setBody(text.trim());
      setEdited(true);
      setEditing(false);
      onChanged();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not save your comment."]);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/blog/posts/${postId}/comments/${comment._id}`, { method: "DELETE" });
      setConfirming(false);
      onDeleted();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not delete your comment."]);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex gap-3">
      <Avatar name={comment.authorName} size="h-9 w-9 text-base" />
      <div className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-5 py-4">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
          {deleted || !authorId ? (
            <span className="font-medium text-muted">{comment.authorName}</span>
          ) : (
            <Link href={`/blog/authors/${authorId}`} className="font-medium text-ink hover:text-accent-ink">
              {comment.authorName}
            </Link>
          )}
          {isPostAuthor && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wider text-accent-ink">Author</span>}
          <span className="text-xs text-muted">
            {longDate(comment.createdAt)}
            {edited ? " · edited" : ""}
          </span>
        </div>
        {editing ? (
          <form onSubmit={save} className="mt-3 space-y-3">
            <TextAreaField label="Edit your comment" rows={3} maxLength={COMMENT_MAX} value={text} onChange={(e) => setText(e.target.value)} errors={errors} autoFocus />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  setText(body);
                  setErrors([]);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Save
              </Button>
            </div>
          </form>
        ) : (
          <>
            <p className="mt-1.5 whitespace-pre-line break-words text-[0.95rem] leading-relaxed text-ink/90">{body}</p>
            <div className="mt-2 flex gap-4 text-xs">
              {mine ? (
                <>
                  <button type="button" className="text-muted hover:text-ink" onClick={() => setEditing(true)}>
                    Edit
                  </button>
                  <button type="button" className="text-muted hover:text-danger" onClick={() => setConfirming(true)}>
                    Delete
                  </button>
                </>
              ) : (
                <ReportButton targetType="comment" targetId={comment._id} className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline" />
              )}
            </div>
            {!editing && <ErrorList messages={errors} />}
          </>
        )}
      </div>
      <ConfirmDialog open={confirming} title="Delete this comment?" confirmLabel="Delete comment" onConfirm={() => void remove()} onCancel={() => setConfirming(false)} loading={busy}>
        It will be removed from the story for everyone. This cannot be undone.
      </ConfirmDialog>
    </li>
  );
}
