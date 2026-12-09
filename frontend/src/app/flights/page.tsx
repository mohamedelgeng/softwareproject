import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { Card, Eyebrow, PageHeader } from "@/components/ui/card";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto } from "@/lib/destinations";
import { Pagination } from "@/components/ui/pagination";
import type { OneWaySearch, RoundTripSearch } from "@/lib/flights";
import { shortDate } from "@/lib/format";
import { getAirportOptions } from "@/lib/server/reference";
import { FlightSearchForm, type SearchValues } from "./search-form";
import { OneWayResults, RoundTripResults } from "./results";

export const metadata: Metadata = { title: "Search flights", description: "Search one-way and round-trip flights by route, date, passengers and cabin." };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const int = (v: string | string[] | undefined, fallback: number) => (/^\d+$/.test(str(v)) ? Number(v) : fallback);

/**
 * Dynamic SSR (project description §9): results depend on the query and on live seat
 * availability, so they are fetched on the server for every request.
 */
export default async function FlightsPage({ searchParams }: PageProps<"/flights">) {
  const params = await searchParams;
  const values: SearchValues = {
    from: str(params.from),
    to: str(params.to),
    date: str(params.date),
    returnDate: str(params.return),
    adults: int(params.adults, 1),
    children: int(params.children, 0),
    infants: int(params.infants, 0),
    cabin: str(params.cabin),
    minPrice: str(params.minPrice),
    maxPrice: str(params.maxPrice),
    sort: str(params.sort),
  };
  const page = int(params.page, 1);
  const party = { adults: values.adults, children: values.children, infants: values.infants };
  const airports = await getAirportOptions();

  let results: OneWaySearch | RoundTripSearch | null = null;
  let errors: string[] = [];
  if (values.from && values.to && values.date) {
    const query = new URLSearchParams({
      departureAirportCode: values.from,
      arrivalAirportCode: values.to,
      departureDate: values.date,
      // Infants sit on an adult's lap, so only adults and children need seats (FLT-12).
      passengers: String(Math.max(1, values.adults + values.children)),
      page: String(page),
      limit: "10",
    });
    if (values.returnDate) query.set("returnDate", values.returnDate);
    if (values.cabin) query.set("cabin", values.cabin);
    if (values.minPrice) query.set("minPrice", values.minPrice);
    if (values.maxPrice) query.set("maxPrice", values.maxPrice);
    if (values.sort) query.set("sortBy", values.sort);
    try {
      const response = await fetch(`${BACKEND_URL}/api/flights/search?${query.toString()}`, { cache: "no-store" });
      const data = await response.json();
      if (response.ok) results = data;
      else errors = Array.isArray(data?.message) ? data.message : [data?.message ?? "The search could not be completed."];
    } catch {
      errors = ["The flight search is unavailable right now. Please try again shortly."];
    }
  }

  const pageParams = { ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, str(v)])) };
  const cityOf = (code: string) => airports.find((a) => a.code === code)?.city ?? code;
  const route = values.from && values.to ? `${cityOf(values.from)} → ${cityOf(values.to)}` : "";
  // With a destination chosen (e.g. from a home page tile), the header shows that city.
  const destination = airports.find((a) => a.code === values.to);
  const destinationPhoto = cityPhoto(destination?.cityCode);

  return (
    <div className="space-y-8">
      {destination && destinationPhoto ? (
        <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-12 text-white ring-1 ring-white/10 sm:px-12 sm:py-16">
          <PhotoBackdrop photo={destinationPhoto} priority />
          <div className="relative max-w-2xl space-y-3">
            <Eyebrow tone="hero">Flights · {destination.country}</Eyebrow>
            <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Fly to {destination.city}</h1>
            <p className="text-white/75">Prices are per seat in USD. Times are shown in each airport&apos;s local time.</p>
          </div>
        </section>
      ) : (
        <PageHeader eyebrow="Flights" title="Where to next?" description="Prices are per seat in USD. Times are shown in each airport's local time." />
      )}
      <Card>
        <FlightSearchForm airports={airports} initial={values} />
      </Card>

      {errors.length > 0 && (
        <Alert tone="error" title="Search problem">
          {errors.join(" ")}
        </Alert>
      )}

      {results && "roundTrip" in results ? (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">
            {route} · {shortDate(values.date)} – {shortDate(values.returnDate)}
          </h2>
          <RoundTripResults outbound={results.outbound} inbound={results.return} party={party} />
          <Pagination
            basePath="/flights"
            params={pageParams}
            page={page}
            totalPages={Math.max(results.outboundPage.totalPages, results.returnPage.totalPages)}
          />
        </section>
      ) : results ? (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">
            {route} · {shortDate(values.date)}{" "}
            <span className="text-sm font-normal text-muted">
              ({results.totalItems} flight{results.totalItems === 1 ? "" : "s"})
            </span>
          </h2>
          <OneWayResults flights={results.items} party={party} />
          <Pagination basePath="/flights" params={pageParams} page={results.page} totalPages={results.totalPages} />
        </section>
      ) : null}
    </div>
  );
}
