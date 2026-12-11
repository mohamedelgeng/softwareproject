import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, EmptyState, Eyebrow } from "@/components/ui/card";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto } from "@/lib/destinations";
import { Pagination } from "@/components/ui/pagination";
import { FavouriteButton } from "@/components/favourites/favourite-button";
import { RatingPill, Stars } from "@/components/hotels/hotel-bits";
import { ReportButton } from "@/components/content/report-button";
import { describeTiers } from "@/lib/flights";
import { hotelTiers, nightsBetween, type HotelRoomsPage, type Review } from "@/lib/hotels";
import { shortDate, today } from "@/lib/format";
import type { Page } from "@/lib/types";
import { getCities, getCountries } from "@/lib/server/reference";
import { StayForm } from "./stay-form";
import { RoomPicker } from "./room-picker";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

async function getRooms(id: string, query: URLSearchParams): Promise<HotelRoomsPage | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const response = await fetch(`${BACKEND_URL}/api/hotels/${id}/rooms?${query.toString()}`, { cache: "no-store" });
  return response.ok ? response.json() : null;
}

export async function generateMetadata({ params }: PageProps<"/hotels/[id]">): Promise<Metadata> {
  const data = await getRooms((await params).id, new URLSearchParams({ limit: "1" }));
  return data ? { title: data.hotel.name, description: data.hotel.description } : { title: "Hotel" };
}

/** HTL-02, HTL-15, HTL-24. Dynamic SSR: room availability depends on the dates and on bookings. */
export default async function HotelPage({ params, searchParams }: PageProps<"/hotels/[id]">) {
  const { id } = await params;
  const q = await searchParams;
  const checkIn = validDate(str(q.checkIn)) && str(q.checkIn) >= today() ? str(q.checkIn) : "";
  const checkOut = checkIn && validDate(str(q.checkOut)) && str(q.checkOut) > checkIn ? str(q.checkOut) : "";
  const guests = Math.max(1, Math.min(20, Number.parseInt(str(q.guests), 10) || 2));
  const reviewPage = Math.max(1, Number.parseInt(str(q.reviewPage), 10) || 1);

  const roomQuery = new URLSearchParams({ page: "1", limit: "10" });
  if (checkIn && checkOut) {
    roomQuery.set("checkIn", checkIn);
    roomQuery.set("checkOut", checkOut);
  }
  const [data, reviewsResponse, cities, countries] = await Promise.all([
    getRooms(id, roomQuery),
    fetch(`${BACKEND_URL}/api/hotels/${encodeURIComponent(id)}/reviews?page=${reviewPage}&limit=10`, { cache: "no-store" }),
    getCities(),
    getCountries(),
  ]);
  if (!data) notFound();
  const { hotel } = data;
  const reviews: Page<Review> | null = reviewsResponse.ok ? await reviewsResponse.json() : null;
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const available = data.rooms.filter((r) => (r.availableRooms ?? 0) > 0);
  const place = `${cities.find((c) => c.code === hotel.cityCode)?.name ?? hotel.cityCode}, ${countries.find((c) => c.code === hotel.countryCode)?.name ?? hotel.countryCode}`;
  const pageParams = Object.fromEntries(Object.entries(q).map(([k, v]) => [k, str(v)]));

  return (
    <div className="space-y-10">
      <section
        className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-14 text-white ring-1 ring-white/10 sm:px-12 sm:py-20"
      >
        <PhotoBackdrop photo={cityPhoto(hotel.cityCode)} priority />
        <div className="absolute right-5 top-5 z-10 sm:right-8 sm:top-8">
          <FavouriteButton targetType="hotel" targetId={hotel.id} tone="hero" />
        </div>
        <div className="relative max-w-3xl space-y-4">
          <Eyebrow tone="hero">{place}</Eyebrow>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{hotel.name}</h1>
          <div className="flex flex-wrap items-center gap-3">
            <Stars count={hotel.starClass} />
            <RatingPill rating={hotel.averageRating} count={hotel.reviewCount} />
          </div>
          <p className="text-white/75">{hotel.address}</p>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-8">
          <Card title="About this stay">
            <p className="text-muted">{hotel.description}</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {hotel.amenities.map((a) => (
                <li key={a} className="rounded-full border border-line bg-surface-2 px-3 py-1 text-sm text-ink">
                  {a}
                </li>
              ))}
            </ul>
          </Card>

          <section id="rooms" className="scroll-mt-24 space-y-4">
            <h2 className="font-display text-2xl font-semibold">{nights ? `Rooms for ${shortDate(checkIn)} – ${shortDate(checkOut)}` : "Rooms"}</h2>
            <Card>
              <StayForm hotelId={hotel.id} initial={{ checkIn, checkOut, guests }} />
            </Card>
            {!nights ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {data.rooms.map((r) => (
                  <li key={r.id} className="rounded-2xl border border-line bg-surface p-5">
                    <p className="font-display text-lg font-semibold">{r.name}</p>
                    <p className="text-sm text-muted">
                      {r.type} · {r.beds} bed{r.beds === 1 ? "" : "s"} · sleeps {r.capacity}
                    </p>
                  </li>
                ))}
              </ul>
            ) : available.length ? (
              <RoomPicker hotelId={hotel.id} rooms={available} checkIn={checkIn} checkOut={checkOut} guests={guests} nights={nights} />
            ) : (
              <EmptyState title="No rooms free for these dates" description="Try other dates; availability changes as guests book and cancel." />
            )}
          </section>

          <section id="reviews" className="scroll-mt-24 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">Guest reviews</h2>
              <RatingPill rating={hotel.averageRating} count={hotel.reviewCount} />
            </div>
            {!reviews || reviews.items.length === 0 ? (
              <EmptyState title="No reviews yet" description="Guests can review the hotel after a completed stay." />
            ) : (
              <>
                <ul className="space-y-3">
                  {reviews.items.map((r) => (
                    <li key={r._id} className="rounded-2xl border border-line bg-surface p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium">{r.author}</p>
                        <p className="text-sm text-accent" aria-label={`${r.rating} out of 5`}>
                          {"★".repeat(r.rating)}
                          <span className="text-line">{"★".repeat(5 - r.rating)}</span>
                        </p>
                      </div>
                      {r.text && <p className="mt-2 text-sm text-muted">{r.text}</p>}
                      {r.reply?.text && (
                        <div className="mt-3 rounded-xl border-l-2 border-accent bg-surface-2 px-4 py-3">
                          <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent-ink">Reply from {hotel.name}</p>
                          <p className="mt-1 text-sm text-ink">{r.reply.text}</p>
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-muted">{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                        <ReportButton targetType="review" targetId={r._id} className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline" />
                      </div>
                    </li>
                  ))}
                </ul>
                <Pagination basePath={`/hotels/${hotel.id}`} params={pageParams} page={reviews.page} totalPages={reviews.totalPages} pageKey="reviewPage" />
              </>
            )}
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <Card title="Good to know">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-[0.12em] text-muted">Check-in</dt>
                <dd className="mt-1 font-display text-xl">from {hotel.checkInTime}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.12em] text-muted">Check-out</dt>
                <dd className="mt-1 font-display text-xl">by {hotel.checkOutTime}</dd>
              </div>
            </dl>
            <h3 className="mt-6 text-xs font-medium uppercase tracking-[0.12em] text-muted">Cancellation</h3>
            <ul className="mt-2 space-y-1 text-sm text-ink">
              {describeTiers(hotelTiers(hotel.cancellationTiers), "check-in").map((line) => (
                <li key={line} className="flex gap-2">
                  <span className="text-accent">—</span>
                  {line}
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
