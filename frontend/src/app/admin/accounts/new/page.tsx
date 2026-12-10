import type { Metadata } from "next";
import { ModeratorForm } from "@/components/admin/moderator-form";
import { PageHeader } from "@/components/ui/card";
import type { ProvidersPage } from "@/lib/admin";
import { getCities } from "@/lib/server/reference";
import { backendFetch } from "@/lib/server/session";

export const metadata: Metadata = { title: "Create moderator" };

/** ACC-13: create a moderator for an active hotel or airline that has none yet. Dynamic SSR + client form. */
export default async function NewModeratorPage({ searchParams }: PageProps<"/admin/accounts/new">) {
  const q = await searchParams;
  const [hotels, airlines, cities] = await Promise.all([
    backendFetch<ProvidersPage>("/admin/providers?type=hotel&status=active&unassigned=true&limit=50"),
    backendFetch<ProvidersPage>("/admin/providers?type=airline&status=active&unassigned=true&limit=50"),
    getCities(),
  ]);
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const hotelOptions = hotels.ok ? hotels.data.items.map((h) => ({ id: h.id, name: h.name, detail: `${h.starClass}★ · ${cityName.get(h.cityCode ?? "") ?? h.cityCode}` })) : [];
  const airlineOptions = airlines.ok ? airlines.data.items.map((a) => ({ id: a.id, name: a.name, detail: a.code ?? "" })) : [];
  const type = q.type === "airline" ? "airline" : "hotel";
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Accounts" title="Create moderator" description="A moderator manages one hotel or one airline: its profile, policies, rooms or flights and bookings." />
      <ModeratorForm hotels={hotelOptions} airlines={airlineOptions} initialType={type} initialProvider={typeof q.provider === "string" ? q.provider : undefined} />
    </div>
  );
}
