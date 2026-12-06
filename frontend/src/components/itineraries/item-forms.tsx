"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { Combobox } from "@/components/search/combobox";
import { ApiError, imageProblems, MAX_IMAGES, uploadImages } from "@/lib/api";
import { BUDGET_CATEGORIES, CATEGORY_LABEL, type Activity, type BudgetCategory, type BudgetEntry, type Transport } from "@/lib/itineraries";
import { useEditor } from "./editor-context";

type Errors = Record<string, string[] | undefined> & { general: string[] };

/** "12.5" -> 12.5; null when empty; NaN when not a valid non-negative amount with at most two decimals. */
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : Number.NaN;
}

function apiErrors(error: unknown, fields: string[], fallback: string): Errors {
  if (!(error instanceof ApiError)) return { general: [fallback] };
  const mapped: Errors = { general: error.general(fields) };
  for (const f of fields) if (error.forField(f).length) mapped[f] = error.forField(f);
  return mapped;
}

function CurrencySelect({ value, onChange, errors }: { value: string; onChange: (v: string) => void; errors?: string[] }) {
  const { currencies } = useEditor();
  return (
    <SelectField label="Currency" value={value} onChange={(e) => onChange(e.target.value)} errors={errors}>
      {currencies.map((c) => (
        <option key={c.code} value={c.code}>
          {c.code} · {c.name}
        </option>
      ))}
    </SelectField>
  );
}

function FormActions({ saving, onCancel, label }: { saving: boolean; onCancel: () => void; label: string }) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" loading={saving}>
        {label}
      </Button>
    </div>
  );
}

/** ITN-10, ITN-12: an activity with optional time, cost and up to five images. */
export function ActivityForm({ dayId, cityCode, activity, onDone }: { dayId: string; cityCode: string; activity?: Activity; onDone: () => void }) {
  const { save, ideas, cities } = useEditor();
  const localCurrency = cities.find((c) => c.code === cityCode)?.currency ?? "USD";
  const [form, setForm] = useState({
    name: activity?.name ?? "",
    time: activity?.time ?? "",
    description: activity?.description ?? "",
    cost: activity?.cost != null ? String(activity.cost) : "",
    currency: activity?.currency ?? localCurrency,
    images: activity?.images ?? [],
  });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const suggestions = activity ? [] : (ideas[cityCode] ?? []).slice(0, 6);

  async function addImages(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (fileInput.current) fileInput.current.value = "";
    if (!files.length) return;
    const problems = imageProblems(files, form.images.length);
    if (problems.length) return setErrors({ ...errors, images: problems });
    setUploading(true);
    setErrors({ ...errors, images: undefined });
    try {
      const urls = await uploadImages(files);
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
    } catch (error) {
      setErrors({ ...errors, images: error instanceof ApiError ? error.messages : ["The images could not be uploaded."] });
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const cost = parseAmount(form.cost);
    const found: Errors = { general: [] };
    if (!form.name.trim()) found.name = ["Give the activity a name."];
    else if (form.name.trim().length > 100) found.name = ["Use at most 100 characters."];
    if (Number.isNaN(cost)) found.cost = ["Enter a non-negative amount, e.g. 25 or 12.50."];
    if (form.description.length > 2000) found.description = ["Use at most 2000 characters."];
    setErrors(found);
    if (Object.keys(found).some((k) => k !== "general" && found[k])) return;

    setSaving(true);
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      ...(form.time ? { time: form.time } : {}),
      ...(cost != null ? { cost, currency: form.currency } : {}),
      images: form.images,
    };
    try {
      if (activity) {
        // Clearing the time or cost on an existing activity sends null so it is removed.
        await save(`/days/${dayId}/activities/${activity._id}`, "PATCH", { ...body, time: form.time || null, cost, currency: cost != null ? form.currency : null });
      } else await save(`/days/${dayId}/activities`, "POST", body);
      onDone();
    } catch (error) {
      setErrors(apiErrors(error, ["name", "description", "time", "cost", "currency", "images"], "Could not save the activity. Please try again."));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      {suggestions.length > 0 && !form.name && (
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted">Ideas nearby</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => setForm({ ...form, name: s.slice(0, 100) })} className="rounded-full border border-accent/40 bg-accent-soft px-3 py-1 text-sm text-ink transition-colors hover:border-accent">
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <TextField label="Activity" value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} errors={errors.name} placeholder="e.g. Sunset felucca ride" />
        <TextField label="Time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} errors={errors.time} hint="Optional" />
      </div>
      <TextAreaField label="Description" rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} errors={errors.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Cost" inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} errors={errors.cost} hint="Optional; counted under Activities." />
        <CurrencySelect value={form.currency} onChange={(currency) => setForm({ ...form, currency })} errors={errors.currency} />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted">Images</p>
        {form.images.length > 0 && (
          <ul className="grid grid-cols-5 gap-2">
            {form.images.map((src) => (
              <li key={src} className="group relative aspect-square overflow-hidden rounded-lg border border-line">
                <Image src={src} alt="" fill unoptimized sizes="96px" className="object-cover" />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, images: form.images.filter((i) => i !== src) })}
                  aria-label="Remove image"
                  className="absolute right-1 top-1 rounded-full bg-hero/80 p-1 text-white opacity-90 hover:opacity-100"
                >
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden>
                    <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <input ref={fileInput} type="file" accept="image/jpeg,image/png" multiple className="sr-only" id={`img-${dayId}-${activity?._id ?? "new"}`} onChange={(e) => void addImages(e.target.files)} />
        {form.images.length < MAX_IMAGES && (
          <label htmlFor={`img-${dayId}-${activity?._id ?? "new"}`} className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted transition-colors hover:border-accent hover:text-ink">
            {uploading ? "Uploading…" : `Add images (JPG or PNG, up to 5 MB, ${MAX_IMAGES - form.images.length} left)`}
          </label>
        )}
        {errors.images?.map((m) => (
          <p key={m} className="text-xs text-danger">
            {m}
          </p>
        ))}
      </div>
      <FormActions saving={saving || uploading} onCancel={onDone} label={activity ? "Save activity" : "Add activity"} />
    </form>
  );
}

/** ITN-14: a non-negative budget entry in a category and currency. */
export function BudgetForm({ dayId, cityCode, entry, onDone }: { dayId: string; cityCode: string; entry?: BudgetEntry; onDone: () => void }) {
  const { save, cities } = useEditor();
  const [form, setForm] = useState({
    category: (entry?.category ?? "food") as BudgetCategory,
    description: entry?.description ?? "",
    amount: entry ? String(entry.amount) : "",
    currency: entry?.currency ?? cities.find((c) => c.code === cityCode)?.currency ?? "USD",
  });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const amount = parseAmount(form.amount);
    const found: Errors = { general: [] };
    if (!form.description.trim()) found.description = ["Describe the expense, e.g. Dinner."];
    else if (form.description.trim().length > 100) found.description = ["Use at most 100 characters."];
    if (amount == null || Number.isNaN(amount)) found.amount = ["Enter a non-negative amount, e.g. 40 or 12.50."];
    setErrors(found);
    if (Object.keys(found).some((k) => k !== "general" && found[k])) return;

    setSaving(true);
    const body = { category: form.category, description: form.description.trim(), amount, currency: form.currency };
    try {
      if (entry) await save(`/days/${dayId}/budgets/${entry._id}`, "PATCH", body);
      else await save(`/days/${dayId}/budgets`, "POST", body);
      onDone();
    } catch (error) {
      setErrors(apiErrors(error, ["category", "description", "amount", "currency"], "Could not save the budget entry. Please try again."));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      <fieldset>
        <legend className="text-xs font-medium uppercase tracking-[0.12em] text-muted">Category</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BUDGET_CATEGORIES.map((c) => (
            <label
              key={c}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm transition-colors ${form.category === c ? "border-accent bg-accent-soft font-medium text-ink" : "border-line text-muted hover:border-accent/60"}`}
            >
              <input type="radio" name="category" value={c} checked={form.category === c} onChange={() => setForm({ ...form, category: c })} className="sr-only" />
              {CATEGORY_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <TextField
        label="Description"
        value={form.description}
        maxLength={100}
        onChange={(e) => setForm({ ...form, description: e.target.value })}
        errors={errors.description}
        placeholder={form.category === "transport" ? "e.g. Taxis around the city" : form.category === "accommodation" ? "e.g. Hotel night" : "e.g. Dinner by the Nile"}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} errors={errors.amount} />
        <CurrencySelect value={form.currency} onChange={(currency) => setForm({ ...form, currency })} errors={errors.currency} />
      </div>
      <FormActions saving={saving} onCancel={onDone} label={entry ? "Save entry" : "Add entry"} />
    </form>
  );
}

/** ITN-16: an intercity transport cost (mode, from, to, amount, currency) on a day. */
export function TransportForm({ dayId, defaults, transport, onDone }: { dayId: string; defaults: { from: string; to: string }; transport?: Transport; onDone: () => void }) {
  const { save, cityOptions, cities } = useEditor();
  const [form, setForm] = useState({
    mode: transport?.mode ?? "",
    from: transport?.fromCityCode ?? defaults.from,
    to: transport?.toCityCode ?? defaults.to,
    amount: transport ? String(transport.amount) : "",
    currency: transport?.currency ?? cities.find((c) => c.code === (transport?.fromCityCode ?? defaults.from))?.currency ?? "USD",
  });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const amount = parseAmount(form.amount);
    const found: Errors = { general: [] };
    if (!form.mode.trim()) found.mode = ["Say how you travel, e.g. Train."];
    else if (form.mode.trim().length > 80) found.mode = ["Use at most 80 characters."];
    if (!form.from) found.fromCityCode = ["Choose where you leave from."];
    if (!form.to) found.toCityCode = ["Choose where you arrive."];
    if (amount == null || Number.isNaN(amount)) found.amount = ["Enter a non-negative amount, e.g. 40 or 12.50."];
    setErrors(found);
    if (Object.keys(found).some((k) => k !== "general" && found[k])) return;

    setSaving(true);
    const body = { mode: form.mode.trim(), fromCityCode: form.from, toCityCode: form.to, amount, currency: form.currency };
    try {
      if (transport) await save(`/days/${dayId}/transports/${transport._id}`, "PATCH", body);
      else await save(`/days/${dayId}/transports`, "POST", body);
      onDone();
    } catch (error) {
      setErrors(apiErrors(error, ["mode", "fromCityCode", "toCityCode", "amount", "currency"], "Could not save the transport entry. Please try again."));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      <TextField label="Mode" value={form.mode} maxLength={80} list="transport-modes" onChange={(e) => setForm({ ...form, mode: e.target.value })} errors={errors.mode} placeholder="Flight, train, bus, car…" />
      <datalist id="transport-modes">
        {["Flight", "Train", "Bus", "Car", "Ferry", "Taxi"].map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <div className="grid gap-4 sm:grid-cols-2">
        <Combobox label="From" options={cityOptions} value={form.from} onChange={(from) => setForm({ ...form, from })} errors={errors.fromCityCode} placeholder="City" emptyText="No city matches" />
        <Combobox label="To" options={cityOptions} value={form.to} onChange={(to) => setForm({ ...form, to })} errors={errors.toCityCode} placeholder="City" emptyText="No city matches" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} errors={errors.amount} />
        <CurrencySelect value={form.currency} onChange={(currency) => setForm({ ...form, currency })} errors={errors.currency} />
      </div>
      <FormActions saving={saving} onCancel={onDone} label={transport ? "Save transport" : "Add transport"} />
    </form>
  );
}
