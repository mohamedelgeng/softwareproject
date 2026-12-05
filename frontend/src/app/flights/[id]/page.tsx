import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card, PageHeader } from "@/components/ui/card";
import { describeTiers, flightTiers, type FlightDetail } from "@/lib/flights";
import { money } from "@/lib/format";
import { FlightTimes } from "../flight-summary";
import { BookFromDetails } from "./book-from-details";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

async function getFlight(id: string): Promise<FlightDetail | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const response = await fetch(`${BACKEND_URL}/api/flights/${id}`, { cache: "no-store" });
  return response.ok ? response.json() : null;
}

export async function generateMetadata({ params }: PageProps<"/flights/[id]">): Promise<Metadata> {
  const flight = await getFlight((await params).id);
  return { title: flight ? `${flight.flightNumber} ${flight.departureAirport.iataCode} → ${flight.arrivalAirport.iataCode}` : "Flight" };
}

/** FLT-17. Dynamic SSR: seats remaining change with every booking. */
export default async function FlightDetailsPage({ params }: PageProps<"/flights/[id]">) {
  const flight = await getFlight((await params).id);
  if (!flight) notFound();
  const bookable = flight.status === "Scheduled" && flight.cabins.some((c) => c.seatsRemaining > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${flight.departureAirport.iataCode} → ${flight.arrivalAirport.iataCode}`}
        description={`${flight.airline.name} (${flight.airline.code}) · Flight ${flight.flightNumber}`}
      />
      {flight.status !== "Scheduled" && <Alert tone="warning">This flight is {flight.status.toLowerCase()} and can no longer be booked.</Alert>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Schedule">
            <FlightTimes
              departureCode={flight.departureAirport.iataCode}
              arrivalCode={flight.arrivalAirport.iataCode}
              departureLocal={flight.departureLocalDateTime}
              arrivalLocal={flight.arrivalLocalDateTime}
              durationMinutes={flight.durationMinutes}
            />
            <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">From</dt>
                <dd>
                  {flight.departureAirport.name} ({flight.departureAirport.timeZone})
                </dd>
              </div>
              <div>
                <dt className="text-muted">To</dt>
                <dd>
                  {flight.arrivalAirport.name} ({flight.arrivalAirport.timeZone})
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="Cabins">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[30rem] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="py-2 font-medium">Cabin</th>
                    <th className="py-2 font-medium">Price per seat</th>
                    <th className="py-2 font-medium">Seats left</th>
                    <th className="py-2 font-medium">Free baggage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {flight.cabins.map((cabin) => (
                    <tr key={cabin.category}>
                      <td className="py-2 font-medium">{cabin.category}</td>
                      <td className="py-2">{money(cabin.price)}</td>
                      <td className="py-2">{cabin.seatsRemaining}</td>
                      <td className="py-2 text-muted">
                        {cabin.freeBaggageBags} bag{cabin.freeBaggageBags === 1 ? "" : "s"}, up to {cabin.maxBagWeightKg} kg each
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted">Children pay the full fare. Infants (under 2) pay 10% of the fare and sit on an adult&apos;s lap.</p>
          </Card>

          <Card title="Airline policies">
            <h3 className="text-sm font-semibold">Extra baggage</h3>
            <p className="mt-1 text-sm text-muted">
              {flight.airline.maxExtraBags > 0
                ? `Up to ${flight.airline.maxExtraBags} extra bag${flight.airline.maxExtraBags === 1 ? "" : "s"} per passenger at ${money(flight.airline.extraBagPrice)} each, with the same weight limit as the cabin's free baggage.`
                : "This airline does not sell extra baggage."}
            </p>
            <h3 className="mt-4 text-sm font-semibold">Cancellation</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
              {describeTiers(flightTiers(flight.airline.cancellationTiers)).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </Card>
        </div>

        <div>
          <Card title="Book this flight">
            {bookable ? <BookFromDetails flightId={flight.id} cabins={flight.cabins} /> : <p className="text-sm text-muted">No seats can be booked on this flight.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
