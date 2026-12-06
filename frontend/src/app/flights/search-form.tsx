"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { CABINS, type Airport } from "@/lib/flights";
import { today } from "@/lib/format";

export type SearchValues = {
  from: string;
  to: string;
  date: string;
  returnDate: string;
  adults: number;
  children: number;
  infants: number;
  cabin: string;
  minPrice: string;
  maxPrice: string;
  sort: string;
};

type Errors = Partial<Record<keyof SearchValues | "passengers", string[]>>;

/**
 * FLT-11, FLT-12, FLT-15: route, dates, passengers by type, cabin, price range and sort.
 * The search runs on the server from the URL, so results can be bookmarked and shared.
 */
export function FlightSearchForm({ airports, initial }: { airports: Airport[]; initial: SearchValues }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [roundTrip, setRoundTrip] = useState(Boolean(initial.returnDate));
  const [errors, setErrors] = useState<Errors>({});
  const set = <K extends keyof SearchValues>(key: K, value: SearchValues[K]) => setV((current) => ({ ...current, [key]: value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!v.from) found.from = ["Choose a departure airport."];
    if (!v.to) found.to = ["Choose an arrival airport."];
    if (v.from && v.from === v.to) found.to = ["Choose a different arrival airport."];
    if (!v.date) found.date = ["Choose a departure date."];
    else if (v.date < today()) found.date = ["The departure date cannot be in the past."];
    if (roundTrip && !v.returnDate) found.returnDate = ["Choose a return date."];
    else if (roundTrip && v.returnDate < v.date) found.returnDate = ["The return date cannot be before the departure date."];
    if (v.adults < 1) found.passengers = ["Each booking needs at least one adult."];
    else if (v.infants > v.adults) found.passengers = ["There can be no more infants than adults."];
    else if (v.adults + v.children > 9) found.passengers = ["Book at most 9 seated passengers at once."];
    if (v.minPrice && v.maxPrice && Number(v.minPrice) > Number(v.maxPrice)) found.maxPrice = ["The maximum price must not be below the minimum."];
    setErrors(found);
    if (Object.keys(found).length) return;

    const query = new URLSearchParams({ from: v.from, to: v.to, date: v.date, adults: String(v.adults), children: String(v.children), infants: String(v.infants) });
    if (roundTrip) query.set("return", v.returnDate);
    for (const key of ["cabin", "minPrice", "maxPrice", "sort"] as const) if (v[key]) query.set(key, v[key]);
    router.push(`/flights?${query.toString()}`);
  }

  const airportOptions = airports.map((a) => (
    <option key={a.iataCode} value={a.iataCode}>
      {a.iataCode} · {a.name}
    </option>
  ));
  const count = (label: string, key: "adults" | "children" | "infants", min: number, hint: string) => (
    <SelectField label={label} value={v[key]} onChange={(e) => set(key, Number(e.target.value))} hint={hint}>
      {Array.from({ length: 10 - min }, (_, i) => i + min).map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </SelectField>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Trip type</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="trip" checked={!roundTrip} onChange={() => setRoundTrip(false)} className="accent-brand" /> One way
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="trip" checked={roundTrip} onChange={() => setRoundTrip(true)} className="accent-brand" /> Round trip
        </label>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField label="From" value={v.from} onChange={(e) => set("from", e.target.value)} errors={errors.from}>
          <option value="">Departure airport</option>
          {airportOptions}
        </SelectField>
        <SelectField label="To" value={v.to} onChange={(e) => set("to", e.target.value)} errors={errors.to}>
          <option value="">Arrival airport</option>
          {airportOptions}
        </SelectField>
        <TextField label="Departure date" type="date" min={today()} value={v.date} onChange={(e) => set("date", e.target.value)} errors={errors.date} />
        {roundTrip ? (
          <TextField
            label="Return date"
            type="date"
            min={v.date || today()}
            value={v.returnDate}
            onChange={(e) => set("returnDate", e.target.value)}
            errors={errors.returnDate}
          />
        ) : (
          <div />
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {count("Adults", "adults", 1, "12 years or older")}
        {count("Children", "children", 0, "2 to 11 years")}
        {count("Infants", "infants", 0, "Under 2, on an adult's lap")}
      </div>
      {errors.passengers?.map((m) => (
        <p key={m} className="text-xs text-danger">
          {m}
        </p>
      ))}

      <details className="rounded-lg border border-line px-4 py-3" open={Boolean(initial.cabin || initial.minPrice || initial.maxPrice || initial.sort)}>
        <summary className="cursor-pointer text-sm font-medium">Filters and sorting</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Cabin" value={v.cabin} onChange={(e) => set("cabin", e.target.value)}>
            <option value="">Any cabin</option>
            {CABINS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>
          <TextField label="Minimum price (USD)" type="number" min={0} value={v.minPrice} onChange={(e) => set("minPrice", e.target.value)} errors={errors.minPrice} />
          <TextField label="Maximum price (USD)" type="number" min={0} value={v.maxPrice} onChange={(e) => set("maxPrice", e.target.value)} errors={errors.maxPrice} />
          <SelectField label="Sort by" value={v.sort} onChange={(e) => set("sort", e.target.value)}>
            <option value="">Departure time</option>
            <option value="price">Lowest price</option>
            <option value="duration">Shortest duration</option>
          </SelectField>
        </div>
      </details>

      <Button type="submit">Search flights</Button>
    </form>
  );
}
