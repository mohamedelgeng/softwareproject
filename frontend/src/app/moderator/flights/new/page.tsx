import type { Metadata } from "next";
import { FlightForm } from "@/components/moderator/flight-form";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/card";
import type { Airline } from "@/lib/moderator";
import { getAirportOptions, getAirports, getCities } from "@/lib/server/reference";
import { backendFetch } from "@/lib/server/session";
import { requireProvider } from "../../guard";

export const metadata: Metadata = { title: "Schedule a flight" };

/** FLT-03, FLT-04: schedule a new flight. SSR per request. */
export default async function NewFlightPage() {
  await requireProvider("airline");
  const [airline, options, airports, cities] = await Promise.all([backendFetch<Airline>("/airlines/me"), getAirportOptions(), getAirports(), getCities()]);
  const cityName = new Map(cities.map((c) => [c.code, c.name]));
  const zones = Object.fromEntries(airports.map((a) => [a.iataCode, { city: cityName.get(a.cityCode) ?? a.cityCode, timeZone: a.timeZone }]));
  return (
    <div>
      <PageHeader eyebrow="Flights" title="Schedule a flight" description="Only airports from the official list can be used. The flight opens for booking as soon as it is saved." />
      {airline.ok ? <FlightForm airports={options} zones={zones} airlineCode={airline.data.code} /> : <Alert tone="error">{airline.messages[0] ?? "Your airline could not be loaded."}</Alert>}
    </div>
  );
}
