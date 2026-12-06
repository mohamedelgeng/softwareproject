/** Small, shared pieces of hotel UI. */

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
export function HotelBadge({ name, index, stars }: { name: string; index: number; stars: number }) {
  const monogram = name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <div className={`relative flex min-h-36 items-center justify-center overflow-hidden bg-gradient-to-br text-white ${WASHES[index % WASHES.length]}`} aria-hidden>
      <span
        className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full opacity-30 blur-2xl"
        style={{ background: "radial-gradient(circle, rgb(226 197 143), transparent 70%)" }}
      />
      <span className="font-display text-5xl font-semibold tracking-wide text-white/90">{monogram}</span>
      <span className="absolute bottom-3 text-xs tracking-[0.3em] text-hero-accent">{"★".repeat(stars)}</span>
    </div>
  );
}
