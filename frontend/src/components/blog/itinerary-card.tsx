import Image from "next/image";
import Link from "next/link";
import { cityPhoto } from "@/lib/destinations";
import type { ItineraryCard } from "@/lib/blog";
import { shortDate } from "@/lib/format";

/** BLG-13: the itinerary an author attached to a story, linking to its public page. */
export function AttachedItinerary({ itinerary, cityName }: { itinerary: ItineraryCard; cityName: (code: string) => string }) {
  const photo = itinerary.image ?? cityPhoto(itinerary.cities[0] ?? "")?.src ?? null;
  return (
    <Link href={`/explore/${itinerary.id}`} className="group grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-shadow hover:shadow-float sm:grid-cols-[14rem_minmax(0,1fr)]">
      <span className="relative block aspect-[16/9] bg-hero sm:aspect-auto">
        {photo && <Image src={photo} alt="" fill unoptimized className="object-cover transition-transform duration-700 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-hero/60 to-transparent" aria-hidden />
      </span>
      <span className="block p-5 sm:p-6">
        <span className="text-xs font-medium uppercase tracking-[0.18em] text-accent-ink">The itinerary behind this story</span>
        <span className="mt-1.5 block font-display text-2xl font-semibold text-ink group-hover:underline">{itinerary.title}</span>
        <span className="mt-1 block text-sm text-muted">
          {itinerary.dayCount} day{itinerary.dayCount === 1 ? "" : "s"} · from {shortDate(itinerary.startDate)}
        </span>
        {itinerary.cities.length > 0 && <span className="mt-3 block text-sm text-ink">{itinerary.cities.map(cityName).join(" → ")}</span>}
        <span className="mt-4 inline-block text-sm font-medium text-accent-ink">Open the day-by-day plan →</span>
      </span>
    </Link>
  );
}
