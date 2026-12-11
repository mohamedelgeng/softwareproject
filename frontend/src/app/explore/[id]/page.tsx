import { FavouriteButton } from "@/components/favourites/favourite-button";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Eyebrow } from "@/components/ui/card";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto, countryPhoto } from "@/lib/destinations";
import { PublicActions } from "@/components/itineraries/public-actions";
import { money, PLATFORM_CURRENCY, shortDate } from "@/lib/format";
import { BUDGET_CATEGORIES, byTime, CATEGORY_LABEL, endDate, formatSubtotals, isoDay, sumByCurrency, weekday, type PublicItinerary } from "@/lib/itineraries";
import { getCities, getCountries } from "@/lib/server/reference";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

/**
 * ISR (description §9): public itineraries are cached and regenerated at most every five
 * minutes, and immediately when their owner edits them or makes them private (see
 * app/explore/actions.ts). Pages are generated on their first visit.
 */
export const revalidate = 300;
export function generateStaticParams() {
  return [];
}

async function getItinerary(id: string): Promise<PublicItinerary | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const response = await fetch(`${BACKEND_URL}/api/itineraries/public/${id}`, { next: { revalidate: 300 } }).catch(() => null);
  return response?.ok ? response.json() : null;
}

export async function generateMetadata({ params }: PageProps<"/explore/[id]">): Promise<Metadata> {
  const it = await getItinerary((await params).id);
  return it ? { title: it.title, description: `A ${it.days.length}-day itinerary by ${it.author.name}.` } : { title: "Itinerary" };
}

/** ITN-21: a public itinerary, read-only, with author, days, activities and budget. */
export default async function PublicItineraryPage({ params }: PageProps<"/explore/[id]">) {
  const { id } = await params;
  const [it, cities, countries] = await Promise.all([getItinerary(id), getCities(), getCountries()]);
  if (!it) notFound();
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const countryName = new Map(countries.map((c) => [c.code, c.name]));

  // Amounts in different currencies are never added together; each currency has its own total.
  const totals = sumByCurrency(it.days.map((d) => d.budgetSubtotalByCurrency));
  const byCategory = Object.fromEntries(BUDGET_CATEGORIES.map((c) => [c, {} as Record<string, number>]));
  for (const d of it.days) {
    for (const b of d.budgets) byCategory[b.category][b.currency] = (byCategory[b.category][b.currency] ?? 0) + b.amount;
    for (const a of d.activities) if (a.cost != null) byCategory.activities[a.currency ?? PLATFORM_CURRENCY] = (byCategory.activities[a.currency ?? PLATFORM_CURRENCY] ?? 0) + a.cost;
    for (const t of d.transports) byCategory.transport[t.currency] = (byCategory.transport[t.currency] ?? 0) + t.amount;
  }
  const joined = new Date(it.author.createdAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <div className="space-y-10">
      <section
        className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-12 text-white ring-1 ring-white/10 sm:px-12 sm:py-16"
      >
        <PhotoBackdrop photo={cityPhoto(it.days[0]?.cityCode) ?? countryPhoto(it.countryCodes[0])} priority />
        <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-8">
          <FavouriteButton targetType="itinerary" targetId={it._id} ownerId={it.author._id} tone="hero" />
        </div>
        <div className="relative max-w-3xl space-y-5">
          <Eyebrow tone="hero">{it.countryCodes.map((c) => countryName.get(c) ?? c).join(" · ")}</Eyebrow>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{it.title}</h1>
          <p className="text-white/75">
            {it.days.length} day{it.days.length === 1 ? "" : "s"}
            {it.days.length ? ` · ${shortDate(isoDay(it.startDate))} – ${shortDate(endDate(it))}` : ""} · {it.cityGroups.length} {it.cityGroups.length === 1 ? "stop" : "stops"}
          </p>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-hero-accent font-display text-lg text-hero">{it.author.name.charAt(0).toUpperCase()}</span>
            <div className="text-sm">
              <p className="text-white">
                by{" "}
                <Link href={`/blog/authors/${it.author._id}`} className="underline-offset-2 hover:text-hero-accent hover:underline">
                  {it.author.name}
                </Link>
              </p>
              <p className="text-white/60">
                Member since {joined}
                {it.creditedAuthorName ? ` · based on a plan by ${it.creditedAuthorName}` : ""}
              </p>
            </div>
          </div>
          <PublicActions itineraryId={it._id} authorId={it.author._id} />
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-10">
          {it.days.length === 0 && <p className="text-muted">This itinerary has no days yet.</p>}
          {it.cityGroups.map((group, g) => (
            <section key={`${group.cityCode}-${group.startDate}`} className="space-y-4">
              <div className="border-b border-line pb-3">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent-ink">
                  Stop {g + 1} · {group.dayCount} day{group.dayCount === 1 ? "" : "s"}
                </p>
                <h2 className="font-display text-3xl font-semibold tracking-tight">{cityName.get(group.cityCode) ?? group.cityCode}</h2>
                <p className="text-sm text-muted">
                  {group.startDate === group.endDate ? shortDate(group.startDate) : `${shortDate(group.startDate)} – ${shortDate(group.endDate)}`} · {formatSubtotals(group.budgetSubtotalByCurrency)}
                </p>
              </div>
              <div className="space-y-4 border-l border-accent/40 pl-4 sm:pl-6">
                {group.days.map((day) => (
                  <article key={day._id} className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
                    <div className="flex items-center gap-4">
                      <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full border border-accent/50 bg-accent-soft text-accent-ink">
                        <span className="text-[0.6rem] uppercase leading-none tracking-wider">Day</span>
                        <span className="font-display text-lg font-semibold leading-none">{day.dayNumber}</span>
                      </span>
                      <div>
                        <h3 className="font-display text-xl font-semibold">{cityName.get(day.cityCode) ?? day.cityCode}</h3>
                        <p className="text-sm text-muted">
                          {weekday(day.date)}, {shortDate(day.date)}
                        </p>
                      </div>
                    </div>
                    {day.notes && <p className="mt-4 whitespace-pre-line border-l-2 border-accent/60 pl-4 text-sm italic text-muted">{day.notes}</p>}
                    {day.activities.length > 0 && (
                      <ol className="mt-5 space-y-3">
                        {byTime(day.activities).map((a) => (
                          <li key={a._id} className="flex gap-4">
                            <span className="w-12 shrink-0 pt-0.5 font-mono text-sm text-accent-ink">{a.time ?? "—"}</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                                <p className="font-medium">{a.name}</p>
                                {a.cost != null && <p className="text-sm text-muted">{money(a.cost, a.currency ?? PLATFORM_CURRENCY)}</p>}
                              </div>
                              {a.description && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{a.description}</p>}
                              {a.images.length > 0 && (
                                <ul className="mt-2 flex flex-wrap gap-2">
                                  {a.images.map((src) => (
                                    <li key={src} className="relative h-20 w-20 overflow-hidden rounded-lg border border-line">
                                      <Image src={src} alt={`${a.name} photo`} fill unoptimized sizes="80px" className="object-cover" />
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                    {(day.budgets.length > 0 || day.transports.length > 0) && (
                      <ul className="mt-5 divide-y divide-line border-t border-line text-sm">
                        {day.budgets.map((b) => (
                          <li key={b._id} className="flex flex-wrap gap-x-3 gap-y-0.5 py-2 sm:flex-nowrap">
                            <span className="w-full shrink-0 text-xs uppercase tracking-wider text-accent-ink sm:w-32">{CATEGORY_LABEL[b.category]}</span>
                            <span className="flex-1">{b.description}</span>
                            <span className="tabular-nums">{money(b.amount, b.currency)}</span>
                          </li>
                        ))}
                        {day.transports.map((t) => (
                          <li key={t._id} className="flex flex-wrap gap-x-3 gap-y-0.5 py-2 sm:flex-nowrap">
                            <span className="w-full shrink-0 text-xs uppercase tracking-wider text-accent-ink sm:w-32">{t.mode}</span>
                            <span className="flex-1">
                              {cityName.get(t.fromCityCode) ?? t.fromCityCode} → {cityName.get(t.toCityCode) ?? t.toCityCode}
                            </span>
                            <span className="tabular-nums">{money(t.amount, t.currency)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card title="Budget" description="As planned by the author, in the currencies they used.">
            {Object.keys(totals).length ? (
              <ul className="space-y-0.5">
                {Object.entries(totals).map(([currency, amount]) => (
                  <li key={currency} className="font-display text-2xl font-semibold tabular-nums">
                    {money(amount, currency)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No costs listed.</p>
            )}
            <ul className="mt-5 space-y-2.5 border-t border-line pt-4 text-sm">
              {BUDGET_CATEGORIES.map((c) => (
                <li key={c} className="flex justify-between gap-3">
                  <span className="text-muted">{CATEGORY_LABEL[c]}</span>
                  <span className="text-right tabular-nums">
                    {Object.keys(byCategory[c]).length
                      ? Object.entries(byCategory[c]).map(([currency, amount]) => (
                          <span key={currency} className="block">
                            {money(amount, currency)}
                          </span>
                        ))
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Route">
            <ol className="space-y-2 text-sm">
              {it.cityGroups.map((group, g) => (
                <li key={`${group.cityCode}-${g}`} className="flex justify-between gap-3">
                  <span>
                    <span className="mr-2 text-accent-ink">{g + 1}.</span>
                    {cityName.get(group.cityCode) ?? group.cityCode}
                  </span>
                  <span className="text-muted">
                    {group.dayCount} day{group.dayCount === 1 ? "" : "s"}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
          <Link href="/explore" className="block text-sm text-accent-ink hover:underline">
            ← More itineraries
          </Link>
        </aside>
      </div>
    </div>
  );
}
