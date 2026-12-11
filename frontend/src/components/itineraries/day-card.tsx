"use client";

import { useState } from "react";
import Image from "next/image";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SelectField, TextAreaField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Combobox } from "@/components/search/combobox";
import { ApiError } from "@/lib/api";
import { money, PLATFORM_CURRENCY, shortDate } from "@/lib/format";
import { byTime, CATEGORY_LABEL, formatSubtotals, weekday, type Activity, type BudgetEntry, type Day, type Transport } from "@/lib/itineraries";
import { useCityName, useEditor } from "./editor-context";
import { ActivityForm, BudgetForm, TransportForm } from "./item-forms";

type Editing =
  | { kind: "day" }
  | { kind: "activity"; item?: Activity }
  | { kind: "budget"; item?: BudgetEntry }
  | { kind: "transport"; item?: Transport }
  | null;

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded-full p-2 text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
const Pencil = () => <path d="M13.5 3.5l3 3L7 16H4v-3z" />;
const Trash = () => <path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10" />;

/** ITN-05: edit a day's city, notes and position. */
function DayForm({ day, onDone }: { day: Day; onDone: () => void }) {
  const { save, cityOptions, dayCount } = useEditor();
  const [form, setForm] = useState({ cityCode: day.cityCode, notes: day.notes, position: day.dayNumber });
  const [errors, setErrors] = useState<string[]>([]);
  const [cityError, setCityError] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors([]);
    if (!form.cityCode) return setCityError(["Every day needs a city."]);
    setCityError([]);
    setSaving(true);
    try {
      if (form.cityCode !== day.cityCode || form.notes !== day.notes) await save(`/days/${day._id}`, "PATCH", { cityCode: form.cityCode, notes: form.notes });
      if (form.position !== day.dayNumber) await save(`/days/${day._id}/move`, "PATCH", { position: form.position });
      onDone();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not save the day. Please try again."]);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors} />
      <Combobox
        label="City"
        options={cityOptions}
        value={form.cityCode}
        onChange={(cityCode) => {
          setForm({ ...form, cityCode });
          setCityError([]);
        }}
        errors={cityError}
        placeholder="City"
        emptyText="No city matches"
      />
      <TextAreaField label="Notes" rows={4} maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      <SelectField label="Position" value={form.position} onChange={(e) => setForm({ ...form, position: Number(e.target.value) })} hint="Days are renumbered and their dates follow the new order.">
        {Array.from({ length: dayCount }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            Day {n}
          </option>
        ))}
      </SelectField>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          Save day
        </Button>
      </div>
    </form>
  );
}

/** ITN-27: marks a cost that comes from a confirmed booking. */
function BookedBadge() {
  return <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">Booked</span>;
}

function SectionHeading({ title, onAdd, addLabel }: { title: string; onAdd: () => void; addLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h4 className="text-xs font-medium uppercase tracking-[0.16em] text-muted">{title}</h4>
      <button type="button" onClick={onAdd} className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-soft">
        + {addLabel}
      </button>
    </div>
  );
}

/** One itinerary day with its activities (ITN-10), budget entries (ITN-14) and transport (ITN-16). */
export function DayCard({ day, previousCity }: { day: Day; previousCity: string | null }) {
  const { save, dayCount, refreshing } = useEditor();
  const cityName = useCityName();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<{ path: string; title: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string[]>([]);
  const close = () => setEditing(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError([]);
    try {
      await action();
      setDeleting(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.messages : ["Something went wrong. Please try again."]);
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  }

  const move = (position: number) => void run(() => save(`/days/${day._id}/move`, "PATCH", { position }));
  const activities = byTime(day.activities);
  const empty = !day.activities.length && !day.budgets.length && !day.transports.length;

  return (
    <article id={`day-${day.dayNumber}`} className="scroll-mt-24 rounded-2xl border border-line bg-surface shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full border border-accent/50 bg-accent-soft text-accent-ink">
            <span className="text-[0.6rem] uppercase leading-none tracking-wider">Day</span>
            <span className="font-display text-lg font-semibold leading-none">{day.dayNumber}</span>
          </span>
          <div>
            <h3 className="font-display text-xl font-semibold tracking-tight text-ink">{cityName(day.cityCode)}</h3>
            <p className="text-sm text-muted">
              {weekday(day.date)}, {shortDate(day.date)}
            </p>
          </div>
        </div>
        <div className="flex items-center">
          <IconButton label="Move day up" onClick={() => move(day.dayNumber - 1)} disabled={day.dayNumber === 1 || busy || refreshing}>
            <path d="M10 15V5M5 10l5-5 5 5" />
          </IconButton>
          <IconButton label="Move day down" onClick={() => move(day.dayNumber + 1)} disabled={day.dayNumber === dayCount || busy || refreshing}>
            <path d="M10 5v10M5 10l5 5 5-5" />
          </IconButton>
          <IconButton label="Edit day" onClick={() => setEditing({ kind: "day" })}>
            <Pencil />
          </IconButton>
          <IconButton
            label="Delete day"
            onClick={() =>
              setDeleting({
                path: `/days/${day._id}`,
                title: `Delete day ${day.dayNumber}?`,
                body: "Its activities, budget entries and transport are deleted too. Later days move up and their dates change.",
              })
            }
          >
            <Trash />
          </IconButton>
        </div>
      </header>

      <div className="space-y-6 px-5 py-5 sm:px-6">
        <ErrorList messages={error} />
        {day.notes && <p className="whitespace-pre-line border-l-2 border-accent/60 pl-4 text-sm italic text-muted">{day.notes}</p>}

        <section className="space-y-3">
          <SectionHeading title="Activities" addLabel="Activity" onAdd={() => setEditing({ kind: "activity" })} />
          {activities.length > 0 && (
            <ol className="space-y-3">
              {activities.map((a) => (
                <li key={a._id} className="group flex gap-4 rounded-xl border border-transparent p-2 -mx-2 transition-colors hover:border-line hover:bg-page/50">
                  <span className="w-12 shrink-0 pt-0.5 font-mono text-sm text-accent-ink">{a.time ?? "—"}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-medium text-ink">{a.name}</p>
                      {a.cost != null && <p className="text-sm text-muted">{money(a.cost, a.currency ?? PLATFORM_CURRENCY)}</p>}
                    </div>
                    {a.description && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{a.description}</p>}
                    {a.images.length > 0 && (
                      <ul className="mt-2 flex gap-2">
                        {a.images.map((src) => (
                          <li key={src} className="relative h-16 w-16 overflow-hidden rounded-lg border border-line">
                            <Image src={src} alt={`${a.name} photo`} fill unoptimized sizes="64px" className="object-cover" />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex shrink-0 items-start opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                    <IconButton label={`Edit ${a.name}`} onClick={() => setEditing({ kind: "activity", item: a })}>
                      <Pencil />
                    </IconButton>
                    <IconButton label={`Delete ${a.name}`} onClick={() => setDeleting({ path: `/days/${day._id}/activities/${a._id}`, title: `Delete “${a.name}”?`, body: "The activity and its images are removed from this day." })}>
                      <Trash />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="space-y-3">
          <SectionHeading title="Budget" addLabel="Entry" onAdd={() => setEditing({ kind: "budget" })} />
          {day.budgets.length > 0 && (
            <ul className="divide-y divide-line">
              {day.budgets.map((b) => (
                <li key={b._id} className="group flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 sm:flex-nowrap">
                  <span className="w-full shrink-0 text-xs uppercase tracking-wider text-accent-ink sm:w-32">{CATEGORY_LABEL[b.category]}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{b.description}</span>
                  {b.bookingId && <BookedBadge />}
                  <span className="text-sm tabular-nums text-ink">{money(b.amount, b.currency)}</span>
                  <span className="flex opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                    {b.bookingId ? (
                      <IconButton label={`Unlink ${b.description}`} onClick={() => setDeleting({ path: `/bookings/${b.bookingId}`, title: "Unlink this booking?", body: "Its cost leaves this itinerary's budget. The booking itself is not changed or cancelled." })}>
                        <Trash />
                      </IconButton>
                    ) : (
                      <>
                        <IconButton label={`Edit ${b.description}`} onClick={() => setEditing({ kind: "budget", item: b })}>
                          <Pencil />
                        </IconButton>
                        <IconButton label={`Delete ${b.description}`} onClick={() => setDeleting({ path: `/days/${day._id}/budgets/${b._id}`, title: "Delete this budget entry?", body: `${b.description} · ${money(b.amount, b.currency)}` })}>
                          <Trash />
                        </IconButton>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <SectionHeading title="Transport between cities" addLabel="Transport" onAdd={() => setEditing({ kind: "transport" })} />
          {day.transports.length > 0 && (
            <ul className="divide-y divide-line">
              {day.transports.map((t) => (
                <li key={t._id} className="group flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 sm:flex-nowrap">
                  <span className="w-full shrink-0 text-xs uppercase tracking-wider text-accent-ink sm:w-32">{t.mode}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    {cityName(t.fromCityCode)} → {cityName(t.toCityCode)}
                  </span>
                  {t.bookingId && <BookedBadge />}
                  <span className="text-sm tabular-nums text-ink">{money(t.amount, t.currency)}</span>
                  <span className="flex opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                    {t.bookingId ? (
                      <IconButton label={`Unlink ${t.mode}`} onClick={() => setDeleting({ path: `/bookings/${t.bookingId}`, title: "Unlink this booking?", body: "Its cost leaves this itinerary's budget. The booking itself is not changed or cancelled." })}>
                        <Trash />
                      </IconButton>
                    ) : (
                      <>
                        <IconButton label={`Edit ${t.mode} transport`} onClick={() => setEditing({ kind: "transport", item: t })}>
                          <Pencil />
                        </IconButton>
                        <IconButton label={`Delete ${t.mode} transport`} onClick={() => setDeleting({ path: `/days/${day._id}/transports/${t._id}`, title: "Delete this transport entry?", body: `${t.mode}, ${cityName(t.fromCityCode)} → ${cityName(t.toCityCode)}` })}>
                          <Trash />
                        </IconButton>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-b-2xl border-t border-line bg-surface-2/60 px-5 py-3 text-sm sm:px-6">
        <span className="text-muted">{empty ? "Nothing planned yet" : "Day total"}</span>
        <span className="font-medium tabular-nums text-ink">{formatSubtotals(day.budgetSubtotalByCurrency)}</span>
      </footer>

      <Modal open={editing?.kind === "day"} title={`Day ${day.dayNumber}`} description={`${weekday(day.date)}, ${shortDate(day.date)}`} onClose={close}>
        <DayForm day={day} onDone={close} />
      </Modal>
      <Modal open={editing?.kind === "activity"} title={editing?.kind === "activity" && editing.item ? "Edit activity" : "Add an activity"} description={`Day ${day.dayNumber} in ${cityName(day.cityCode)}`} onClose={close} wide>
        {editing?.kind === "activity" && <ActivityForm dayId={day._id} cityCode={day.cityCode} activity={editing.item} onDone={close} />}
      </Modal>
      <Modal open={editing?.kind === "budget"} title={editing?.kind === "budget" && editing.item ? "Edit budget entry" : "Add a budget entry"} description={`Day ${day.dayNumber} in ${cityName(day.cityCode)}`} onClose={close}>
        {editing?.kind === "budget" && <BudgetForm dayId={day._id} cityCode={day.cityCode} entry={editing.item} onDone={close} />}
      </Modal>
      <Modal open={editing?.kind === "transport"} title={editing?.kind === "transport" && editing.item ? "Edit transport" : "Add transport"} description="Travel between cities, counted under Transport." onClose={close}>
        {editing?.kind === "transport" && (
          <TransportForm dayId={day._id} defaults={{ from: previousCity && previousCity !== day.cityCode ? previousCity : day.cityCode, to: day.cityCode }} transport={editing.item} onDone={close} />
        )}
      </Modal>
      <ConfirmDialog open={deleting !== null} title={deleting?.title ?? ""} confirmLabel="Delete" loading={busy} onCancel={() => setDeleting(null)} onConfirm={() => deleting && void run(() => save(deleting.path, "DELETE"))}>
        {deleting?.body}
      </ConfirmDialog>
    </article>
  );
}
