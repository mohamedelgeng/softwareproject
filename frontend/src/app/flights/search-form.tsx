"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { AirportCombobox, type AirportOption } from "@/components/search/airport-combobox";
import { RecentSearches, rememberSearch } from "@/components/search/recent-searches";
import { CABINS } from "@/lib/flights";
import { shortDate, today } from "@/lib/format";
import { startNavigation } from "@/components/layout/navigation-progress";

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

export const EMPTY_SEARCH: SearchValues = { from: "", to: "", date: "", returnDate: "", adults: 1, children: 0, infants: 0, cabin: "", minPrice: "", maxPrice: "", sort: "" };
export const RECENT_FLIGHTS_KEY = "tp.recent.flights";

type Errors = Partial<Record<keyof SearchValues | "passengers", string[]>>;

/**
 * FLT-11, FLT-12, FLT-15: route, dates, passengers by type, cabin, price range and sort.
 * Smart touches: type-ahead airports, swap, and recent searches remembered in this browser.
 * The search runs on the server from the URL, so results can be bookmarked and shared.
 * `compact` hides the filters, for the home page.
 */
export function FlightSearchForm({ airports, initial = EMPTY_SEARCH, compact = false }: { airports: AirportOption[]; initial?: SearchValues; compact?: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [roundTrip, setRoundTrip] = useState(Boolean(initial.returnDate));
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const set = <K extends keyof SearchValues>(key: K, value: SearchValues[K]) => setV((current) => ({ ...current, [key]: value }));
  const city = (code: string) => airports.find((a) => a.code === code)?.city ?? code;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!v.from) found.from = ["Choose where you are flying from."];
    if (!v.to) found.to = ["Choose where you are flying to."];
    if (v.from && v.from === v.to) found.to = ["Choose a different destination."];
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
    const href = `/flights?${query.toString()}`;
    const travellers = v.adults + v.children + v.infants;
    rememberSearch(RECENT_FLIGHTS_KEY, {
      href,
      title: `${city(v.from)} → ${city(v.to)}`,
      detail: `${shortDate(v.date)}${roundTrip ? ` – ${shortDate(v.returnDate)}` : ""} · ${travellers} traveller${travellers === 1 ? "" : "s"}`,
    });
    setSubmitting(true);
    startNavigation(href);
    router.push(href);
    // The results render on the server; re-enable the button once navigation has started.
    setTimeout(() => setSubmitting(false), 800);
  }

  const count = (label: string, key: "adults" | "children" | "infants", min: number, hint: string) => (
    <SelectField label={label} value={v[key]} onChange={(e) => set(key, Number(e.target.value))} hint={compact ? undefined : hint}>
      {Array.from({ length: 10 - min }, (_, i) => i + min).map((n) => (
        <option key={n} value={n}>
          {n}
        </option>
      ))}
    </SelectField>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div role="radiogroup" aria-label="Trip type" className="inline-flex rounded-full border border-line bg-surface-2 p-1 text-sm">
        {[
          { label: "One way", value: false },
          { label: "Round trip", value: true },
        ].map((option) => (
          <button
            key={option.label}
            type="button"
            role="radio"
            aria-checked={roundTrip === option.value}
            onClick={() => setRoundTrip(option.value)}
            className={`rounded-full px-4 py-1.5 transition-colors ${roundTrip === option.value ? "bg-surface font-medium text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr_1fr_1fr] lg:items-start">
        <AirportCombobox label="From" options={airports} value={v.from} onChange={(code) => set("from", code)} errors={errors.from} />
        <button
          type="button"
          onClick={() => setV((c) => ({ ...c, from: c.to, to: c.from }))}
          className="mx-auto -my-2 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-accent-ink transition-transform hover:rotate-180 hover:border-accent lg:mx-0 lg:mt-7 lg:my-0"
          aria-label="Swap departure and destination"
          title="Swap"
        >
          ⇄
        </button>
        <AirportCombobox label="To" options={airports} value={v.to} onChange={(code) => set("to", code)} errors={errors.to} />
        <TextField label="Depart" type="date" min={today()} value={v.date} onChange={(e) => set("date", e.target.value)} errors={errors.date} />
        <TextField
          label="Return"
          type="date"
          min={v.date || today()}
          value={roundTrip ? v.returnDate : ""}
          disabled={!roundTrip}
          placeholder="One way"
          onChange={(e) => set("returnDate", e.target.value)}
          errors={errors.returnDate}
          className={roundTrip ? "" : "opacity-50"}
        />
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

      {!compact && (
        <details className="group rounded-xl border border-line px-4 py-3" open={Boolean(initial.cabin || initial.minPrice || initial.maxPrice || initial.sort)}>
          <summary className="cursor-pointer text-sm font-medium text-ink">Filters and sorting</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SelectField label="Cabin" value={v.cabin} onChange={(e) => set("cabin", e.target.value)}>
              <option value="">Any cabin</option>
              {CABINS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <TextField label="Min price (EGP)" type="number" min={0} value={v.minPrice} onChange={(e) => set("minPrice", e.target.value)} errors={errors.minPrice} />
            <TextField label="Max price (EGP)" type="number" min={0} value={v.maxPrice} onChange={(e) => set("maxPrice", e.target.value)} errors={errors.maxPrice} />
            <SelectField label="Sort by" value={v.sort} onChange={(e) => set("sort", e.target.value)}>
              <option value="">Departure time</option>
              <option value="price">Lowest price</option>
              <option value="duration">Shortest duration</option>
            </SelectField>
          </div>
        </details>
      )}

      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <RecentSearches storageKey={RECENT_FLIGHTS_KEY} />
        <Button type="submit" loading={submitting} className="sm:ml-auto sm:px-8">
          Search flights
        </Button>
      </div>
    </form>
  );
}
