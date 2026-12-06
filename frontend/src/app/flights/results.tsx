"use client";

import Link from "next/link";
import { useState } from "react";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/card";
import { money } from "@/lib/format";
import type { CabinOffer, FlightResult } from "@/lib/flights";
import { FlightTimes } from "./flight-summary";

export type Party = { adults: number; children: number; infants: number };

export function bookingHref(party: Party, outbound: { flight: string; cabin: string }, inbound?: { flight: string; cabin: string }) {
  const query = new URLSearchParams({ flight: outbound.flight, cabin: outbound.cabin, adults: String(party.adults), children: String(party.children), infants: String(party.infants) });
  if (inbound) {
    query.set("returnFlight", inbound.flight);
    query.set("returnCabin", inbound.cabin);
  }
  return `/flights/book?${query.toString()}`;
}

/** Labels that help compare the results at a glance. */
type Badge = "Lowest price" | "Fastest";
const lowestFare = (f: FlightResult) => Math.min(...f.cabins.map((c) => c.price));

function badgesFor(flights: FlightResult[]): Map<string, Badge[]> {
  const badges = new Map<string, Badge[]>();
  if (flights.length < 2) return badges;
  const cheapest = flights.reduce((a, b) => (lowestFare(b) < lowestFare(a) ? b : a));
  const fastest = flights.reduce((a, b) => (b.durationMinutes < a.durationMinutes ? b : a));
  badges.set(cheapest.id, ["Lowest price"]);
  badges.set(fastest.id, [...(badges.get(fastest.id) ?? []), "Fastest"]);
  return badges;
}

function FlightCard({ flight, badges = [], children }: { flight: FlightResult; badges?: Badge[]; children: React.ReactNode }) {
  return (
    <li className="rounded-2xl border border-line bg-surface p-6 shadow-card transition-shadow hover:shadow-float">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-muted">
              <span className="font-medium text-ink">{flight.airline.name}</span> · {flight.flightNumber}
            </p>
            {badges.map((b) => (
              <span key={b} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-ink">
                {b}
              </span>
            ))}
          </div>
          <FlightTimes
            departureCode={flight.departureAirportCode}
            arrivalCode={flight.arrivalAirportCode}
            departureLocal={flight.departureLocalDateTime}
            arrivalLocal={flight.arrivalLocalDateTime}
            durationMinutes={flight.durationMinutes}
          />
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">From</p>
          <p className="font-display text-2xl font-semibold text-ink">{money(lowestFare(flight))}</p>
          <Link href={`/flights/${flight.id}`} className="text-sm text-accent-ink underline-offset-4 hover:underline">
            Flight details
          </Link>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto">{children}</div>
    </li>
  );
}

function CabinRows({ cabins, action }: { cabins: CabinOffer[]; action: (cabin: CabinOffer) => React.ReactNode }) {
  return (
    <table className="w-full min-w-[32rem] text-left text-sm">
      <thead className="text-xs uppercase tracking-[0.08em] text-muted">
        <tr>
          <th className="py-2 font-medium">Cabin</th>
          <th className="py-2 font-medium">Price per seat</th>
          <th className="py-2 font-medium">Seats left</th>
          <th className="py-2 font-medium">Free baggage</th>
          <th className="py-2" />
        </tr>
      </thead>
      <tbody className="divide-y divide-line border-t border-line">
        {cabins.map((cabin) => (
          <tr key={cabin.category}>
            <td className="py-2.5 font-medium">{cabin.category}</td>
            <td className="py-2.5">{money(cabin.price)}</td>
            <td className={`py-2.5 ${cabin.seatsRemaining <= 3 ? "font-medium text-warning" : ""}`}>
              {cabin.seatsRemaining <= 3 ? `Only ${cabin.seatsRemaining} left` : cabin.seatsRemaining}
            </td>
            <td className="py-2.5 text-muted">
              {cabin.freeBaggageBags} × {cabin.maxBagWeightKg} kg
            </td>
            <td className="py-2.5 text-right">{action(cabin)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** FLT-11: one-way results; choosing a cabin continues to booking (sign-in first if needed). */
export function OneWayResults({ flights, party }: { flights: FlightResult[]; party: Party }) {
  if (!flights.length) {
    return <EmptyState title="No flights found" description="Try another date, fewer passengers, a different cabin or a wider price range." />;
  }
  const badges = badgesFor(flights);
  return (
    <ul className="space-y-4">
      {flights.map((flight) => (
        <FlightCard key={flight.id} flight={flight} badges={badges.get(flight.id)}>
          <CabinRows
            cabins={flight.cabins}
            action={(cabin) => (
              <ButtonLink href={bookingHref(party, { flight: flight.id, cabin: cabin.category })} className="px-4 py-1.5">
                Select
              </ButtonLink>
            )}
          />
        </FlightCard>
      ))}
    </ul>
  );
}

type Choice = { flight: string; cabin: string; price: number } | null;

/** FLT-12(a): pick an outbound and a return flight, booked together as one booking. */
export function RoundTripResults({ outbound, inbound, party }: { outbound: FlightResult[]; inbound: FlightResult[]; party: Party }) {
  const [out, setOut] = useState<Choice>(null);
  const [back, setBack] = useState<Choice>(null);

  if (!outbound.length || !inbound.length) {
    return (
      <EmptyState
        title="No flights found"
        description={!outbound.length ? "There are no outbound flights for this search." : "There are no return flights for this search. Try another return date."}
      />
    );
  }

  const list = (flights: FlightResult[], chosen: Choice, choose: (c: Choice) => void, name: string) => {
    const badges = badgesFor(flights);
    return (
      <ul className="space-y-4">
        {flights.map((flight) => (
          <FlightCard key={flight.id} flight={flight} badges={badges.get(flight.id)}>
            <CabinRows
              cabins={flight.cabins}
              action={(cabin) => {
                const selected = chosen?.flight === flight.id && chosen.cabin === cabin.category;
                return (
                  <label className={buttonClass(selected ? "primary" : "secondary", "cursor-pointer px-4 py-1.5")}>
                    <input
                      type="radio"
                      name={name}
                      className="sr-only"
                      checked={selected}
                      onChange={() => choose({ flight: flight.id, cabin: cabin.category, price: cabin.price })}
                    />
                    {selected ? "Selected" : "Select"}
                  </label>
                );
              }}
            />
          </FlightCard>
        ))}
      </ul>
    );
  };

  return (
    <div className="space-y-10 pb-24">
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold">1. Outbound flight</h2>
        {list(outbound, out, setOut, "outbound")}
      </section>
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold">2. Return flight</h2>
        {list(inbound, back, setBack, "return")}
      </section>
      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-float backdrop-blur">
        <p className="text-sm">
          {out && back ? (
            <>
              Both flights from <span className="font-display text-lg font-semibold">{money(out.price + back.price)}</span> per passenger
            </>
          ) : (
            <span className="text-muted">Select one outbound and one return flight to continue.</span>
          )}
        </p>
        {out && back ? (
          <ButtonLink href={bookingHref(party, out, back)}>Continue to passenger details</ButtonLink>
        ) : (
          <span className={buttonClass("primary", "pointer-events-none opacity-60")} aria-disabled>
            Continue to passenger details
          </span>
        )}
      </div>
    </div>
  );
}
