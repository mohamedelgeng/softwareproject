"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { refreshPost } from "@/app/blog/actions";
import { api, ApiError } from "@/lib/api";
import type { ItineraryCard } from "@/lib/blog";

type Option = { id: string; title: string; dayCount: number };

/** BLG-13: the author attaches one of their public itineraries to the story, or removes it. */
export function AttachItinerary({ postId, current, options }: { postId: string; current: ItineraryCard | null; options: Option[] }) {
  const router = useRouter();
  const [choice, setChoice] = useState(current?.id ?? options[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function save(itineraryId: string | null) {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/blog/posts/${postId}/itinerary`, { method: "PATCH", body: { itineraryId } });
      await refreshPost(postId);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The itinerary could not be attached."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <h2 className="font-semibold text-ink">Attached itinerary</h2>
      <p className="mt-0.5 text-sm text-muted">Readers can open the day-by-day plan behind your story. Only public itineraries can be attached.</p>
      <div className="mt-4 space-y-3">
        <ErrorList messages={errors} />
        {current && (
          <p className="text-sm text-ink">
            Attached: <span className="font-medium">{current.title}</span> ({current.dayCount} day{current.dayCount === 1 ? "" : "s"}).
          </p>
        )}
        {options.length === 0 ? (
          <p className="text-sm text-muted">
            You have no public itineraries yet.{" "}
            <Link href="/itineraries" className="font-medium text-accent-ink hover:underline">
              Make one public
            </Link>{" "}
            to attach it.
          </p>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-56 flex-1 text-sm">
              <span className="mb-1 block text-muted">Itinerary</span>
              <select value={choice} onChange={(e) => setChoice(e.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-ink">
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title} · {o.dayCount} day{o.dayCount === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
            <Button type="button" variant="secondary" loading={busy} disabled={!choice || choice === current?.id} onClick={() => save(choice)}>
              {current ? "Replace" : "Attach"}
            </Button>
            {current && (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => save(null)}>
                Remove
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
