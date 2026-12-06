import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import type { FlightDetail } from "@/lib/flights";
import { requireUser } from "@/lib/server/session";
import { BookingForm, type Leg } from "./booking-form";

export const metadata: Metadata = { title: "Passenger details" };

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const count = (v: string | string[] | undefined, min: number) => Math.max(min, Math.min(9, Number.parseInt(str(v), 10) || min));

async function getFlight(id: string): Promise<FlightDetail | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const response = await fetch(`${BACKEND_URL}/api/flights/${id}`, { cache: "no-store" });
  return response.ok ? response.json() : null;
}

/**
 * FLT-19, FLT-21, PAY-02. Only registered users book (guests are sent to sign in and
 * brought back here, ACC-10). Dynamic SSR: prices and seats are read for this request.
 */
export default async function BookFlightPage({ searchParams }: PageProps<"/flights/book">) {
  const user = await requireUser();
  const params = await searchParams;

  if (user.role !== "user") {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <Alert tone="warning" title="Bookings need a traveller account">
          Administrator and moderator accounts cannot book flights. Sign in with a registered traveller account to book.
        </Alert>
        <ButtonLink href="/flights" variant="secondary">
          Back to search
        </ButtonLink>
      </div>
    );
  }

  const requested = [{ id: str(params.flight), cabin: str(params.cabin) }];
  if (str(params.returnFlight)) requested.push({ id: str(params.returnFlight), cabin: str(params.returnCabin) });
  const flights = await Promise.all(requested.map((r) => getFlight(r.id)));
  const legs: Leg[] = [];
  for (const [i, flight] of flights.entries()) {
    const cabin = flight?.cabins.find((c) => c.category === requested[i].cabin);
    if (!flight || !cabin || flight.status !== "Scheduled") {
      return (
        <div className="mx-auto max-w-lg space-y-4">
          <Alert tone="error" title="This flight can no longer be booked">
            It may have been cancelled, departed or sold out in the chosen cabin. Search again for current availability.
          </Alert>
          <ButtonLink href="/flights">Search flights</ButtonLink>
        </div>
      );
    }
    legs.push({ flight, cabin });
  }

  const party = { adults: count(params.adults, 1), children: count(params.children, 0), infants: count(params.infants, 0) };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Flights" title="Book your flight" description="Enter each passenger as on their passport or ID, then review and confirm." />
      <BookingForm legs={legs} party={party} />
    </div>
  );
}
