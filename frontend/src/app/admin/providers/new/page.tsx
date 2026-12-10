import type { Metadata } from "next";
import { ProviderForm } from "@/components/admin/provider-form";
import { PageHeader } from "@/components/ui/card";
import { getCities, getCountries } from "@/lib/server/reference";

export const metadata: Metadata = { title: "Add provider" };

/** FLT-01 / HTL-01: the admin adds a hotel or an airline. Dynamic SSR + client form. */
export default async function NewProviderPage({ searchParams }: PageProps<"/admin/providers/new">) {
  const q = await searchParams;
  const type = q.type === "airline" ? "airline" : "hotel";
  const [cities, countries] = await Promise.all([getCities(), getCountries()]);
  const countryName = new Map(countries.map((c) => [c.code, c.name]));
  const options = cities.map((c) => ({ ...c, country: countryName.get(c.countryCode) ?? c.countryCode })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Providers" title={type === "airline" ? "Add an airline" : "Add a hotel"} description="After adding it, create its moderator so they can manage it." />
      <ProviderForm type={type} cities={options} />
    </div>
  );
}
