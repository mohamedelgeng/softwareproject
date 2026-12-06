"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { Alert, ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import { describeTiers, fareFor, flightTiers, passengerType, type CabinOffer, type FlightDetail, type PassengerType } from "@/lib/flights";
import { localDateTime, money } from "@/lib/format";

export type Leg = { flight: FlightDetail; cabin: CabinOffer };
type Passenger = { fullName: string; dateOfBirth: string; identityNumber: string; extraBags: number; extraBagWeightsKg: string[] };
type RowErrors = Partial<Record<"fullName" | "dateOfBirth" | "identityNumber" | "weights", string>>;

const blank = (): Passenger => ({ fullName: "", dateOfBirth: "", identityNumber: "", extraBags: 0, extraBagWeightsKg: [] });
const TYPE_LABEL: Record<PassengerType, string> = { adult: "Adult", child: "Child", infant: "Infant" };

/**
 * FLT-19: passengers and extra baggage; FLT-21: summary before payment; PAY-02: the airline's
 * cancellation and baggage policies must be accepted. Proceeding creates the 10-minute seat
 * hold (FLT-22). The backend recalculates the price and is the authority.
 */
export function BookingForm({ legs, party }: { legs: Leg[]; party: { adults: number; children: number; infants: number } }) {
  const router = useRouter();
  const total = party.adults + party.children + party.infants;
  const [passengers, setPassengers] = useState<Passenger[]>(() => Array.from({ length: total }, blank));
  const [rowErrors, setRowErrors] = useState<RowErrors[]>([]);
  const [step, setStep] = useState<"details" | "review">("details");
  const [accepted, setAccepted] = useState(false);
  const [acceptError, setAcceptError] = useState<string[]>();
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Extra bags must satisfy every leg: the lowest airline maximum and the lowest cabin weight limit.
  const maxExtraBags = Math.min(...legs.map((l) => l.flight.airline.maxExtraBags));
  const maxWeight = Math.min(...legs.map((l) => l.cabin.maxBagWeightKg));
  const firstDeparture = legs[0].flight.departureAt;

  const types = passengers.map((p) => passengerType(p.dateOfBirth, firstDeparture));
  const pricing = useMemo(
    () =>
      legs.map((leg) => {
        const legTypes = passengers.map((p) => passengerType(p.dateOfBirth, leg.flight.departureAt) ?? "adult");
        const fares = legTypes.map((t) => fareFor(t, leg.cabin.price));
        const baggage = passengers.reduce((sum, p) => sum + p.extraBags * leg.flight.airline.extraBagPrice, 0);
        return { leg, legTypes, fares, baggage, subtotal: fares.reduce((a, b) => a + b, 0) + baggage };
      }),
    [legs, passengers],
  );
  const grandTotal = Math.round(pricing.reduce((sum, p) => sum + p.subtotal, 0) * 100) / 100;

  const update = (index: number, patch: Partial<Passenger>) =>
    setPassengers((list) => list.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  function validate(): boolean {
    const found = passengers.map((p, i): RowErrors => {
      const e: RowErrors = {};
      if (!p.fullName.trim()) e.fullName = "Enter the full name.";
      if (!types[i]) e.dateOfBirth = "Enter a valid date of birth before the flight.";
      if (p.identityNumber.trim().length < 3) e.identityNumber = "Enter the passport or ID number (at least 3 characters).";
      const weights = p.extraBagWeightsKg.slice(0, p.extraBags).map(Number);
      if (weights.some((w) => !(w > 0))) e.weights = "Enter a weight for each extra bag.";
      else if (weights.some((w) => w > maxWeight)) e.weights = `Each extra bag can weigh at most ${maxWeight} kg.`;
      return e;
    });
    setRowErrors(found);
    const general: string[] = [];
    const adults = types.filter((t) => t === "adult").length;
    const infants = types.filter((t) => t === "infant").length;
    if (types.every(Boolean)) {
      if (adults < 1) general.push("Each booking needs at least one adult (12 or older).");
      if (infants > adults) general.push("There can be no more infants (under 2) than adults.");
    }
    setErrors(general);
    return found.every((e) => !Object.keys(e).length) && !general.length;
  }

  async function proceed() {
    if (!accepted) {
      setAcceptError(["Accept the airline policies to continue to payment."]);
      return;
    }
    setSubmitting(true);
    setErrors([]);
    const body = {
      ...(legs.length === 2
        ? { segments: legs.map((l) => ({ flightId: l.flight.id, cabinCategory: l.cabin.category })) }
        : { flightId: legs[0].flight.id, cabinCategory: legs[0].cabin.category }),
      passengers: passengers.map((p) => ({
        fullName: p.fullName.trim(),
        dateOfBirth: p.dateOfBirth,
        identityNumber: p.identityNumber.trim(),
        extraBags: p.extraBags,
        extraBagWeightsKg: p.extraBagWeightsKg.slice(0, p.extraBags).map(Number),
      })),
      acceptPolicies: true,
    };
    try {
      const hold = await api<{ id: string }>(legs.length === 2 ? "/bookings/flights/round-trip" : "/bookings/flights", { method: "POST", body });
      router.push(`/bookings/${hold.id}/pay`);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The seats could not be held. Please try again."]);
      setSubmitting(false);
    }
  }

  if (step === "review") {
    const policyAirline = legs[0].flight.airline;
    return (
      <div className="space-y-6">
        <ErrorList messages={errors} />
        <Card title="Booking summary" description="Check everything before continuing to payment.">
          <div className="space-y-5">
            {pricing.map(({ leg, legTypes, fares, baggage, subtotal }, i) => (
              <div key={leg.flight.id} className="space-y-2">
                <p className="text-sm font-semibold">
                  {legs.length === 2 ? (i === 0 ? "Outbound: " : "Return: ") : ""}
                  {leg.flight.departureAirport.iataCode} → {leg.flight.arrivalAirport.iataCode} · {leg.flight.airline.name} {leg.flight.flightNumber} ·{" "}
                  {leg.cabin.category}
                </p>
                <p className="text-sm text-muted">
                  Departs {localDateTime(leg.flight.departureLocalDateTime)} ({leg.flight.departureAirport.timeZone}), arrives{" "}
                  {localDateTime(leg.flight.arrivalLocalDateTime)} ({leg.flight.arrivalAirport.timeZone})
                </p>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-line">
                    {passengers.map((p, j) => (
                      <tr key={j}>
                        <td className="py-1.5">
                          {p.fullName} <span className="text-muted">({TYPE_LABEL[legTypes[j]]})</span>
                        </td>
                        <td className="py-1.5 text-right">{money(fares[j])}</td>
                      </tr>
                    ))}
                    {baggage > 0 && (
                      <tr>
                        <td className="py-1.5">
                          Extra baggage ({passengers.reduce((s, p) => s + p.extraBags, 0)} × {money(leg.flight.airline.extraBagPrice)})
                        </td>
                        <td className="py-1.5 text-right">{money(baggage)}</td>
                      </tr>
                    )}
                    <tr className="font-medium">
                      <td className="py-1.5">Subtotal</td>
                      <td className="py-1.5 text-right">{money(subtotal)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line pt-4 text-base font-semibold">
              <span>Total</span>
              <span>{money(grandTotal)}</span>
            </div>
          </div>
        </Card>

        <Card title="Airline policies" description="You must accept these before payment (PAY-02).">
          <h3 className="text-sm font-semibold">Cancellation ({policyAirline.name})</h3>
          {legs.length === 2 && <p className="text-xs text-muted">A round trip is cancelled as a whole, using the outbound flight&apos;s policy.</p>}
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
            {describeTiers(flightTiers(policyAirline.cancellationTiers)).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <h3 className="mt-4 text-sm font-semibold">Baggage</h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
            {legs.map((l) => (
              <li key={l.flight.id}>
                {l.flight.flightNumber}: {l.cabin.freeBaggageBags} free bag{l.cabin.freeBaggageBags === 1 ? "" : "s"} up to {l.cabin.maxBagWeightKg} kg each
                {l.flight.airline.maxExtraBags > 0
                  ? `; up to ${l.flight.airline.maxExtraBags} extra bag(s) at ${money(l.flight.airline.extraBagPrice)} each, same weight limit.`
                  : "; no extra baggage sold."}
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <CheckboxField
              label="I have read and accept the airline's cancellation and baggage policies."
              checked={accepted}
              onChange={(e) => {
                setAccepted(e.target.checked);
                setAcceptError(undefined);
              }}
              errors={acceptError}
            />
          </div>
        </Card>

        <Alert tone="info">Continuing holds your seats for 10 minutes while you pay. If payment is not completed in time, the seats are released.</Alert>
        <div className="flex flex-wrap justify-between gap-3">
          <Button variant="secondary" onClick={() => setStep("details")} disabled={submitting}>
            Back to passenger details
          </Button>
          <Button onClick={() => void proceed()} loading={submitting}>
            {submitting ? "Holding your seats…" : `Continue to payment · ${money(grandTotal)}`}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (validate()) setStep("review");
      }}
    >
      <ErrorList messages={errors} />
      {passengers.map((p, i) => (
        <Card key={i} title={`Passenger ${i + 1}`} description={types[i] ? `${TYPE_LABEL[types[i]!]} on the departure date` : "Adult, child or infant is set by the date of birth."}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Full name" autoComplete="name" value={p.fullName} onChange={(e) => update(i, { fullName: e.target.value })} errors={rowErrors[i]?.fullName ? [rowErrors[i].fullName!] : undefined} />
            <TextField label="Date of birth" type="date" value={p.dateOfBirth} onChange={(e) => update(i, { dateOfBirth: e.target.value })} errors={rowErrors[i]?.dateOfBirth ? [rowErrors[i].dateOfBirth!] : undefined} />
            <TextField
              label="Passport or ID number"
              value={p.identityNumber}
              onChange={(e) => update(i, { identityNumber: e.target.value })}
              errors={rowErrors[i]?.identityNumber ? [rowErrors[i].identityNumber!] : undefined}
            />
            {maxExtraBags > 0 && (
              <SelectField
                label="Extra bags"
                value={p.extraBags}
                onChange={(e) => update(i, { extraBags: Number(e.target.value) })}
                hint={`${money(legs.reduce((s, l) => s + l.flight.airline.extraBagPrice, 0))} per bag for the whole trip, up to ${maxWeight} kg each.`}
              >
                {Array.from({ length: maxExtraBags + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </SelectField>
            )}
          </div>
          {p.extraBags > 0 && (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {Array.from({ length: p.extraBags }, (_, b) => (
                <TextField
                  key={b}
                  label={`Extra bag ${b + 1} weight (kg)`}
                  type="number"
                  min={1}
                  max={maxWeight}
                  value={p.extraBagWeightsKg[b] ?? ""}
                  onChange={(e) => {
                    const weights = [...p.extraBagWeightsKg];
                    weights[b] = e.target.value;
                    update(i, { extraBagWeightsKg: weights });
                  }}
                />
              ))}
              {rowErrors[i]?.weights && <p className="text-xs text-danger sm:col-span-3">{rowErrors[i].weights}</p>}
            </div>
          )}
        </Card>
      ))}
      <div className="flex justify-end">
        <Button type="submit">Review booking</Button>
      </div>
    </form>
  );
}
