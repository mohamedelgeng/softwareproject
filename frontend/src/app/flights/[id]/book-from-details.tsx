"use client";

import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import type { CabinOffer } from "@/lib/flights";
import { money } from "@/lib/format";
import { bookingHref } from "../results";

/** Choose a cabin and passengers from the details page, then continue to booking. */
export function BookFromDetails({ flightId, cabins }: { flightId: string; cabins: CabinOffer[] }) {
  const available = cabins.filter((c) => c.seatsRemaining > 0);
  const [cabin, setCabin] = useState<string>(available[0]?.category ?? "");
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const seats = cabins.find((c) => c.category === cabin)?.seatsRemaining ?? 0;
  const problem =
    infants > adults ? "There can be no more infants than adults." : adults + children > seats ? `Only ${seats} seat${seats === 1 ? "" : "s"} left in ${cabin}.` : null;

  const options = (min: number, max: number) =>
    Array.from({ length: max - min + 1 }, (_, i) => i + min).map((n) => (
      <option key={n} value={n}>
        {n}
      </option>
    ));

  return (
    <div className="space-y-4">
      <SelectField label="Cabin" value={cabin} onChange={(e) => setCabin(e.target.value)}>
        {available.map((c) => (
          <option key={c.category} value={c.category}>
            {c.category} · {money(c.price)}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-3 gap-3">
        <SelectField label="Adults" value={adults} onChange={(e) => setAdults(Number(e.target.value))}>
          {options(1, 9)}
        </SelectField>
        <SelectField label="Children" value={children} onChange={(e) => setChildren(Number(e.target.value))}>
          {options(0, 8)}
        </SelectField>
        <SelectField label="Infants" value={infants} onChange={(e) => setInfants(Number(e.target.value))}>
          {options(0, 9)}
        </SelectField>
      </div>
      {problem && <p className="text-xs text-danger">{problem}</p>}
      {problem ? (
        <p className="text-sm text-muted">Adjust the passengers to continue.</p>
      ) : (
        <ButtonLink href={bookingHref({ adults, children, infants }, { flight: flightId, cabin })} className="w-full">
          Continue to passenger details
        </ButtonLink>
      )}
    </div>
  );
}
