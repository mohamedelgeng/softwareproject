"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CheckboxField } from "@/components/ui/field";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import type { Booking } from "@/lib/bookings";
import { describeTiers, fareFor, flightTiers, type FlightDetail } from "@/lib/flights";
import { money } from "@/lib/format";

/**
 * "Hold the same seats again" for an expired flight booking. An Expired booking stays expired
 * (GEN-11), so this creates a new hold with the same flights, cabins, passengers and extra bags,
 * after the traveller accepts the airline's current policies (PAY-02), and goes to payment with
 * a fresh 10-minute hold (FLT-22). Seats and prices are checked again by the backend.
 */
export function RebookFlight({ booking, label = "Hold the same seats again" }: { booking: Pick<Booking, "flightSegments" | "flightPassengers">; label?: string }) {
  const router = useRouter();
  const [flights, setFlights] = useState<FlightDetail[] | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [acceptError, setAcceptError] = useState<string[]>();
  const [loading, setLoading] = useState(false);
  const [holding, setHolding] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const segments = booking.flightSegments;
  const passengers = booking.flightPassengers;

  async function open() {
    setErrors([]);
    setLoading(true);
    try {
      // Show the airline's current policies and prices, which are what the new hold uses.
      setFlights(await Promise.all(segments.map((s) => api<FlightDetail>(`/flights/${s.flightId}`))));
      setAccepted(false);
      setAcceptError(undefined);
    } catch (error) {
      setErrors(error instanceof ApiError && error.status === 404 ? ["This flight can no longer be booked."] : ["The flight could not be loaded. Please try again."]);
    } finally {
      setLoading(false);
    }
  }

  async function hold() {
    if (!accepted) {
      setAcceptError(["Accept the airline policies to continue."]);
      return;
    }
    setHolding(true);
    const body = {
      ...(segments.length === 2
        ? { segments: segments.map((s) => ({ flightId: s.flightId, cabinCategory: s.cabinCategory })) }
        : { flightId: segments[0].flightId, cabinCategory: segments[0].cabinCategory }),
      passengers: passengers.map((p) => ({
        fullName: p.fullName,
        dateOfBirth: p.dateOfBirth,
        identityNumber: p.identityNumber,
        extraBags: p.extraBags,
        extraBagWeightsKg: p.extraBagWeightsKg,
      })),
      acceptPolicies: true,
    };
    try {
      const created = await api<{ id: string }>(segments.length === 2 ? "/bookings/flights/round-trip" : "/bookings/flights", { method: "POST", body });
      router.push(`/bookings/${created.id}/pay`);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The seats could not be held. Please try again."]);
      setFlights(null);
      setHolding(false);
    }
  }

  // Estimate with today's prices; the backend computes the actual total for the new hold.
  const estimate = flights
    ? flights.reduce((sum, flight, i) => {
        const cabin = flight.cabins.find((c) => c.category === segments[i].cabinCategory);
        const fares = segments[i].passengers.reduce((s, p) => s + fareFor(p.passengerType, cabin?.price ?? 0), 0);
        const bags = passengers.reduce((s, p) => s + p.extraBags * flight.airline.extraBagPrice, 0);
        return sum + fares + bags;
      }, 0)
    : 0;
  const unavailable = flights?.some((f, i) => f.status !== "Scheduled" || !f.cabins.some((c) => c.category === segments[i].cabinCategory));

  return (
    <div className="space-y-3">
      <ErrorList messages={errors} />
      <Button onClick={() => void open()} loading={loading}>
        {label}
      </Button>
      <ConfirmDialog
        open={flights !== null}
        title="Hold the same seats again?"
        confirmLabel={unavailable ? "Not available" : `Hold seats · about ${money(estimate)}`}
        tone="primary"
        loading={holding}
        onConfirm={() => (unavailable ? setFlights(null) : void hold())}
        onCancel={() => setFlights(null)}
      >
        {flights && (
          <div className="space-y-3 text-ink">
            {unavailable ? (
              <p className="text-danger">This flight is no longer bookable in the same cabin. Search again for other flights.</p>
            ) : (
              <>
                <p className="text-muted">
                  Same flights, cabin, {passengers.length} passenger{passengers.length === 1 ? "" : "s"} and extra bags. Current prices apply; your seats are held for 10
                  minutes while you pay.
                </p>
                <div>
                  <p className="font-medium">Cancellation ({flights[0].airline.name})</p>
                  <ul className="list-disc pl-5 text-muted">
                    {describeTiers(flightTiers(flights[0].airline.cancellationTiers)).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium">Baggage</p>
                  <ul className="list-disc pl-5 text-muted">
                    {flights.map((f, i) => {
                      const cabin = f.cabins.find((c) => c.category === segments[i].cabinCategory);
                      return (
                        <li key={f.id}>
                          {f.flightNumber}: {cabin?.freeBaggageBags} free bag(s) up to {cabin?.maxBagWeightKg} kg
                          {f.airline.maxExtraBags > 0 ? `; extra bags ${money(f.airline.extraBagPrice)} each` : ""}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <CheckboxField
                  label="I accept the airline's cancellation and baggage policies."
                  checked={accepted}
                  onChange={(e) => {
                    setAccepted(e.target.checked);
                    setAcceptError(undefined);
                  }}
                  errors={acceptError}
                />
              </>
            )}
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
