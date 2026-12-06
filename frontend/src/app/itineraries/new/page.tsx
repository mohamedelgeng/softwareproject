import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { DetailsForm } from "@/components/itineraries/details-form";
import { getCountries } from "@/lib/server/reference";
import { requireUser } from "@/lib/server/session";

export const metadata: Metadata = { title: "New itinerary" };

/** ITN-01: create a private itinerary. Dynamic SSR (signed-in users only). */
export default async function NewItineraryPage() {
  await requireUser({ roles: ["user"] });
  const countries = (await getCountries()).map((c) => ({ code: c.code, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="New itinerary" title="Where to next?" description="Name the trip and choose where and when it starts. It stays private until you choose to share it." />
      <Card>
        <DetailsForm countries={countries} />
      </Card>
    </div>
  );
}
