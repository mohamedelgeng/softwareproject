import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { RemoveFavourite } from "@/components/favourites/remove-favourite";
import { Stars } from "@/components/hotels/hotel-bits";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { cityPhoto } from "@/lib/destinations";
import { shortDate } from "@/lib/format";
import { getCities } from "@/lib/server/reference";
import { backendFetch, requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "Saved" };

type Fav = {
  targetType: "hotel" | "itinerary";
  targetId: string;
  savedAt: string;
  available: boolean;
  hotel?: { id: string; name: string; cityCode: string; starClass: number; averageRating: number; reviewCount: number; image: string | null } | null;
  itinerary?: { id: string; title: string; startDate: string; dayCount: number; cities: string[]; image: string | null; author: string } | null;
};
type FavPage = { items: Fav[]; page: number; totalPages: number; totalItems: number; counts: { hotel: number; itinerary: number } };

const TABS = [
  { key: "", label: "Everything" },
  { key: "hotel", label: "Stays" },
  { key: "itinerary", label: "Itineraries" },
] as const;

/** BON-02: the traveller's saved hotels and public itineraries. SSR per request. */
export default async function FavouritesPage({ searchParams }: PageProps<"/favourites">) {
  await requireUser({ roles: ["user"] });
  const q = await searchParams;
  const type = q.type === "hotel" || q.type === "itinerary" ? q.type : "";
  const page = Math.max(1, Number.parseInt(String(q.page ?? ""), 10) || 1);
  const [result, cities] = await Promise.all([backendFetch<FavPage>(`/favourites?page=${page}&limit=10${type ? `&type=${type}` : ""}`), getCities()]);
  const cityName = (code: string) => cities.find((c) => c.code === code)?.name ?? code.toUpperCase();

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Your collection" title="Saved for later" description="Stays and itineraries you saved. Tap the heart on any hotel or public itinerary to add it here." />
      <nav aria-label="Filter" className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const count = result.ok ? (t.key ? result.data.counts[t.key] : result.data.counts.hotel + result.data.counts.itinerary) : null;
          return (
            <Link
              key={t.key || "all"}
              href={t.key ? `/favourites?type=${t.key}` : "/favourites"}
              aria-current={type === t.key ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-sm ${type === t.key ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
            >
              {t.label}
              {count != null && <span className="ml-1.5 tabular-nums opacity-70">{count}</span>}
            </Link>
          );
        })}
      </nav>

      {!result.ok ? (
        <Alert tone="error">{result.messages[0] ?? "Your saved items could not be loaded."}</Alert>
      ) : result.data.items.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          description="Find a stay you love or an itinerary that inspires you, and save it with the heart."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink href="/hotels">Browse stays</ButtonLink>
              <ButtonLink href="/explore" variant="secondary">
                Explore itineraries
              </ButtonLink>
            </div>
          }
        />
      ) : (
        <>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {result.data.items.map((f) => {
              const href = f.targetType === "hotel" ? `/hotels/${f.targetId}` : `/explore/${f.targetId}`;
              const photo = f.hotel?.image ?? f.itinerary?.image ?? cityPhoto(f.hotel?.cityCode ?? f.itinerary?.cities[0])?.src ?? null;
              return (
                <li key={`${f.targetType}:${f.targetId}`} className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
                  <div className="relative aspect-[4/3] bg-hero">
                    {photo && f.available && <Image src={photo} alt="" fill unoptimized className="object-cover transition-transform duration-700 group-hover:scale-105" />}
                    <span className="absolute inset-0 bg-gradient-to-t from-hero/70 via-transparent to-transparent" aria-hidden />
                    <span className="absolute left-4 top-4 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-hero">{f.targetType === "hotel" ? "Stay" : "Itinerary"}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    {!f.available ? (
                      <>
                        <p className="font-medium text-muted">No longer available</p>
                        <p className="mt-1 text-sm text-muted">This {f.targetType === "hotel" ? "hotel was removed" : "itinerary is no longer public"}.</p>
                      </>
                    ) : f.hotel ? (
                      <>
                        <Link href={href} className="font-display text-xl font-semibold text-ink after:absolute after:inset-0 hover:underline">
                          {f.hotel.name}
                        </Link>
                        <p className="mt-1 flex items-center gap-2 text-sm text-muted">
                          {cityName(f.hotel.cityCode)} · <Stars count={f.hotel.starClass} />
                        </p>
                        <p className="mt-1 text-sm text-muted">{f.hotel.reviewCount ? `${f.hotel.averageRating.toFixed(1)} / 5 · ${f.hotel.reviewCount} review${f.hotel.reviewCount === 1 ? "" : "s"}` : "No reviews yet"}</p>
                      </>
                    ) : f.itinerary ? (
                      <>
                        <Link href={href} className="font-display text-xl font-semibold text-ink after:absolute after:inset-0 hover:underline">
                          {f.itinerary.title}
                        </Link>
                        <p className="mt-1 text-sm text-muted">
                          {f.itinerary.dayCount} day{f.itinerary.dayCount === 1 ? "" : "s"} · by {f.itinerary.author}
                        </p>
                        <p className="mt-1 truncate text-sm text-ink">{f.itinerary.cities.map(cityName).join(" → ")}</p>
                      </>
                    ) : null}
                    <div className="relative z-10 mt-auto flex items-center justify-between pt-4 text-xs text-muted">
                      <span>Saved {shortDate(f.savedAt.slice(0, 10))}</span>
                      <RemoveFavourite targetType={f.targetType} targetId={f.targetId} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination basePath="/favourites" params={type ? { type } : {}} page={result.data.page} totalPages={result.data.totalPages} />
        </>
      )}
    </div>
  );
}
