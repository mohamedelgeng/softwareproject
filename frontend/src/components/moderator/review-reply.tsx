"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextAreaField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";

type Reply = { text: string; repliedAt: string } | null;

/** HTL-26: write, edit or remove the hotel's public reply to one review. */
export function ReviewReply({ reviewId, reply }: { reviewId: string; reply: Reply }) {
  const router = useRouter();
  const [editing, setEditing] = useState(!reply);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(reply?.text ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim()) return setErrors(["Write a reply first."]);
    setBusy(true);
    setErrors([]);
    try {
      await api(`/hotels/reviews/${reviewId}/reply`, { method: "POST", body: { text: text.trim() } });
      setEditing(false);
      setOpen(false);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The reply could not be saved."]);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/hotels/reviews/${reviewId}/reply`, { method: "DELETE" });
      setConfirmDelete(false);
      setText("");
      setEditing(true);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The reply could not be removed."]);
    } finally {
      setBusy(false);
    }
  }

  if (reply && !editing)
    return (
      <div className="mt-4 rounded-xl border-l-2 border-accent bg-surface-2 px-4 py-3">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent-ink">
          Your reply · {new Date(reply.repliedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </p>
        <p className="mt-1 text-sm text-ink">{reply.text}</p>
        <div className="mt-2 flex gap-4 text-sm">
          <button type="button" onClick={() => setEditing(true)} className="font-medium text-accent-ink hover:underline">
            Edit
          </button>
          <button type="button" onClick={() => setConfirmDelete(true)} className="text-muted hover:text-danger hover:underline">
            Remove
          </button>
        </div>
        <ConfirmDialog open={confirmDelete} title="Remove this reply?" confirmLabel="Remove reply" loading={busy} onConfirm={remove} onCancel={() => setConfirmDelete(false)}>
          The reply disappears from your public hotel page. You can write a new one later.
        </ConfirmDialog>
      </div>
    );

  if (!reply && !open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 text-sm font-medium text-accent-ink hover:underline">
        Reply to this review →
      </button>
    );

  return (
    <form onSubmit={save} className="mt-4 space-y-3">
      <ErrorList messages={errors} />
      <TextAreaField label="Your public reply" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} hint={`${text.length}/1000 · shown under the review on your hotel page`} />
      <div className="flex gap-2">
        <Button type="submit" loading={busy}>
          {reply ? "Save reply" : "Post reply"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setText(reply?.text ?? "");
            setEditing(false);
            setOpen(false);
            setErrors([]);
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
