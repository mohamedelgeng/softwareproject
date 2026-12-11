import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card, Eyebrow } from "@/components/ui/card";
import { ShareBar } from "@/components/itineraries/bits";
import { AddDay } from "@/components/itineraries/add-day";
import { DayCard } from "@/components/itineraries/day-card";
import { LinkBookings } from "@/components/itineraries/link-bookings";
import { EditorProvider } from "@/components/itineraries/editor-context";
import { ItineraryActions } from "@/components/itineraries/itinerary-actions";
import { FindFlights, FindStays } from "@/components/itineraries/trip-search";
import { money, PLATFORM_CURRENCY, shortDate } from "@/lib/format";
import { BUDGET_CATEGORIES, CATEGORY_LABEL, endDate, formatSubtotals, isoDay, sumByCurrency, type BudgetSummary, type Itinerary } from "@/lib/itineraries";
import { cityPhoto, countryPhoto } from "@/lib/destinations";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { getAirportOptions, getAirports, getAttractions, getCities, getCountries, getCurrencies } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Itinerary" };

/**
 * The itinerary editor (ITN-03 to ITN-26). Dynamic SSR: it is the owner's private data, and
 * every change re-renders it from the backend so day numbers, dates, groups and totals
 * always match what was saved.
 */
export default async function ItineraryPage({ params }: PageProps<"/itineraries/[id]">) {
  const user = await requireUser({ roles: ["user"] });
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const [result, summary, cities, countries, currencies, airportOptions, airports, attractions] = await Promise.all([
    backendFetch<Itinerary>(`/itineraries/${id}`),
    backendFetch<BudgetSummary>(`/itineraries/${id}/budget-summary`),
    getCities(),
    getCountries(),
    getCurrencies(),
    getAirportOptions(),
    getAirports(),
    getAttractions(),
  ]);
  // Someone else's itinerary is reported as not found, without revealing that it exists.
  if (!result.ok) {
    if ([400, 403, 404].includes(result.status)) notFound();
    return <Alert tone="error">This itinerary could not be loaded. Please try again.</Alert>;
  }
  const it = result.data;

  const countryOf = new Map(countries.map((c) => [c.code, c]));
  const cityInfo = cities
    .map((c) => ({ code: c.code, name: c.name, countryCode: c.countryCode, country: countryOf.get(c.countryCode)?.name ?? c.countryCode, currency: countryOf.get(c.countryCode)?.currency ?? PLATFORM_CURRENCY }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const cityName = new Map(cityInfo.map((c) => [c.code, c.name]));
  const cityOptions = cityInfo.map((c) => ({ value: c.code, title: c.name, subtitle: c.country, display: c.name, keywords: [c.country], image: cityPhoto(c.code)?.thumb }));
  const ideas: Record<string, string[]> = {};
  for (const a of attractions) (ideas[a.cityCode] ??= []).push(a.name);
  const countryOptions = countries.map((c) => ({ code: c.code, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));

  const first = it.days[0];
  const destinations = first ? airportOptions.filter((o) => airports.some((a) => a.iataCode === o.code && a.cityCode === first.cityCode)) : [];
  const last = endDate(it);
  const stops = it.cityGroups.length;
  const originalTotals = sumByCurrency(it.days.map((d) => d.budgetSubtotalByCurrency));
  const hasCosts = Object.values(originalTotals).some((v) => v > 0);

  return (
    <EditorProvider
      value={{
        itineraryId: it._id,
        isPublic: it.visibility === "public",
        cities: cityInfo,
        cityOptions,
        currencies: currencies.map((c) => ({ code: c.code, name: c.name })),
        preferredCurrency: user.preferredCurrency,
        ideas,
        dayCount: it.days.length,
      }}
    >
      <div className="space-y-10">
        <section
          className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-10 text-white ring-1 ring-white/10 sm:px-12 sm:py-12"
          style={{ backgroundImage: "radial-gradient(50rem 24rem at 95% -10%, rgb(226 197 143 / 0.22), transparent 60%)" }}
        >
          <PhotoBackdrop photo={cityPhoto(first?.cityCode) ?? countryPhoto(it.countryCodes[0])} priority />
          <div className="relative space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Eyebrow tone="hero">{it.countryCodes.map((c) => countryOf.get(c)?.name ?? c).join(" · ")}</Eyebrow>
              <span className="flex flex-wrap items-center gap-4">
                <a href={`/api/itineraries/${it._id}/pdf`} download className="inline-flex items-center gap-1.5 rounded-full border border-white/30 px-4 py-1.5 text-sm text-white/90 backdrop-blur hover:border-hero-accent hover:text-hero-accent">
                  <span aria-hidden>↓</span> Export PDF
                </a>
                <Link href="/itineraries" className="text-sm text-white/70 hover:text-white">
                  ← All itineraries
                </Link>
              </span>
            </div>
            <h1 className="max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">{it.title}</h1>
            <p className="text-white/75">
              {it.days.length
                ? `${shortDate(isoDay(it.startDate))} – ${shortDate(last)} · ${it.days.length} day${it.days.length === 1 ? "" : "s"} · ${stops} ${stops === 1 ? "stop" : "stops"}`
                : `Starts ${shortDate(isoDay(it.startDate))}`}
              {it.creditedAuthorName && <span className="block text-sm text-white/60">Based on a plan by {it.creditedAuthorName}</span>}
            </p>
            <ItineraryActions itinerary={it} countries={countryOptions} />
          </div>
        </section>

        {it.hidden && <Alert tone="warning" title="Hidden by an admin">This itinerary was hidden after a report. Only you and the admins can see it.</Alert>}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-10">
            {it.cityGroups.map((group, g) => (
              <section key={`${group.cityCode}-${group.startDate}`} aria-labelledby={`group-${g}`} className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
                  <div className="flex items-center gap-4">
                    {cityPhoto(group.cityCode) && (
                      <Image src={cityPhoto(group.cityCode)!.thumb} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-accent/50 ring-offset-2 ring-offset-page" />
                    )}
                    <div>
                    <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent-ink">
                      Stop {g + 1} · {group.dayCount} day{group.dayCount === 1 ? "" : "s"}
                    </p>
                    <h2 id={`group-${g}`} className="font-display text-3xl font-semibold tracking-tight">
                      {cityName.get(group.cityCode) ?? group.cityCode}
                    </h2>
                    <p className="text-sm text-muted">
                      {group.startDate === group.endDate ? shortDate(group.startDate) : `${shortDate(group.startDate)} – ${shortDate(group.endDate)}`} · {formatSubtotals(group.budgetSubtotalByCurrency)}
                    </p>
                    </div>
                  </div>
                  <FindStays cityCode={group.cityCode} cityName={cityName.get(group.cityCode) ?? group.cityCode} startDate={group.startDate} endDate={group.endDate} />
                </div>
                <div className="space-y-4 border-l border-accent/40 pl-4 sm:pl-6">
                  {group.days.map((day) => (
                    <DayCard key={day._id} day={day} previousCity={it.days[day.dayNumber - 2]?.cityCode ?? null} />
                  ))}
                </div>
              </section>
            ))}
            <AddDay lastCity={it.days[it.days.length - 1]?.cityCode ?? null} />
          </div>

          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <Card title="Budget" description={hasCosts ? undefined : "Add budget entries, activity costs or transport to see totals here."}>
              {!summary.ok ? (
                <div className="space-y-3">
                  <Alert tone="warning">Totals in {user.preferredCurrency} are unavailable right now because exchange rates could not be loaded.</Alert>
                  {hasCosts && <p className="text-sm text-muted">In original currencies: {formatSubtotals(originalTotals)}</p>}
                </div>
              ) : (
                <div className="space-y-5">
                  <div>
                    <p className="font-display text-4xl font-semibold tracking-tight">{money(summary.data.total, summary.data.currency)}</p>
                    <p className="mt-1 text-xs text-muted">
                      Converted to your currency with rates from {shortDate(summary.data.rateDate)}.{" "}
                      <Link href="/account" className="text-accent-ink underline-offset-2 hover:underline">
                        Change currency
                      </Link>
                    </p>
                  </div>
                  <ul className="space-y-3">
                    {BUDGET_CATEGORIES.map((c) => (
                      <li key={c} className="space-y-1.5">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted">{CATEGORY_LABEL[c]}</span>
                          <span className="tabular-nums text-ink">{money(summary.data.byCategory[c] ?? 0, summary.data.currency)}</span>
                        </div>
                        <ShareBar value={summary.data.byCategory[c] ?? 0} total={summary.data.total} />
                      </li>
                    ))}
                  </ul>
                  {it.days.length > 0 && (
                    <details className="group border-t border-line pt-4">
                      <summary className="cursor-pointer list-none text-sm font-medium text-ink">
                        <span className="inline-block transition-transform group-open:rotate-90">›</span> By day
                      </summary>
                      <ul className="mt-3 space-y-1.5 text-sm">
                        {it.days.map((d) => (
                          <li key={d._id} className="flex justify-between gap-3">
                            <a href={`#day-${d.dayNumber}`} className="text-muted hover:text-ink">
                              Day {d.dayNumber} · {cityName.get(d.cityCode) ?? d.cityCode}
                            </a>
                            <span className="tabular-nums text-ink">{money(summary.data.byDay[String(d.dayNumber)] ?? 0, summary.data.currency)}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
            </Card>
            <Card title="Your bookings" description="Link confirmed flights and stays to days; their prices count in the budget.">
              <LinkBookings days={it.days.map((d) => ({ id: d._id, dayNumber: d.dayNumber, date: d.date }))} version={it.updatedAt} />
            </Card>

            <Card title="Getting there" description={first ? `Flights to ${cityName.get(first.cityCode) ?? first.cityCode}, where day 1 begins.` : "Add your first day to search flights to it."}>
              {first && <FindFlights airports={airportOptions} destinations={destinations} startDate={first.date} endDate={last} />}
            </Card>
          </aside>
        </div>
      </div>
    </EditorProvider>
  );
}
