import Link from "next/link";
import { PostCard } from "@/components/blog/bits";
import { Eyebrow } from "@/components/ui/card";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import type { PublicPost } from "@/lib/blog";
import { cityPhoto } from "@/lib/destinations";
import type { Page } from "@/lib/types";
import { getAirportOptions, getAttractions, getCities, getCountries, getDestinationOptions } from "@/lib/server/reference";
import { HomeSearch } from "./home-search";
import { HeroActions } from "./hero-actions";

/**
 * ISR (project description §9): the page is the same for every visitor, so it is prerendered
 * and refreshed hourly with the reference data. Only the greeting depends on the visitor, and
 * it renders in the browser.
 */
export const revalidate = 3600;

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

/** The three most liked and discussed stories (BLG-09 order), for "From the journal". */
async function getTopStories(): Promise<PublicPost[]> {
  const response = await fetch(`${BACKEND_URL}/api/blog/posts?page=1&limit=3`, { next: { revalidate: 3600 } }).catch(() => null);
  const data: Page<PublicPost> | null = response?.ok ? await response.json() : null;
  return data?.items ?? [];
}

/** Destination tiles: the first is large and the last is wide, so eight tiles fill the grid evenly. */
const TILE_SPAN = (i: number, n: number) => (i === 0 ? "sm:col-span-2 sm:row-span-2" : i === n - 1 ? "sm:col-span-2" : "");

export default async function HomePage() {
  const [airports, cities, countries, attractions, destinationOptions] = await Promise.all([getAirportOptions(), getCities(), getCountries(), getAttractions(), getDestinationOptions()]);
  const stories = await getTopStories();
  const country = new Map(countries.map((c) => [c.code, c.name]));
  const destinations = cities.map((c) => ({
    city: c,
    country: country.get(c.countryCode) ?? c.countryCode,
    airport: airports.find((a) => a.city === c.name),
    highlight: attractions.find((a) => a.cityCode === c.code)?.name,
  }));

  const features = [
    { title: "Flights", text: "One-way and round trips, every cabin from Economy to First, with clear baggage and refund rules.", icon: "M3 12h18M13 5l7 7-7 7" },
    { title: "Stays", text: "Handpicked hotels in every destination, several rooms in one booking, reviews from real guests.", icon: "M4 20V8l8-4 8 4v12M9 20v-6h6v6" },
    { title: "Itineraries", text: "Plan day by day with activities and budgets, converted to the currency you prefer.", icon: "M6 4h12v16H6zM9 8h6M9 12h6M9 16h3" },
    { title: "Stories", text: "Read and share travel stories, and borrow a public itinerary as the start of your own.", icon: "M5 5h14v10H8l-3 3z" },
  ];

  return (
    <div className="space-y-20">
      <section className="relative">
        <div
          className="relative overflow-hidden rounded-[2rem] bg-hero px-6 pb-40 pt-16 text-white ring-1 ring-white/10 sm:px-12 sm:pt-20"
        >
          <PhotoBackdrop photo={cityPhoto("dubai")} priority />
          <span
            className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: "radial-gradient(60rem 30rem at 85% -10%, rgb(226 197 143 / 0.18), transparent 60%)" }}
            aria-hidden
          />
          <div className="relative max-w-3xl space-y-6">
            <Eyebrow tone="hero">Travel, considered</Eyebrow>
            <h1 className="font-display text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
              Journeys planned <em className="font-medium text-hero-accent">beautifully</em>, from the first flight to the last night.
            </h1>
            <p className="max-w-xl text-lg text-white/75">Flights, stays and day-by-day plans with budgets, in one calm place.</p>
            <HeroActions />
          </div>
        </div>

        <div className="relative z-10 mx-auto -mt-28 max-w-5xl px-2 sm:px-6">
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-float sm:p-8">
            <HomeSearch airports={airports} destinations={destinationOptions} />
          </div>
        </div>
      </section>

      <section aria-labelledby="destinations" className="space-y-8">
        <div className="space-y-2">
          <Eyebrow>Destinations</Eyebrow>
          <h2 id="destinations" className="font-display text-3xl font-semibold tracking-tight">
            Where will you go next?
          </h2>
        </div>
        <ul className="grid auto-rows-[15rem] gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {destinations.map((d, i) => (
            <li key={d.city.code} className={TILE_SPAN(i, destinations.length)}>
              <Link
                href={d.airport ? `/flights?to=${d.airport.code}` : "/flights"}
                className="group relative flex h-full flex-col justify-end overflow-hidden rounded-2xl bg-hero p-5 text-white shadow-card ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-float sm:p-6"
              >
                <PhotoBackdrop photo={cityPhoto(d.city.code)} overlay="tile" zoomOnHover sizes={i === 0 ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"} />
                <span className="absolute right-4 top-4 rounded-full border border-white/30 bg-black/20 px-2.5 py-0.5 font-mono text-xs text-white backdrop-blur-sm">{d.airport?.code}</span>
                <span className="relative text-xs uppercase tracking-[0.2em] text-white/80">{d.country}</span>
                <span className={`relative font-display font-semibold ${i === 0 ? "text-5xl" : "text-3xl"}`}>{d.city.name}</span>
                {d.highlight && <span className="relative mt-1 text-sm text-hero-accent">{d.highlight}</span>}
                <span className="relative mt-3 text-xs text-white/75 transition-colors group-hover:text-white">Flights & stays →</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Photographs from Wikimedia Commons ·{" "}
          <Link href="/credits" className="underline-offset-2 hover:text-ink hover:underline">
            Photo credits
          </Link>
        </p>
      </section>

      {stories.length > 0 && (
        <section aria-labelledby="journal" className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-3">
              <Eyebrow>From the journal</Eyebrow>
              <h2 id="journal" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Told by people who just got back.
              </h2>
            </div>
            <Link href="/blog" className="text-sm font-medium text-accent-ink underline-offset-2 hover:underline">
              All stories →
            </Link>
          </div>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((p) => (
              <li key={p._id}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="features" className="grid gap-10 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-3">
          <Eyebrow>Everything in one place</Eyebrow>
          <h2 id="features" className="font-display text-3xl font-semibold tracking-tight">
            A quieter way to plan.
          </h2>
          <p className="text-muted">Book with confidence: secure payments, clear policies, and every booking, plan and story kept together.</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {features.map((feature) => (
            <li key={feature.title} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={feature.icon} />
                </svg>
              </span>
              <h3 className="mt-4 font-display text-lg font-semibold">{feature.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
