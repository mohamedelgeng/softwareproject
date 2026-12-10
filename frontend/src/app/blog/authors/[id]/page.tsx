import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PostCard } from "@/components/blog/bits";
import { Eyebrow } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { monthYear, type Post } from "@/lib/blog";
import { cityPhoto, countryPhoto } from "@/lib/destinations";
import { shortDate } from "@/lib/format";
import { endDate, isoDay, type PublicItinerary } from "@/lib/itineraries";
import { getCities, getCountries } from "@/lib/server/reference";
import type { Page } from "@/lib/types";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

type AuthorPage = { author: { _id: string; name: string; createdAt: string }; posts: Page<Post>; publicItineraries: PublicItinerary[] };

async function getAuthor(id: string, page = 1): Promise<AuthorPage | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const response = await fetch(`${BACKEND_URL}/api/blog/authors/${id}?page=${page}&limit=10`, { cache: "no-store" }).catch(() => null);
  return response?.ok ? response.json() : null;
}

export async function generateMetadata({ params }: PageProps<"/blog/authors/[id]">): Promise<Metadata> {
  const data = await getAuthor((await params).id);
  return data ? { title: data.author.name, description: `Travel stories and itineraries by ${data.author.name}.` } : { title: "Author" };
}

/**
 * BLG-12: a public author page with the author's name, join date, published posts and public
 * itineraries. Deactivated accounts have no page. Dynamic SSR (posts are paginated by query).
 */
export default async function AuthorPageView({ params, searchParams }: PageProps<"/blog/authors/[id]">) {
  const { id } = await params;
  const page = Math.max(1, Number.parseInt(String((await searchParams).page ?? ""), 10) || 1);
  const [data, cities, countries] = await Promise.all([getAuthor(id, page), getCities(), getCountries()]);
  if (!data) notFound();
  const { author, posts, publicItineraries } = data;
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const countryName = new Map(countries.map((c) => [c.code, c.name]));
  const places = [...new Set(publicItineraries.flatMap((it) => it.countryCodes))].map((c) => countryName.get(c) ?? c);

  return (
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-12 text-white ring-1 ring-white/10 sm:px-12 sm:py-16">
        <span className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-hero-accent/15 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-6">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-hero-accent font-display text-4xl font-semibold text-hero ring-4 ring-white/10 sm:h-24 sm:w-24 sm:text-5xl">{author.name.charAt(0).toUpperCase()}</span>
          <div className="space-y-2">
            <Eyebrow tone="hero">Traveller</Eyebrow>
            <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{author.name}</h1>
            <p className="text-white/70">
              Member since {monthYear(author.createdAt)} · {posts.totalItems} {posts.totalItems === 1 ? "story" : "stories"} · {publicItineraries.length} public itinerar{publicItineraries.length === 1 ? "y" : "ies"}
            </p>
            {places.length > 0 && <p className="text-sm text-white/60">Has planned trips to {places.join(", ")}</p>}
          </div>
        </div>
      </section>

      <section aria-labelledby="stories" className="space-y-6">
        <div className="space-y-2">
          <Eyebrow>Journal</Eyebrow>
          <h2 id="stories" className="font-display text-3xl font-semibold tracking-tight">
            Stories
          </h2>
        </div>
        {posts.items.length === 0 ? (
          <p className="text-muted">{author.name} has not published a story yet.</p>
        ) : (
          <>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {posts.items.map((p) => (
                <li key={p._id}>
                  <PostCard post={p} showAuthor={false} />
                </li>
              ))}
            </ul>
            <Pagination basePath={`/blog/authors/${author._id}`} params={{}} page={posts.page} totalPages={posts.totalPages} />
          </>
        )}
      </section>

      <section aria-labelledby="itineraries" className="space-y-6">
        <div className="space-y-2">
          <Eyebrow>Itineraries</Eyebrow>
          <h2 id="itineraries" className="font-display text-3xl font-semibold tracking-tight">
            Public itineraries
          </h2>
        </div>
        {publicItineraries.length === 0 ? (
          <p className="text-muted">{author.name} has not shared an itinerary yet.</p>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {publicItineraries.map((it) => {
              const stops = [...new Set(it.days.map((d) => d.cityCode))].map((c) => cityName.get(c) ?? c);
              return (
                <li key={it._id}>
                  <Link
                    href={`/explore/${it._id}`}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-float"
                  >
                    <div className="relative flex min-h-36 flex-col justify-end overflow-hidden bg-hero px-6 py-5 text-white">
                      <PhotoBackdrop photo={cityPhoto(it.days[0]?.cityCode) ?? countryPhoto(it.countryCodes[0])} overlay="tile" zoomOnHover sizes="(min-width: 768px) 50vw, 100vw" />
                      <p className="relative text-xs uppercase tracking-[0.18em] text-hero-accent">{it.countryCodes.map((c) => countryName.get(c) ?? c).join(" · ")}</p>
                      <h3 className="relative mt-2 font-display text-2xl font-semibold tracking-tight">{it.title}</h3>
                    </div>
                    <div className="px-6 py-4 text-sm">
                      <p className="text-muted">
                        {it.days.length} day{it.days.length === 1 ? "" : "s"}
                        {it.days.length ? ` · ${shortDate(isoDay(it.startDate))} – ${shortDate(endDate(it))}` : ""}
                      </p>
                      {stops.length > 0 && <p className="mt-1 text-ink">{stops.join(" → ")}</p>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
