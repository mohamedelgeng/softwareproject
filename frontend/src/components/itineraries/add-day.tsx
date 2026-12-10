"use client";

import { useState } from "react";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Combobox } from "@/components/search/combobox";
import { ApiError } from "@/lib/api";
import { MAX_DAYS } from "@/lib/itineraries";
import { useEditor } from "./editor-context";

/**
 * ITN-05: add days in a city (one or several at once, up to the 60-day limit). The city
 * starts as the last day's city, since trips usually stay a few nights in one place.
 */
export function AddDay({ lastCity }: { lastCity: string | null }) {
  const { save, cityOptions, dayCount } = useEditor();
  const [cityCode, setCityCode] = useState(lastCity ?? "");
  const [count, setCount] = useState(1);
  const [errors, setErrors] = useState<string[]>([]);
  const [cityError, setCityError] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const left = MAX_DAYS - dayCount;

  if (left <= 0) {
    return <p className="rounded-2xl border border-dashed border-line px-6 py-5 text-center text-sm text-muted">This itinerary has the maximum of {MAX_DAYS} days.</p>;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors([]);
    if (!cityCode) return setCityError(["Choose the city for the new day."]);
    setCityError([]);
    setSaving(true);
    try {
      for (let i = 0; i < Math.min(count, left); i++) await save("/days", "POST", { cityCode });
      setCount(1);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not add the day. Please try again."]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl border border-dashed border-accent/50 bg-accent-soft/40 p-5 sm:p-6">
      <p className="font-display text-lg font-semibold text-ink">{dayCount ? "Add more days" : "Add your first day"}</p>
      <p className="mt-1 text-sm text-muted">Days follow on from the start date; consecutive days in one city are grouped together.</p>
      <div className="mt-4 space-y-3">
        <ErrorList messages={errors} />
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-start">
          <Combobox
            label="City"
            options={cityOptions}
            value={cityCode}
            onChange={(code) => {
              setCityCode(code);
              setCityError([]);
            }}
            errors={cityError}
            placeholder="Where will you be?"
            emptyText="No city matches"
          />
          <SelectField label="Days" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {Array.from({ length: Math.min(7, left) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "day" : "days"}
              </option>
            ))}
          </SelectField>
          <Button type="submit" loading={saving} className="sm:mt-6">
            Add
          </Button>
        </div>
      </div>
    </form>
  );
}
