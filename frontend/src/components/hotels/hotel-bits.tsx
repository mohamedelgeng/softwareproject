/** Small, shared pieces of hotel UI. */
import { PhotoBackdrop } from "@/components/ui/photo-backdrop";
import { cityPhoto } from "@/lib/destinations";

const WASHES = [
  "from-[#1d3557] to-[#0f1a2c]",
  "from-[#5c3d1e] to-[#1f150b]",
  "from-[#1f4e4a] to-[#0c1d1c]",
  "from-[#3b2a4f] to-[#140e1d]",
  "from-[#4a3a1a] to-[#18120a]",
  "from-[#5a2e2e] to-[#1c0e0e]",
];

/** Star class, with a text alternative for screen readers. */
export function Stars({ count }: { count: number }) {
  return (
    <span className="text-sm tracking-[0.15em] text-accent" aria-label={`${count}-star hotel`} title={`${count}-star hotel`}>
      {"★".repeat(count)}
      <span className="text-line">{"★".repeat(Math.max(0, 5 - count))}</span>
    </span>
  );
}

/** Guest rating (HTL-24): average out of 5 and the number of ratings, or "New" when unrated. */
export function RatingPill({ rating, count }: { rating: number; count: number }) {
  if (!count) return <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">New · no reviews yet</span>;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-2.5 py-0.5 text-xs font-medium text-on-brand">
      {rating.toFixed(1)}
      <span className="font-normal opacity-80">
        · {count} review{count === 1 ? "" : "s"}
      </span>
    </span>
  );
}

/** Decorative panel for a hotel without photos: a colour wash with its monogram and stars. */
/** The hotel's monogram over a photo of its city (no hotel photos exist in the demo data). */
export function HotelBadge({ name, index, stars, cityCode }: { name: string; index: number; stars: number; cityCode?: string }) {
  const monogram = name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <div className={`group relative flex min-h-40 items-center justify-center overflow-hidden bg-gradient-to-br text-white ${WASHES[index % WASHES.length]}`} aria-hidden>
      <PhotoBackdrop photo={cityPhoto(cityCode)} overlay="soft" sizes="(min-width: 640px) 14rem, 100vw" zoomOnHover />
      <span
        className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-30 blur-2xl"
        style={{ background: "radial-gradient(circle, rgb(226 197 143), transparent 70%)" }}
      />
      <span className="relative font-display text-5xl font-semibold tracking-wide text-white drop-shadow-[0_2px_8px_rgb(0_0_0/0.5)]">{monogram}</span>
      <span className="absolute bottom-3 text-xs tracking-[0.3em] text-hero-accent drop-shadow">{"★".repeat(stars)}</span>
    </div>
  );
}
