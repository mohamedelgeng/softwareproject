"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import { money, shortDate } from "@/lib/format";
import { useEditor } from "./editor-context";

type Linkable = { id: string; type: "hotel" | "flight"; title: string; reference: string | null; status: string; amount: number; currency: string; date: string | null; linked: boolean; suggestedDayId: string | null };
type DayOption = { id: string; dayNumber: number; date: string };

/** ITN-27: put confirmed flights and stays on itinerary days, so their cost counts in the budget. */
export function LinkBookings({ days, version }: { days: DayOption[]; version: string }) {
  const { itineraryId, save } = useEditor();
  const [items, setItems] = useState<Linkable[] | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  // Reloaded whenever the itinerary changes (version), e.g. after linking or deleting a day.
  useEffect(() => {
    let active = true;
    api<{ items: Linkable[] }>(`/itineraries/${itineraryId}/bookings`).then(
      (r) => active && setItems(r.items),
      () => active && setItems([]),
    );
    return () => {
      active = false;
    };
  }, [itineraryId, version]);

  async function act(id: string, action: () => Promise<void>) {
    setBusy(id);
    setErrors([]);
    try {
      await action();
    } catch (e) {
      setErrors(e instanceof ApiError ? e.messages : ["Something went wrong. Please try again."]);
    } finally {
      setBusy(null);
    }
  }

  if (items === null) return <p className="text-sm text-muted">Loading your bookings…</p>;
  if (items.length === 0)
    return (
      <p className="text-sm text-muted">
        No confirmed bookings yet. Book a{" "}
        <Link href="/flights" className="text-accent-ink hover:underline">
          flight
        </Link>{" "}
        or a{" "}
        <Link href="/hotels" className="text-accent-ink hover:underline">
          stay
        </Link>{" "}
        and link it here: its price joins the budget.
      </p>
    );

  return (
    <div className="space-y-3">
      <ErrorList messages={errors} />
      <ul className="space-y-3">
        {items.map((b) => {
          const day = choice[b.id] ?? b.suggestedDayId ?? days[0]?.id ?? "";
          return (
            <li key={b.id} className="rounded-xl border border-line p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    <span aria-hidden>{b.type === "hotel" ? "🏨 " : "✈ "}</span>
                    {b.title}
                  </p>
                  <p className="text-xs text-muted">
                    {b.date ? shortDate(b.date) : "—"} · {money(b.amount, b.currency)}
                    {b.reference ? ` · ${b.reference}` : ""}
                  </p>
                </div>
                {b.linked && <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">Linked</span>}
              </div>
              <div className="mt-2 flex items-center gap-2">
                {b.linked ? (
                  <button type="button" disabled={busy === b.id} onClick={() => act(b.id, () => save(`/bookings/${b.id}`, "DELETE"))} className="text-xs font-medium text-muted hover:text-danger hover:underline disabled:opacity-50">
                    {busy === b.id ? "Unlinking…" : "Unlink"}
                  </button>
                ) : days.length === 0 ? (
                  <span className="text-xs text-muted">Add a day first.</span>
                ) : (
                  <>
                    <label className="sr-only" htmlFor={`day-${b.id}`}>
                      Day for {b.title}
                    </label>
                    <select id={`day-${b.id}`} value={day} onChange={(e) => setChoice({ ...choice, [b.id]: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink">
                      {days.map((d) => (
                        <option key={d.id} value={d.id}>
                          Day {d.dayNumber} · {shortDate(d.date)}
                          {d.id === b.suggestedDayId ? " (matches)" : ""}
                        </option>
                      ))}
                    </select>
                    <button type="button" disabled={busy === b.id} onClick={() => act(b.id, () => save("/bookings", "POST", { bookingId: b.id, dayId: day }))} className="rounded-full bg-brand px-3 py-1.5 text-xs font-medium text-on-brand hover:bg-brand-strong disabled:opacity-50">
                      {busy === b.id ? "Adding…" : "Add"}
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
