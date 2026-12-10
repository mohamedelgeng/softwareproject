import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { HotelBadge, RatingPill, Stars } from "@/components/hotels/hotel-bits";
import { nightsBetween, type HotelResult } from "@/lib/hotels";
import { money, shortDate } from "@/lib/format";
import type { Page } from "@/lib/types";
import { getCities, getCountries, getDestinationOptions } from "@/lib/server/reference";
import { HotelSearchForm, type HotelSearchValues } from "./search-form";

export const metadata: Metadata = { title: "Find a stay", description: "Search hotels by city or country, dates, guests and rooms." };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const int = (v: string | string[] | undefined, fallback: number) => (/^\d+$/.test(str(v)) ? Number(v) : fallback);

/** HTL-11, HTL-12. Dynamic SSR: availability depends on the dates and changes with bookings. */
export default async function HotelsPage({ searchParams }: PageProps<"/hotels">) {
  const params = await searchParams;
  const values: HotelSearchValues = {
    dest: str(params.dest),
    checkIn: str(params.checkIn),
    checkOut: str(params.checkOut),
    guests: int(params.guests, 2),
    rooms: int(params.rooms, 1),
    minPrice: str(params.minPrice),
    maxPrice: str(params.maxPrice),
    minRating: str(params.minRating),
    sort: str(params.sort),
  };
  const page = int(params.page, 1);
  const [destinations, cities, countries] = await Promise.all([getDestinationOptions(), getCities(), getCountries()]);
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const countryName = new Map(countries.map((c) => [c.code, c.name]));

  let results: Page<HotelResult> | null = null;
  let errors: string[] = [];
  const [kind, code] = values.dest.split(":");
  if (code && values.checkIn && values.checkOut) {
    const query = new URLSearchParams({ checkIn: values.checkIn, checkOut: values.checkOut, guests: String(values.guests), rooms: String(values.rooms), page: String(page), limit: "10" });
    query.set(kind === "country" ? "countryCode" : "cityCode", code);
    for (const key of ["minPrice", "maxPrice", "minRating", "sort"] as const) if (values[key]) query.set(key, values[key]);
    try {
      const response = await fetch(`${BACKEND_URL}/api/hotels/search?${query.toString()}`, { cache: "no-store" });
      const data = await response.json();
      if (response.ok) results = data;
      else errors = Array.isArray(data?.message) ? data.message : [data?.message ?? "The search could not be completed."];
    } catch {
      errors = ["The hotel search is unavailable right now. Please try again shortly."];
    }
  }

  const nights = values.checkIn && values.checkOut ? nightsBetween(values.checkIn, values.checkOut) : 0;
  const stay = new URLSearchParams({ checkIn: values.checkIn, checkOut: values.checkOut, guests: String(values.guests), rooms: String(values.rooms) }).toString();
  const place = destinations.find((d) => d.value === values.dest)?.display;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Stays" title="Find your stay" description="Prices are per night in USD for the cheapest rooms that fit your party." />
      <Card>
        <HotelSearchForm destinations={destinations} initial={values} />
      </Card>

      {errors.length > 0 && (
        <Alert tone="error" title="Search problem">
          {errors.join(" ")}
        </Alert>
      )}

      {results && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">
            {place} · {shortDate(values.checkIn)} – {shortDate(values.checkOut)}{" "}
            <span className="font-sans text-sm font-normal text-muted">
              ({results.totalItems} stay{results.totalItems === 1 ? "" : "s"})
            </span>
          </h2>
          {results.items.length === 0 ? (
            <EmptyState title="No stays found" description="Try other dates, fewer rooms, a wider price range or a lower rating filter." />
          ) : (
            <ul className="space-y-4">
              {results.items.map((h, i) => {
                const bestTotal = Math.min(...h.matchingRooms.map((r) => r.totalStayPrice ?? Infinity));
                return (
                  <li key={h.id} className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-shadow hover:shadow-float sm:grid-cols-[14rem_1fr]">
                    <HotelBadge name={h.name} index={i} stars={h.starClass} cityCode={h.cityCode} />
                    <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <Stars count={h.starClass} />
                          <RatingPill rating={h.averageRating} count={h.reviewCount} />
                        </div>
                        <h3 className="font-display text-2xl font-semibold">
                          <Link href={`/hotels/${h.id}?${stay}`} className="hover:text-accent-ink">
                            {h.name}
                          </Link>
                        </h3>
                        <p className="text-sm text-muted">
                          {h.address} · {cityName.get(h.cityCode) ?? h.cityCode}, {countryName.get(h.countryCode) ?? h.countryCode}
                        </p>
                        <ul className="flex flex-wrap gap-1.5 pt-1">
                          {h.amenities.slice(0, 5).map((a) => (
                            <li key={a} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
                              {a}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex shrink-0 flex-col items-start justify-between gap-3 sm:items-end">
                        <div className="sm:text-right">
                          <p className="text-xs uppercase tracking-[0.12em] text-muted">From</p>
                          <p className="font-display text-3xl font-semibold">{money(h.cheapestQualifyingPrice)}</p>
                          <p className="text-xs text-muted">per night{Number.isFinite(bestTotal) && nights ? ` · ${money(bestTotal)} for ${nights} night${nights === 1 ? "" : "s"}` : ""}</p>
                        </div>
                        <ButtonLink href={`/hotels/${h.id}?${stay}`}>View rooms</ButtonLink>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination basePath="/hotels" params={Object.fromEntries(Object.entries(params).map(([k, v]) => [k, str(v)]))} page={results.page} totalPages={results.totalPages} />
        </section>
      )}
    </div>
  );
}
