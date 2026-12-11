"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Combobox, type ComboOption } from "@/components/search/combobox";
import { RecentSearches, rememberSearch } from "@/components/search/recent-searches";
import { nightsBetween } from "@/lib/hotels";
import { shortDate, today } from "@/lib/format";
import { startNavigation } from "@/components/layout/navigation-progress";

export type HotelSearchValues = {
  dest: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  rooms: number;
  minPrice: string;
  maxPrice: string;
  minRating: string;
  sort: string;
};

export const EMPTY_HOTEL_SEARCH: HotelSearchValues = { dest: "", checkIn: "", checkOut: "", guests: 2, rooms: 1, minPrice: "", maxPrice: "", minRating: "", sort: "" };
export const RECENT_HOTELS_KEY = "tp.recent.hotels";

type Errors = Partial<Record<keyof HotelSearchValues, string[]>>;

/**
 * HTL-11, HTL-12: destination (city or country), dates, guests and rooms; price per night,
 * minimum rating and sorting. Runs on the server from the URL; `compact` hides the filters.
 */
export function HotelSearchForm({ destinations, initial = EMPTY_HOTEL_SEARCH, compact = false }: { destinations: ComboOption[]; initial?: HotelSearchValues; compact?: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const set = <K extends keyof HotelSearchValues>(key: K, value: HotelSearchValues[K]) => setV((current) => ({ ...current, [key]: value }));
  const nights = v.checkIn && v.checkOut && v.checkOut > v.checkIn ? nightsBetween(v.checkIn, v.checkOut) : 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (!v.dest) found.dest = ["Choose a city or country."];
    if (!v.checkIn) found.checkIn = ["Choose a check-in date."];
    else if (v.checkIn < today()) found.checkIn = ["Check-in cannot be in the past."];
    if (!v.checkOut) found.checkOut = ["Choose a check-out date."];
    else if (v.checkIn && v.checkOut <= v.checkIn) found.checkOut = ["Check-out must be after check-in."];
    if (v.rooms > v.guests) found.rooms = ["Each room needs at least one guest."];
    if (v.minPrice && v.maxPrice && Number(v.minPrice) > Number(v.maxPrice)) found.maxPrice = ["The maximum price must not be below the minimum."];
    setErrors(found);
    if (Object.keys(found).length) return;

    const query = new URLSearchParams({ dest: v.dest, checkIn: v.checkIn, checkOut: v.checkOut, guests: String(v.guests), rooms: String(v.rooms) });
    for (const key of ["minPrice", "maxPrice", "minRating", "sort"] as const) if (v[key]) query.set(key, v[key]);
    const href = `/hotels?${query.toString()}`;
    rememberSearch(RECENT_HOTELS_KEY, {
      href,
      title: destinations.find((d) => d.value === v.dest)?.display ?? "Hotels",
      detail: `${shortDate(v.checkIn)} – ${shortDate(v.checkOut)} · ${v.guests} guest${v.guests === 1 ? "" : "s"}`,
    });
    setSubmitting(true);
    startNavigation(href);
    router.push(href);
    setTimeout(() => setSubmitting(false), 800);
  }

  const numbers = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => i + from).map((n) => (
      <option key={n} value={n}>
        {n}
      </option>
    ));

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr_0.7fr_0.7fr] lg:items-start">
        <Combobox label="Destination" options={destinations} value={v.dest} onChange={(value) => set("dest", value)} errors={errors.dest} placeholder="City or country" emptyText="No destination matches" />
        <TextField label="Check-in" type="date" min={today()} value={v.checkIn} onChange={(e) => set("checkIn", e.target.value)} errors={errors.checkIn} />
        <TextField
          label="Check-out"
          type="date"
          min={v.checkIn || today()}
          value={v.checkOut}
          onChange={(e) => set("checkOut", e.target.value)}
          errors={errors.checkOut}
          hint={nights ? `${nights} night${nights === 1 ? "" : "s"}` : undefined}
        />
        <SelectField label="Guests" value={v.guests} onChange={(e) => set("guests", Number(e.target.value))}>
          {numbers(1, 20)}
        </SelectField>
        <SelectField label="Rooms" value={v.rooms} onChange={(e) => set("rooms", Number(e.target.value))} errors={errors.rooms}>
          {numbers(1, 10)}
        </SelectField>
      </div>

      {!compact && (
        <details className="rounded-xl border border-line px-4 py-3" open={Boolean(initial.minPrice || initial.maxPrice || initial.minRating || initial.sort)}>
          <summary className="cursor-pointer text-sm font-medium text-ink">Filters and sorting</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <TextField label="Min per night (EGP)" type="number" min={0} value={v.minPrice} onChange={(e) => set("minPrice", e.target.value)} />
            <TextField label="Max per night (EGP)" type="number" min={0} value={v.maxPrice} onChange={(e) => set("maxPrice", e.target.value)} errors={errors.maxPrice} />
            <SelectField label="Guest rating" value={v.minRating} onChange={(e) => set("minRating", e.target.value)} hint="Unrated hotels are hidden when set.">
              <option value="">Any rating</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n === 5 ? "5 only" : `${n}+`}
                </option>
              ))}
            </SelectField>
            <SelectField label="Sort by" value={v.sort} onChange={(e) => set("sort", e.target.value)}>
              <option value="">Recommended</option>
              <option value="price">Lowest price</option>
              <option value="rating">Highest rated</option>
            </SelectField>
          </div>
        </details>
      )}

      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <RecentSearches storageKey={RECENT_HOTELS_KEY} />
        <Button type="submit" loading={submitting} className="sm:ml-auto sm:px-8">
          Search stays
        </Button>
      </div>
    </form>
  );
}
