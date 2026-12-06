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

function FlightCard({ flight, children }: { flight: FlightResult; children: React.ReactNode }) {
  return (
    <li className="rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <p className="text-sm text-muted">
            <span className="font-medium text-ink">{flight.airline.name}</span> · {flight.flightNumber}
          </p>
          <FlightTimes
            departureCode={flight.departureAirportCode}
            arrivalCode={flight.arrivalAirportCode}
            departureLocal={flight.departureLocalDateTime}
            arrivalLocal={flight.arrivalLocalDateTime}
            durationMinutes={flight.durationMinutes}
          />
        </div>
        <Link href={`/flights/${flight.id}`} className="text-sm font-medium text-brand hover:underline">
          Flight details
        </Link>
      </div>
      <div className="mt-4 overflow-x-auto">{children}</div>
    </li>
  );
}

function CabinRows({ cabins, action }: { cabins: CabinOffer[]; action: (cabin: CabinOffer) => React.ReactNode }) {
  return (
    <table className="w-full min-w-[32rem] text-left text-sm">
      <thead className="text-xs text-muted">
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
            <td className="py-2 font-medium">{cabin.category}</td>
            <td className="py-2">{money(cabin.price)}</td>
            <td className={`py-2 ${cabin.seatsRemaining <= 3 ? "font-medium text-warning" : ""}`}>{cabin.seatsRemaining}</td>
            <td className="py-2 text-muted">
              {cabin.freeBaggageBags} × {cabin.maxBagWeightKg} kg
            </td>
            <td className="py-2 text-right">{action(cabin)}</td>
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
  return (
    <ul className="space-y-4">
      {flights.map((flight) => (
        <FlightCard key={flight.id} flight={flight}>
          <CabinRows
            cabins={flight.cabins}
            action={(cabin) => (
              <ButtonLink href={bookingHref(party, { flight: flight.id, cabin: cabin.category })} className="px-3 py-1.5">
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

  const list = (flights: FlightResult[], chosen: Choice, choose: (c: Choice) => void, name: string) => (
    <ul className="space-y-4">
      {flights.map((flight) => (
        <FlightCard key={flight.id} flight={flight}>
          <CabinRows
            cabins={flight.cabins}
            action={(cabin) => {
              const selected = chosen?.flight === flight.id && chosen.cabin === cabin.category;
              return (
                <label className={buttonClass(selected ? "primary" : "secondary", "cursor-pointer px-3 py-1.5")}>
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

  return (
    <div className="space-y-8 pb-24">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">1. Outbound flight</h2>
        {list(outbound, out, setOut, "outbound")}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">2. Return flight</h2>
        {list(inbound, back, setBack, "return")}
      </section>
      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 shadow-lg">
        <p className="text-sm">
          {out && back ? (
            <>
              Seat price for both flights: <span className="font-semibold">{money(out.price + back.price)}</span> per passenger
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
