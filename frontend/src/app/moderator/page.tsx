import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SeatBar, Stat } from "@/components/moderator/bits";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, Eyebrow, PageHeader } from "@/components/ui/card";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto } from "@/lib/destinations";
import { localDateTime, money, shortDate } from "@/lib/format";
import { nightsBetween, type Airline, type ModFlight, type ModHotel, type ModRoom, type Reservation } from "@/lib/moderator";
import { getCities } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";
import type { Page } from "@/lib/types";

export const metadata: Metadata = { title: "Moderator dashboard" };

/** Hotel or airline moderator home (ACC-04). Dynamic SSR: the moderator's own provider. */
export default async function ModeratorHomePage() {
  const user = await requireUser({ roles: ["moderator"] });
  if (user.moderatorProviderType === "airline") return <AirlineOverview name={user.name} />;
  if (user.moderatorProviderType === "hotel" && user.moderatorProviderId) return <HotelOverview name={user.name} hotelId={user.moderatorProviderId} />;
  return <PageHeader title={`Welcome, ${user.name}`} description="Your account is not linked to an airline or hotel yet. An admin can link it." />;
}

async function AirlineOverview({ name }: { name: string }) {
  const [airline, upcoming] = await Promise.all([
    backendFetch<Airline>("/airlines/me"),
    backendFetch<Page<ModFlight> & { statusCounts: Record<string, number> }>("/flights/mine?status=Scheduled&limit=5"),
  ]);
  if (!airline.ok) return <Alert tone="error">{airline.messages[0] ?? "Your airline could not be loaded."}</Alert>;
  const a = airline.data;
  const counts = upcoming.ok ? upcoming.data.statusCounts : {};
  const flights = upcoming.ok ? upcoming.data.items : [];
  const seats = flights.flatMap((f) => f.cabins);
  const sold = seats.reduce((s, c) => s + c.bookedSeats, 0);
  const capacity = seats.reduce((s, c) => s + c.seatCount, 0);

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Scheduled" value={counts.Scheduled ?? 0} hint="Open for booking" />
        <Stat label="Departed" value={counts.Departed ?? 0} />
        <Stat label="Cancelled" value={counts.Cancelled ?? 0} />
        <Stat label="Next 5 flights sold" value={capacity ? `${Math.round((sold / capacity) * 100)}%` : "—"} hint={`${sold} of ${capacity} seats`} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Next departures</h2>
            <Link href="/moderator/flights" className="text-sm font-medium text-accent-ink hover:underline">
              All flights →
            </Link>
          </div>
          {flights.length === 0 ? (
            <EmptyState title="No scheduled flights" description="Schedule a flight to open it for booking." action={<ButtonLink href="/moderator/flights/new">Schedule a flight</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {flights.map((f) => {
                const total = f.cabins.reduce((s, c) => s + c.seatCount, 0);
                const booked = f.cabins.reduce((s, c) => s + c.bookedSeats, 0);
                const held = f.cabins.reduce((s, c) => s + c.heldSeats, 0);
                return (
                  <li key={f.id}>
                    <Link href={`/moderator/flights/${f.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 hover:bg-surface-2 sm:grid-cols-[6rem_minmax(0,1fr)_10rem]">
                      <span className="font-mono text-sm font-semibold">{f.flightNumber}</span>
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {f.departureAirportCode} → {f.arrivalAirportCode}
                        </span>
                        <span className="block text-sm text-muted">{f.departureLocalDateTime ? localDateTime(f.departureLocalDateTime) : shortDate(f.departureAt.slice(0, 10))} local</span>
                      </span>
                      <span className="col-span-2 space-y-1 sm:col-span-1">
                        <span className="block text-right text-xs text-muted">
                          {booked}/{total} sold{held ? ` · ${held} held` : ""}
                        </span>
                        <SeatBar booked={booked} held={held} total={total} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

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

async function HotelOverview({ name, hotelId }: { name: string; hotelId: string }) {
  const [manage, confirmed, pending, cities] = await Promise.all([
    backendFetch<{ hotel: ModHotel; rooms: ModRoom[] }>(`/hotels/${hotelId}/manage`),
    backendFetch<Page<Reservation>>("/bookings/provider/all?status=Confirmed&limit=5"),
    backendFetch<Page<Reservation>>("/bookings/provider/all?status=Pending%20Payment&limit=1"),
    getCities(),
  ]);
  if (!manage.ok) return <Alert tone="error">{manage.messages[0] ?? "Your hotel could not be loaded."}</Alert>;
  const { hotel, rooms } = manage.data;
  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const active = rooms.filter((r) => r.status === "active");
  const units = active.reduce((s, r) => s + r.roomCount, 0);
  const cityName = cities.find((c) => c.code === hotel.cityCode)?.name ?? hotel.cityCode;
  const reservations = confirmed.ok ? confirmed.data.items : [];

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Room types" value={active.length} hint={`${units} bookable room${units === 1 ? "" : "s"}${rooms.length > active.length ? ` · ${rooms.length - active.length} inactive` : ""}`} />
        <Stat label="Upcoming stays" value={confirmed.ok ? confirmed.data.totalItems : "—"} hint="Confirmed reservations" />
        <Stat label="Awaiting payment" value={pending.ok ? pending.data.totalItems : "—"} hint="Rooms held for 10 minutes" />
        <Stat label="Guest rating" value={hotel.reviewCount ? hotel.averageRating.toFixed(1) : "—"} hint={`${hotel.reviewCount} review${hotel.reviewCount === 1 ? "" : "s"}`} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Latest confirmed reservations</h2>
            <Link href="/moderator/reservations" className="text-sm font-medium text-accent-ink hover:underline">
              All reservations →
            </Link>
          </div>
          {reservations.length === 0 ? (
            <EmptyState title="No confirmed reservations yet" description="When guests book and pay, their stays appear here." />
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              {reservations.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="font-medium">{r.guest?.name ?? "Guest"}</p>
                    <p className="text-sm text-muted">
                      {shortDate(r.checkIn)} – {shortDate(r.checkOut)} · {nightsBetween(r.checkIn, r.checkOut)} night{nightsBetween(r.checkIn, r.checkOut) === 1 ? "" : "s"} · {r.items.map((i) => `${i.rooms}× ${roomName.get(String(i.roomId)) ?? "room"}`).join(", ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xs text-muted">{r.reference}</p>
                    <p className="text-sm tabular-nums">{money(r.amount, r.currency)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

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
