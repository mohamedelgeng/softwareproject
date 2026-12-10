"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { refreshPublicItinerary } from "@/app/explore/actions";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Combobox } from "@/components/search/combobox";
import { api, ApiError } from "@/lib/api";
import { countryPhoto } from "@/lib/destinations";
import type { Itinerary } from "@/lib/itineraries";

export type CountryOption = { code: string; name: string };
type Field = "title" | "countryCodes" | "startDate";
type Errors = Partial<Record<Field, string[]>> & { general: string[] };
const FIELDS: Field[] = ["title", "countryCodes", "startDate"];

/** Countries as removable chips plus a type-ahead box to add more (ITN-01: one or more). */
function CountryPicker({ countries, value, onChange, errors }: { countries: CountryOption[]; value: string[]; onChange: (codes: string[]) => void; errors?: string[] }) {
  // Remount the box after each pick so it clears, ready for the next country.
  const [round, setRound] = useState(0);
  const name = new Map(countries.map((c) => [c.code, c.name]));
  const options = countries
    .filter((c) => !value.includes(c.code))
    .map((c) => ({ value: c.code, title: c.name, tag: c.code, display: c.name, keywords: [c.code], image: countryPhoto(c.code)?.thumb }));
  return (
    <div className="space-y-2">
      <Combobox
        key={round}
        label="Countries"
        options={options}
        value=""
        placeholder={value.length ? "Add another country" : "Type a country"}
        emptyText="No country matches"
        errors={errors}
        onChange={(code) => {
          onChange([...value, code]);
          setRound((r) => r + 1);
        }}
      />
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen countries">
          {value.map((code) => (
            <li key={code} className="flex items-center gap-1 rounded-full border border-accent/40 bg-accent-soft py-1 pl-3 pr-1 text-sm text-ink">
              {name.get(code) ?? code}
              <button
                type="button"
                onClick={() => onChange(value.filter((c) => c !== code))}
                aria-label={`Remove ${name.get(code) ?? code}`}
                className="rounded-full p-1 text-muted hover:bg-surface hover:text-ink"
              >
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden>
                  <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * ITN-01: create an itinerary (title, countries, start date) or edit those details. New
 * itineraries are private; the editor opens straight after creating one.
 */
export function DetailsForm({
  countries,
  itinerary,
  onDone,
}: {
  countries: CountryOption[];
  itinerary?: Pick<Itinerary, "_id" | "title" | "countryCodes" | "startDate" | "visibility">;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: itinerary?.title ?? "",
    countryCodes: itinerary?.countryCodes ?? [],
    startDate: itinerary?.startDate.slice(0, 10) ?? "",
  });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = { general: [] };
    if (!form.title.trim()) found.title = ["Give your itinerary a title."];
    else if (form.title.trim().length > 100) found.title = ["Use at most 100 characters."];
    if (!form.countryCodes.length) found.countryCodes = ["Choose at least one country."];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) found.startDate = ["Choose a start date."];
    setErrors(found);
    if (FIELDS.some((f) => found[f])) return;

    setSaving(true);
    const body = { title: form.title.trim(), countryCodes: form.countryCodes, startDate: form.startDate };
    try {
      if (itinerary) {
        await api(`/itineraries/${itinerary._id}`, { method: "PATCH", body });
        if (itinerary.visibility === "public") await refreshPublicItinerary(itinerary._id);
        router.refresh();
        onDone?.();
      } else {
        const created = await api<{ _id: string }>("/itineraries", { method: "POST", body });
        router.push(`/itineraries/${created._id}`);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped: Errors = { general: error.general(FIELDS) };
        for (const f of FIELDS) if (error.forField(f).length) mapped[f] = error.forField(f);
        setErrors(mapped);
      } else setErrors({ general: ["Could not save the itinerary. Please try again."] });
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <ErrorList messages={errors.general} />
      <TextField
        label="Title"
        value={form.title}
        maxLength={100}
        placeholder="e.g. Ten days between Cairo and Dubai"
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        errors={errors.title}
        hint={`${form.title.length}/100`}
      />
      <CountryPicker countries={countries} value={form.countryCodes} onChange={(countryCodes) => setForm({ ...form, countryCodes })} errors={errors.countryCodes} />
      <TextField
        label="Start date"
        type="date"
        value={form.startDate}
        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
        errors={errors.startDate}
        hint="Each day's date follows from this."
      />
      <div className="flex justify-end gap-2 pt-1">
        {onDone && (
          <Button type="button" variant="secondary" onClick={onDone} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={saving}>
          {itinerary ? "Save details" : "Create itinerary"}
        </Button>
      </div>
    </form>
  );
}
