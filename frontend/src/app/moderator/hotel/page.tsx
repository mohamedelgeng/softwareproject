import type { Metadata } from "next";
import { HotelForm } from "@/components/moderator/hotel-form";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/card";
import type { ModHotel, ModRoom } from "@/lib/moderator";
import { getCities, getCountries } from "@/lib/server/reference";
import { backendFetch } from "@/lib/server/session";
import { requireProvider } from "../guard";

export const metadata: Metadata = { title: "Hotel & policies" };

/** HTL-01, HTL-09, HTL-10: hotel profile, check-in/out times and cancellation policy. SSR per request. */
export default async function HotelPage() {
  const { providerId } = await requireProvider("hotel");
  const [result, cities, countries] = await Promise.all([backendFetch<{ hotel: ModHotel; rooms: ModRoom[] }>(`/hotels/${providerId}/manage`), getCities(), getCountries()]);
  const country = new Map(countries.map((c) => [c.code, c.name]));
  const options = cities.map((c) => ({ ...c, country: country.get(c.countryCode) ?? c.countryCode })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div>
      <PageHeader eyebrow="Hotel" title="Hotel & policies" description="Your profile, photos, stay times and cancellation rules." />
      {result.ok ? <HotelForm hotel={result.data.hotel} cities={options} /> : <Alert tone="error">{result.messages[0] ?? "Your hotel could not be loaded."}</Alert>}
    </div>
  );
}
