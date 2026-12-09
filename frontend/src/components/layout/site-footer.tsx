import Link from "next/link";
import { Wordmark } from "./site-header";

/** Site footer: brand, main sections and a short note on payments and data. */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-3 sm:px-6">
        <div className="space-y-3">
          <Wordmark className="text-ink" />
          <p className="max-w-xs text-sm text-muted">Flights, stays and day-by-day plans, carefully put together in one place.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-2 text-sm">
          <p className="col-span-2 text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">Explore</p>
          <Link href="/flights" className="text-muted hover:text-ink">
            Flights
          </Link>
          <Link href="/hotels" className="text-muted hover:text-ink">
            Stays
          </Link>
          <Link href="/explore" className="text-muted hover:text-ink">
            Explore itineraries
          </Link>
          <Link href="/blog" className="text-muted hover:text-ink">
            Travel stories
          </Link>
          <Link href="/itineraries" className="text-muted hover:text-ink">
            My plans
          </Link>
          <Link href="/blog/mine" className="text-muted hover:text-ink">
            My stories
          </Link>
          <Link href="/account" className="text-muted hover:text-ink">
            Your account
          </Link>
          <Link href="/bookings" className="text-muted hover:text-ink">
            My trips
          </Link>
          <Link href="/register" className="text-muted hover:text-ink">
            Create account
          </Link>
        </nav>
        <div className="space-y-2 text-sm text-muted">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-accent-ink">Secure by design</p>
          <p>Payments are processed by Stripe; card details never reach our servers. All prices are in USD.</p>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted sm:px-6">Software Project I · Winter 2026 · Demo data is fictional ·{" "}
          <Link href="/credits" className="underline-offset-2 hover:text-ink hover:underline">
            Photo credits
          </Link>
        </p>
      </div>
    </footer>
  );
}
