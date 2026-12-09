import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { ExploreForm } from "@/components/itineraries/explore-form";
import { endDate, isoDay, type PublicItinerary } from "@/lib/itineraries";
import { cityPhoto, countryPhoto } from "@/lib/destinations";
import { shortDate } from "@/lib/format";
import type { Page } from "@/lib/types";
import { getCities, getCountries } from "@/lib/server/reference";

export const metadata: Metadata = { title: "Explore itineraries", description: "Search day-by-day itineraries shared by other travellers and clone one to make it your own." };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const days = (v: string) => (/^\d{1,2}$/.test(v) && Number(v) <= 60 ? v : "");

/** ITN-21: search public itineraries by keyword, duration, country or city. Dynamic SSR (depends on the query). */
export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const q = await searchParams;
  const values = {
    keyword: str(q.keyword).slice(0, 100),
    place: /^(city|country):[A-Za-z_-]+$/.test(str(q.place)) ? str(q.place) : "",
    minDays: days(str(q.minDays)),
    maxDays: days(str(q.maxDays)),
  };
  const page = Math.max(1, Number.parseInt(str(q.page), 10) || 1);
  const query = new URLSearchParams({ page: String(page), limit: "10" });
  if (values.keyword) query.set("keyword", values.keyword);
  if (values.place.startsWith("city:")) query.set("cityCode", values.place.slice(5));
  if (values.place.startsWith("country:")) query.set("countryCode", values.place.slice(8));
  if (values.minDays) query.set("minDays", values.minDays);
  if (values.maxDays) query.set("maxDays", values.maxDays);
  const rangeError = values.minDays && values.maxDays && Number(values.minDays) > Number(values.maxDays) ? "The minimum number of days cannot be more than the maximum." : "";

  const [response, cities, countries] = await Promise.all([
    rangeError ? null : fetch(`${BACKEND_URL}/api/itineraries/public/search?${query.toString()}`, { cache: "no-store" }).catch(() => null),
    getCities(),
    getCountries(),
  ]);
  const data: Page<PublicItinerary> | null = response?.ok ? await response.json() : null;
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const countryName = new Map(countries.map((c) => [c.code, c.name]));
  const places = [
    ...cities.map((c) => ({ value: `city:${c.code}`, title: c.name, subtitle: countryName.get(c.countryCode), tag: "City", display: c.name, keywords: [countryName.get(c.countryCode) ?? ""], image: cityPhoto(c.code)?.thumb })).sort((a, b) => a.title.localeCompare(b.title)),
    ...countries.map((c) => ({ value: `country:${c.code}`, title: c.name, subtitle: "Anywhere in the country", tag: "Country", display: c.name, keywords: [c.code], image: countryPhoto(c.code)?.thumb })).sort((a, b) => a.title.localeCompare(b.title)),
  ];
  const filtered = Object.values(values).some(Boolean);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Explore" title="Journeys worth borrowing" description="Day-by-day plans shared by other travellers. Open one to see every stop, activity and budget, then clone it to make it your own." />
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <ExploreForm initial={values} places={places} />
      </div>

      {rangeError ? (
        <Alert tone="error">{rangeError}</Alert>
      ) : !data ? (
        <Alert tone="error">Itineraries could not be loaded. Please try again.</Alert>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={filtered ? "No itineraries match" : "No public itineraries yet"}
          description={filtered ? "Try a broader keyword, another place or a wider range of days." : "When travellers share their itineraries, they appear here."}
        />
      ) : (
        <div className="space-y-6">
          <p className="text-sm text-muted">
            {data.totalItems} itinerar{data.totalItems === 1 ? "y" : "ies"}
          </p>
          <ul className="grid gap-5 md:grid-cols-2">
            {data.items.map((it) => {
              const stops = [...new Set(it.days.map((d) => d.cityCode))].map((c) => cityName.get(c) ?? c);
              return (
                <li key={it._id}>
                  <Link
                    href={`/explore/${it._id}`}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-float"
                  >
                    <div className="relative flex min-h-44 flex-col justify-end overflow-hidden bg-hero px-6 py-5 text-white">
                      <PhotoBackdrop photo={cityPhoto(it.days[0]?.cityCode) ?? countryPhoto(it.countryCodes[0])} overlay="tile" zoomOnHover sizes="(min-width: 768px) 50vw, 100vw" />
                      <p className="relative text-xs uppercase tracking-[0.18em] text-hero-accent">{it.countryCodes.map((c) => countryName.get(c) ?? c).join(" · ")}</p>
                      <h2 className="relative mt-2 font-display text-2xl font-semibold tracking-tight">{it.title}</h2>
                    </div>
                    <div className="flex flex-1 flex-col px-6 py-5">
                      <p className="text-sm text-muted">
                        {it.days.length} day{it.days.length === 1 ? "" : "s"}
                        {it.days.length ? ` · ${shortDate(isoDay(it.startDate))} – ${shortDate(endDate(it))}` : ""}
                      </p>
                      {stops.length > 0 && <p className="mt-2 text-sm text-ink">{stops.join(" → ")}</p>}
                      <p className="mt-auto pt-4 text-xs text-muted">by {it.author?.name ?? "a traveller"}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Pagination basePath="/explore" params={{ ...values }} page={data.page} totalPages={data.totalPages} />
        </div>
      )}
    </div>
  );
}
