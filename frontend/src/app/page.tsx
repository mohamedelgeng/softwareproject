import { HeroActions } from "./hero-actions";

/**
 * Static page: it reads no request data, so Next.js prerenders it at build time.
 * Only the banner buttons depend on the visitor, and they render in the browser.
 */
export default function HomePage() {
  const features = [
    { title: "Flights", text: "Search one-way and round trips, compare cabins and prices, and book with secure payment." },
    { title: "Hotels", text: "Find rooms for your dates and guests, book several rooms at once, and review your stay." },
    { title: "Itineraries", text: "Plan your trip day by day with activities and budgets, converted to your currency." },
    { title: "Travel blog", text: "Share your experiences, read other travellers' stories and discover public itineraries." },
  ];

  return (
    <div className="space-y-12">
      <section className="rounded-2xl bg-hero px-6 py-14 text-white sm:px-12">
        <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Plan, book and share your trips in one place.</h1>
        <p className="mt-4 max-w-xl text-white/85">
          Flights, hotels, day-by-day itineraries with budgets, and a community of travellers sharing what they found.
        </p>
        <HeroActions />
      </section>

      <section aria-labelledby="features" className="space-y-4">
        <h2 id="features" className="text-xl font-semibold">
          What you can do
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <li key={feature.title} className="rounded-xl border border-line bg-surface p-5">
              <h3 className="font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm text-muted">{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
