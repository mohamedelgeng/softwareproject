"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Combobox, type ComboOption } from "@/components/search/combobox";
import { startNavigation } from "@/components/layout/navigation-progress";

type Values = { keyword: string; place: string; minDays: string; maxDays: string };

/** ITN-21 search: keyword (title, country or city), a country or city filter and a duration range. */
export function ExploreForm({ initial, places }: { initial: Values; places: ComboOption[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string[]>([]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (v.minDays && v.maxDays && Number(v.minDays) > Number(v.maxDays)) return setError(["Minimum days cannot be more than the maximum."]);
    setError([]);
    const q = new URLSearchParams();
    for (const [k, value] of Object.entries(v)) if (value.trim()) q.set(k, value.trim());
    startNavigation(`/explore${q.size ? `?${q.toString()}` : ""}`);
    router.push(`/explore${q.size ? `?${q.toString()}` : ""}`);
  };
  const dayOptions = [1, 2, 3, 4, 5, 7, 10, 14, 21, 30, 60];

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 lg:grid-cols-[1.4fr_1.2fr_0.7fr_0.7fr_auto] lg:items-start">
      <TextField label="Keyword" value={v.keyword} maxLength={100} onChange={(e) => setV({ ...v, keyword: e.target.value })} placeholder="Title, country or city" />
      <div className="space-y-1">
        <Combobox label="Country or city" options={places} value={v.place} onChange={(place) => setV({ ...v, place })} placeholder="Anywhere" emptyText="No place matches" />
        {v.place && (
          <button type="button" onClick={() => setV({ ...v, place: "" })} className="text-xs text-accent-ink hover:underline">
            Clear place
          </button>
        )}
      </div>
      <SelectField label="Min days" value={v.minDays} onChange={(e) => setV({ ...v, minDays: e.target.value })} errors={error.length ? error : undefined}>
        <option value="">Any</option>
        {dayOptions.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </SelectField>
      <SelectField label="Max days" value={v.maxDays} onChange={(e) => setV({ ...v, maxDays: e.target.value })}>
        <option value="">Any</option>
        {dayOptions.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </SelectField>
      <Button type="submit" className="lg:mt-6">
        Search
      </Button>
    </form>
  );
}
