import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ColumnChart } from "@/components/dashboard/column-chart";
import { KpiTile, Meter, Panel, PeriodFilter, RankedBars } from "@/components/dashboard/widgets";
import { SeatBar } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, Eyebrow, PageHeader } from "@/components/ui/card";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto } from "@/lib/destinations";
import { amount, percent, periodFrom, type AirlineDashboard, type HotelDashboard } from "@/lib/dashboards";
import { money, shortDate } from "@/lib/format";
import { nightsBetween, type Airline, type ModHotel, type ModRoom } from "@/lib/moderator";
import { getCities } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Moderator dashboard" };

/**
 * Hotel or airline moderator home (ACC-04): sales for a chosen period against the one before,
 * forward load or occupancy, and what is selling. Dynamic SSR: the moderator's own provider.
 */
export default async function ModeratorHomePage({ searchParams }: PageProps<"/moderator">) {
  const user = await requireUser({ roles: ["moderator"] });
  const days = periodFrom((await searchParams).days);
  if (user.moderatorProviderType === "airline") return <AirlineOverview name={user.name} days={days} />;
  if (user.moderatorProviderType === "hotel" && user.moderatorProviderId) return <HotelOverview name={user.name} hotelId={user.moderatorProviderId} days={days} />;
  return <PageHeader title={`Welcome, ${user.name}`} description="Your account is not linked to an airline or hotel yet. An admin can link it." />;
}

async function AirlineOverview({ name, days }: { name: string; days: number }) {
  const [airline, dash] = await Promise.all([backendFetch<Airline>("/airlines/me"), backendFetch<AirlineDashboard>(`/dashboards/provider?days=${days}`)]);
  if (!airline.ok) return <Alert tone="error">{airline.messages[0] ?? "Your airline could not be loaded."}</Alert>;
  const a = airline.data;

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-10 text-white ring-1 ring-white/10 sm:px-10">
        <span className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-hero-accent/15 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white font-display text-2xl font-semibold text-hero ring-1 ring-white/20">
              {a.logoUrl ? <Image src={a.logoUrl} alt={`${a.name} logo`} fill unoptimized className="object-contain p-1.5" /> : a.code}
            </span>
            <div>
              <Eyebrow tone="hero">Airline dashboard · {a.code}</Eyebrow>
              <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{a.name}</h1>
              <p className="text-white/70">Welcome back, {name.split(" ")[0]}.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/moderator/flights/new" className="inline-flex items-center rounded-full bg-hero-accent px-5 py-2.5 text-sm font-medium text-hero hover:bg-hero-accent/90">
              Schedule a flight
            </Link>
            <Link href="/moderator/airline" className="inline-flex items-center rounded-full border border-white/30 px-5 py-2.5 text-sm hover:border-hero-accent hover:text-hero-accent">
              Airline & policies
            </Link>
          </div>
        </div>
      </section>

      {!dash.ok ? (
        <Alert tone="error">{dash.messages[0] ?? "The dashboard figures could not be loaded."}</Alert>
      ) : (
        <AirlineFigures d={dash.data} />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title="Fullest upcoming flights"
          description="Scheduled departures in the next 30 days, by share of seats sold"
          action={
            <Link href="/moderator/flights" className="text-sm font-medium text-accent-ink hover:underline">
              All flights →
            </Link>
          }
        >
          {!dash.ok || dash.data.fullestFlights.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted">
              <p>No flights scheduled in the next 30 days.</p>
              <ButtonLink href="/moderator/flights/new" className="mt-3">
                Schedule a flight
              </ButtonLink>
            </div>
          ) : (
            <ul className="-mx-2 divide-y divide-line">
              {dash.data.fullestFlights.map((f) => (
                <li key={f.id}>
                  <Link href={`/moderator/flights/${f.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg px-2 py-3 hover:bg-surface-2 sm:grid-cols-[5.5rem_minmax(0,1fr)_11rem]">
                    <span className="font-mono text-sm font-semibold">{f.flightNumber}</span>
                    <span className="min-w-0">
                      <span className="block font-medium">{f.route}</span>
                      <span className="block text-sm text-muted">{shortDate(f.departureLocalDate)}</span>
                    </span>
                    <span className="col-span-2 space-y-1 sm:col-span-1">
                      <span className="flex justify-between text-xs text-muted">
                        <span>
                          {f.sold}/{f.capacity} sold{f.held ? ` · ${f.held} held` : ""}
                        </span>
                        <span className="font-medium text-ink">{percent(f.load)}</span>
                      </span>
                      <SeatBar booked={f.sold} held={f.held} total={f.capacity} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Card title="Policies" description="Shown to travellers when they book.">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Extra bag</dt>
              <dd>{a.maxExtraBags > 0 ? `${money(a.extraBagPrice)} each, up to ${a.maxExtraBags}` : "Not offered"}</dd>
            </div>
            <div>
              <dt className="text-muted">Cancellation</dt>
              <dd className="mt-1 space-y-0.5">
                {a.cancellationTiers.length ? (
                  [...a.cancellationTiers]
                    .sort((x, y) => y.daysBeforeDeparture - x.daysBeforeDeparture)
                    .map((t) => (
                      <p key={t.daysBeforeDeparture}>
                        {t.daysBeforeDeparture}+ days before: {t.refundPercentage}% refund
                      </p>
                    ))
                ) : (
                  <p>No refunds</p>
                )}
              </dd>
            </div>
          </dl>
          <Link href="/moderator/airline" className="mt-5 inline-block text-sm font-medium text-accent-ink hover:underline">
            Edit policies →
          </Link>
        </Card>
      </div>
    </div>
  );
}

async function HotelOverview({ name, hotelId, days }: { name: string; hotelId: string; days: number }) {
  const [manage, dash, cities] = await Promise.all([
    backendFetch<{ hotel: ModHotel; rooms: ModRoom[] }>(`/hotels/${hotelId}/manage`),
    backendFetch<HotelDashboard>(`/dashboards/provider?days=${days}`),
    getCities(),
  ]);
  if (!manage.ok) return <Alert tone="error">{manage.messages[0] ?? "Your hotel could not be loaded."}</Alert>;
  const { hotel, rooms } = manage.data;
  const active = rooms.filter((r) => r.status === "active");
  const units = active.reduce((s, r) => s + r.roomCount, 0);
  const cityName = cities.find((c) => c.code === hotel.cityCode)?.name ?? hotel.cityCode;

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-10 text-white ring-1 ring-white/10 sm:px-10 sm:py-14">
        {hotel.imageUrls[0] ? (
          <>
            <Image src={hotel.imageUrls[0]} alt="" fill unoptimized priority className="object-cover" />
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-hero via-hero/85 to-hero/40" aria-hidden />
          </>
        ) : (
          <PhotoBackdrop photo={cityPhoto(hotel.cityCode)} priority />
        )}
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2">
            <Eyebrow tone="hero">
              Hotel dashboard · {cityName} · {"★".repeat(hotel.starClass)}
            </Eyebrow>
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{hotel.name}</h1>
            <p className="text-white/70">Welcome back, {name.split(" ")[0]}.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/moderator/rooms/new" className="inline-flex items-center rounded-full bg-hero-accent px-5 py-2.5 text-sm font-medium text-hero hover:bg-hero-accent/90">
              Add a room
            </Link>
            <Link href={`/hotels/${hotel.id}`} className="inline-flex items-center rounded-full border border-white/30 px-5 py-2.5 text-sm hover:border-hero-accent hover:text-hero-accent">
              View public page
            </Link>
          </div>
        </div>
      </section>

      {!dash.ok ? (
        <Alert tone="error">{dash.messages[0] ?? "The dashboard figures could not be loaded."}</Alert>
      ) : (
        <HotelFigures d={dash.data} rating={hotel.reviewCount ? hotel.averageRating : null} reviews={hotel.reviewCount} inventory={`${active.length} room type${active.length === 1 ? "" : "s"}, ${units} room${units === 1 ? "" : "s"}`} />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title="Arriving this week"
          description="Confirmed check-ins in the next 7 days"
          action={
            <Link href="/moderator/reservations" className="text-sm font-medium text-accent-ink hover:underline">
              All reservations →
            </Link>
          }
        >
          {!dash.ok || dash.data.arriving.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No guests arriving in the next 7 days.</p>
          ) : (
            <ul className="divide-y divide-line">
              {dash.data.arriving.map((r) => {
                const nights = nightsBetween(r.checkIn, r.checkOut);
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium">{r.guest}</p>
                      <p className="text-sm text-muted">
                        {shortDate(r.checkIn)} · {nights} night{nights === 1 ? "" : "s"} · {r.rooms}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-xs text-muted">{r.reference}</p>
                      <p className="text-sm tabular-nums">{money(r.amount, dash.data.currency)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Card title="Stay policies" description="Shown on your hotel page and at booking.">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Check-in / check-out</dt>
              <dd>
                {hotel.checkInTime} / {hotel.checkOutTime}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Cancellation</dt>
              <dd className="mt-1 space-y-0.5">
                {hotel.cancellationTiers.length ? (
                  [...hotel.cancellationTiers]
                    .sort((x, y) => y.daysBeforeCheckIn - x.daysBeforeCheckIn)
                    .map((t) => (
                      <p key={t.daysBeforeCheckIn}>
                        {t.daysBeforeCheckIn}+ days before: {t.refundPercentage}% refund
                      </p>
                    ))
                ) : (
                  <p>No refunds</p>
                )}
              </dd>
            </div>
          </dl>
          <Link href="/moderator/hotel" className="mt-5 inline-block text-sm font-medium text-accent-ink hover:underline">
            Edit hotel & policies →
          </Link>
        </Card>
      </div>
    </div>
  );
}

function AirlineFigures({ d }: { d: AirlineDashboard }) {
  const { current: c, previous: p, period, upcoming: u } = d;
  const cabinSeats = d.cabins.reduce((s, x) => s + x.seats, 0);
  return (
    <>
      <PeriodFilter basePath="/moderator" days={period.days} from={period.from} to={period.to} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Net revenue" value={amount(c.net)} unit={d.currency} hint={`${amount(c.gross)} paid, ${amount(c.refunds)} refunded`} delta={{ current: c.net, previous: p.net }} days={period.days} />
        <KpiTile label="Seats sold" value={amount(c.units)} hint={`${c.paidBookings} paid booking${c.paidBookings === 1 ? "" : "s"}`} delta={{ current: c.units, previous: p.units }} days={period.days} />
        <KpiTile label="Load factor" value={percent(u.loadFactor)} hint={u.flights ? `${u.booked} of ${u.capacity} seats sold on ${u.flights} flight${u.flights === 1 ? "" : "s"} in the next 30 days${u.held ? `, ${u.held} on hold` : ""}` : "No flights in the next 30 days"} days={period.days} />
        <KpiTile label="Checkout conversion" value={percent(c.conversionRate)} hint={`${c.cancellations} cancellation${c.cancellations === 1 ? "" : "s"} in the period`} delta={{ current: c.conversionRate, previous: p.conversionRate, mode: "points" }} days={period.days} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Revenue by day" description={`Payments received for your segments, ${d.currency}`}>
          <ColumnChart label={`Revenue by day over the last ${period.days} days`} series={d.daily.series} points={d.daily.points} currency={d.currency} emptyText="No payments in this period" />
        </Panel>
        <Panel title="Top routes" description={`Revenue in the period, ${d.currency}`}>
          <RankedBars empty="No seats sold in this period." rows={d.routes.map((r) => ({ key: r.name, label: r.name, value: r.revenue, sub: `${r.seats} seat${r.seats === 1 ? "" : "s"}` }))} />
          {d.cabins.length > 0 && (
            <div className="mt-6 space-y-3 border-t border-line pt-4">
              <p className="text-xs text-muted">Seats sold by cabin</p>
              {d.cabins.map((x) => (
                <Meter key={x.name} label={x.name} value={x.seats} total={cabinSeats} />
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function HotelFigures({ d, rating, reviews, inventory }: { d: HotelDashboard; rating: number | null; reviews: number; inventory: string }) {
  const { current: c, previous: p, period, occupancy } = d;
  const rated = d.ratings.distribution.reduce((s, r) => s + r.count, 0);
  const stay = c.averageStay == null ? "" : `, ${c.averageStay.toFixed(1)} nights per stay`;
  return (
    <>
      <PeriodFilter basePath="/moderator" days={period.days} from={period.from} to={period.to} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Net revenue" value={amount(c.net)} unit={d.currency} hint={`${amount(c.gross)} paid, ${amount(c.refunds)} refunded`} delta={{ current: c.net, previous: p.net }} days={period.days} />
        <KpiTile label="Room-nights sold" value={amount(c.units)} hint={`${c.paidBookings} paid booking${c.paidBookings === 1 ? "" : "s"}${stay}`} delta={{ current: c.units, previous: p.units }} days={period.days} />
        <KpiTile label="Average daily rate" value={c.adr == null ? "—" : amount(c.adr)} unit={c.adr == null ? undefined : d.currency} hint="Room revenue per night sold" delta={{ current: c.adr, previous: p.adr }} days={period.days} />
        <KpiTile label="Occupancy ahead" value={percent(occupancy.average)} hint={`Next 30 nights, across ${inventory}`} days={period.days} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Revenue by day" description={`Payments received, ${d.currency}`}>
          <ColumnChart label={`Revenue by day over the last ${period.days} days`} series={d.daily.series} points={d.daily.points} currency={d.currency} emptyText="No payments in this period" />
        </Panel>
        <Panel title="Room performance" description={`Revenue in the period, ${d.currency}`}>
          <RankedBars empty="No rooms sold in this period." rows={d.rooms.map((r) => ({ key: r.name, label: r.name, value: r.revenue, sub: `${r.nights} night${r.nights === 1 ? "" : "s"}` }))} />
        </Panel>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Occupancy, next 30 nights" description="Rooms sold out of rooms you can sell each night (blocked and disabled rooms excluded)">
          <OccupancyChart nights={occupancy.nights} />
        </Panel>
        <Panel title="Guest ratings" description={reviews ? `${reviews} review${reviews === 1 ? "" : "s"}` : "No reviews yet"}>
          <p className="flex items-baseline gap-2">
            <span className="font-display text-4xl font-semibold text-ink">{rating == null ? "—" : rating.toFixed(1)}</span>
            <span className="text-sm text-muted">out of 5</span>
          </p>
          <div className="mt-4 space-y-2.5">
            {d.ratings.distribution.map((r) => (
              <Meter key={r.stars} label={`${r.stars} star${r.stars === 1 ? "" : "s"}`} value={r.count} total={rated} />
            ))}
          </div>
          {d.ratings.latest.length > 0 && (
            <ul className="mt-5 space-y-3 border-t border-line pt-4">
              {d.ratings.latest.map((r, i) => (
                <li key={i} className="text-sm">
                  <p className="text-xs text-muted">
                    <span className="text-accent-ink" aria-label={`${r.rating} out of 5`}>
                      {"★".repeat(r.rating)}
                    </span>{" "}
                    {r.author} · {shortDate(r.createdAt.slice(0, 10))}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-ink">{r.text}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function OccupancyChart({ nights }: { nights: HotelDashboard["occupancy"]["nights"] }) {
  return (
    <ColumnChart
      label="Occupancy for each of the next 30 nights"
      series={["Occupancy"]}
      points={nights.map((n) => ({ day: n.day, values: [n.occupancy] }))}
      format="ratio"
      max={1}
      details={nights.map((n) => `${n.sold} of ${n.sellable} room${n.sellable === 1 ? "" : "s"} sold`)}
      emptyText="No rooms sold yet for the next 30 nights"
    />
  );
}
