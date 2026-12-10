"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { api, ApiError } from "@/lib/api";

type MyReview = { id: string; rating: number; text: string; hidden: boolean } | null;

/**
 * HTL-23: one rating (1-5) and an optional review (max 1000 characters) per completed stay,
 * which the guest can later edit or delete. The hotel's average rating updates accordingly.
 */
export function HotelReview({ bookingId, hotelId }: { bookingId: string; hotelId: string }) {
  const router = useRouter();
  const [review, setReview] = useState<MyReview | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<{ review: MyReview }>(`/hotels/reviews/booking/${bookingId}`).then(
      (r) => active && setReview(r.review),
      () => active && setReview(null),
    );
    return () => {
      active = false;
    };
  }, [bookingId]);

  function startEditing() {
    setRating(review?.rating ?? 0);
    setText(review?.text ?? "");
    setErrors([]);
    setEditing(true);
  }

  async function save() {
    if (rating < 1) {
      setErrors(["Choose a rating from 1 to 5 stars."]);
      return;
    }
    if (text.length > 1000) {
      setErrors(["Keep the review to 1000 characters or fewer."]);
      return;
    }
    setSaving(true);
    try {
      const body = { rating, text: text.trim() };
      if (review) await api(`/hotels/reviews/${review.id}`, { method: "PATCH", body });
      else await api(`/hotels/${hotelId}/reviews`, { method: "POST", body: { ...body, bookingId } });
      const fresh = await api<{ review: MyReview }>(`/hotels/reviews/booking/${bookingId}`);
      setReview(fresh.review);
      setEditing(false);
      setSaved(review ? "Your review was updated." : "Thank you, your review was published.");
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The review could not be saved."]);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!review) return;
    setSaving(true);
    try {
      await api(`/hotels/reviews/${review.id}`, { method: "DELETE" });
      setReview(null);
      setSaved("Your review was deleted.");
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The review could not be deleted."]);
    } finally {
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  if (review === undefined) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Spinner /> Loading your review…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {saved && <Alert tone="success">{saved}</Alert>}
      <ErrorList messages={errors} />
      {editing ? (
        <div className="space-y-4">
          <div role="radiogroup" aria-label="Rating" className="flex gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                onMouseEnter={() => setHover(n)}
                onClick={() => setRating(n)}
                className={`text-3xl transition-transform hover:scale-110 ${(hover || rating) >= n ? "text-accent" : "text-line"}`}
              >
                ★
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="review-text" className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">
              Your review (optional)
            </label>
            <textarea
              id="review-text"
              rows={4}
              maxLength={1000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
              placeholder="What made the stay memorable?"
            />
            <p className="text-right text-xs text-muted">{text.length} / 1000</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => void save()} loading={saving}>
              {review ? "Save changes" : "Publish review"}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </div>
      ) : review ? (
        <div className="space-y-3">
          <p className="text-2xl text-accent" aria-label={`You rated ${review.rating} out of 5`}>
            {"★".repeat(review.rating)}
            <span className="text-line">{"★".repeat(5 - review.rating)}</span>
          </p>
          {review.text && <p className="text-sm text-ink">{review.text}</p>}
          {review.hidden && <p className="text-xs text-warning">This review was hidden by a moderator and is only visible to you.</p>}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={startEditing}>
              Edit review
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted">How was your stay? Your rating helps other travellers.</p>
          <Button onClick={startEditing}>Rate your stay</Button>
        </div>
      )}
      <ConfirmDialog open={confirmDelete} title="Delete your review?" confirmLabel="Delete review" loading={saving} onConfirm={() => void remove()} onCancel={() => setConfirmDelete(false)}>
        The rating will be removed from the hotel&apos;s average. You can write a new review afterwards.
      </ConfirmDialog>
    </div>
  );
}
