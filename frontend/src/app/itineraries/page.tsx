import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto, countryPhoto } from "@/lib/destinations";
import { VisibilityBadge } from "@/components/itineraries/bits";
import { endDate, isoDay, type Itinerary } from "@/lib/itineraries";
import { shortDate } from "@/lib/format";
import type { Page } from "@/lib/types";
import { getCities, getCountries } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "My itineraries" };

/** ITN-03: the user's itineraries, most recently updated first, ten per page. Dynamic SSR (per user). */
export default async function ItinerariesPage({ searchParams }: PageProps<"/itineraries">) {
  await requireUser({ roles: ["user"] });
  const page = Math.max(1, Number.parseInt(String((await searchParams).page ?? "1"), 10) || 1);
  const [result, cities, countries] = await Promise.all([backendFetch<Page<Itinerary>>(`/itineraries/me?page=${page}&limit=10`), getCities(), getCountries()]);
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const countryName = new Map(countries.map((c) => [c.code, c.name]));

  return (
    <div>
      <PageHeader
        eyebrow="Itineraries"
        title="Your journeys"
        description="Plan day by day: cities, activities, budgets and transport, with totals in your currency."
        actions={
          <>
            <ButtonLink href="/explore" variant="secondary">
              Find inspiration
            </ButtonLink>
            <ButtonLink href="/itineraries/new">New itinerary</ButtonLink>
          </>
        }
      />
      {!result.ok ? (
        <Alert tone="error">Your itineraries could not be loaded. Please try again.</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState
          title="No itineraries yet"
          description="Start with a title, the countries you are visiting and a start date. You can add days, activities and budgets next, or clone a public itinerary to begin from someone else's plan."
          action={<ButtonLink href="/itineraries/new">Plan your first trip</ButtonLink>}
        />
      ) : (
        <div className="space-y-6">
          <ul className="grid gap-5 md:grid-cols-2">
            {result.data.items.map((it) => {
              const stops = [...new Set(it.days.map((d) => d.cityCode))].map((c) => cityName.get(c) ?? c);
              return (
                <li key={it._id}>
                  <Link
                    href={`/itineraries/${it._id}`}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-float"
                  >
                    <div className="relative h-28 overflow-hidden bg-hero" aria-hidden>
                      <PhotoBackdrop photo={cityPhoto(it.days[0]?.cityCode) ?? countryPhoto(it.countryCodes[0])} overlay="soft" zoomOnHover sizes="(min-width: 768px) 50vw, 100vw" />
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent-ink">{it.countryCodes.map((c) => countryName.get(c) ?? c).join(" · ")}</p>
                      <VisibilityBadge visibility={it.visibility} hidden={it.hidden} />
                    </div>
                    <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-ink group-hover:text-brand-strong">{it.title}</h2>
                    <p className="mt-2 text-sm text-muted">
                      {it.days.length
                        ? `${shortDate(isoDay(it.startDate))} – ${shortDate(endDate(it))} · ${it.days.length} day${it.days.length === 1 ? "" : "s"}`
                        : `Starts ${shortDate(isoDay(it.startDate))} · no days yet`}
                    </p>
                    {stops.length > 0 && <p className="mt-4 text-sm text-ink">{stops.join(" → ")}</p>}
                    <p className="mt-auto pt-5 text-xs text-muted">
                      {it.creditedAuthorName ? `Based on a plan by ${it.creditedAuthorName} · ` : ""}Updated {new Date(it.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Pagination basePath="/itineraries" params={{}} page={result.data.page} totalPages={result.data.totalPages} />
        </div>
      )}
    </div>
  );
}
