"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AirportCombobox, type AirportOption } from "@/components/search/airport-combobox";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";
import { CABINS, type CabinName, type ModFlight } from "@/lib/moderator";

type CabinRow = { on: boolean; seatCount: string; price: string; freeBaggageBags: string; maxBagWeightKg: string; booked: number; held: number };
type Errors = Record<string, string[] | undefined> & { general: string[] };

const DEFAULTS: Record<CabinName, Omit<CabinRow, "on" | "booked" | "held">> = {
  Economy: { seatCount: "150", price: "", freeBaggageBags: "1", maxBagWeightKg: "23" },
  "Premium Economy": { seatCount: "40", price: "", freeBaggageBags: "2", maxBagWeightKg: "23" },
  Business: { seatCount: "24", price: "", freeBaggageBags: "2", maxBagWeightKg: "32" },
  First: { seatCount: "8", price: "", freeBaggageBags: "3", maxBagWeightKg: "32" },
};

const wholeAtLeast = (v: string, min: number) => /^\d{1,5}$/.test(v.trim()) && Number(v) >= min;
const amount = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) > 0;

/**
 * FLT-03/FLT-04: schedule a flight with local departure and arrival times and its cabins.
 * FLT-05: on an existing Scheduled flight, change times, prices and seat counts; airports
 * and flight number are fixed, and seats cannot go below those already booked or held.
 */
export function FlightForm({ airports, zones, airlineCode, flight }: { airports: AirportOption[]; zones: Record<string, { city: string; timeZone: string }>; airlineCode: string; flight?: ModFlight }) {
  const router = useRouter();
  const editing = Boolean(flight);
  const [number, setNumber] = useState(flight?.flightNumber ?? airlineCode);
  const [from, setFrom] = useState(flight?.departureAirportCode ?? "");
  const [to, setTo] = useState(flight?.arrivalAirportCode ?? "");
  const [departure, setDeparture] = useState(flight?.departureLocalDateTime ?? "");
  const [arrival, setArrival] = useState(flight?.arrivalLocalDateTime ?? "");
  const [cabins, setCabins] = useState<Record<CabinName, CabinRow>>(() =>
    Object.fromEntries(
      CABINS.map((c) => {
        const existing = flight?.cabins.find((x) => x.category === c);
        return [
          c,
          existing
            ? { on: true, seatCount: String(existing.seatCount), price: String(existing.price), freeBaggageBags: String(existing.freeBaggageBags), maxBagWeightKg: String(existing.maxBagWeightKg), booked: existing.bookedSeats, held: existing.heldSeats }
            : { on: !flight && c === "Economy", ...DEFAULTS[c], booked: 0, held: 0 },
        ];
      }),
    ) as Record<CabinName, CabinRow>,
  );
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const setCabin = (c: CabinName, patch: Partial<CabinRow>) => setCabins((all) => ({ ...all, [c]: { ...all[c], ...patch } }));

  function validate(): Errors {
    const found: Errors = { general: [] };
    if (!editing) {
      if (!/^[A-Za-z0-9-]{2,12}$/.test(number.trim())) found.flightNumber = ["Use 2–12 letters, digits or dashes, e.g. " + airlineCode + "204."];
      if (!from) found.from = ["Choose the departure airport."];
      if (!to) found.to = ["Choose the arrival airport."];
      else if (to === from) found.to = ["Arrival must be a different airport."];
    }
    if (!departure) found.departure = ["Enter the local departure date and time."];
    if (!arrival) found.arrival = ["Enter the local arrival date and time."];
    const chosen = CABINS.filter((c) => cabins[c].on);
    if (!chosen.length) found.cabins = ["Offer at least one cabin."];
    for (const c of chosen) {
      const r = cabins[c];
      const problems: string[] = [];
      const minSeats = Math.max(1, r.booked + r.held);
      if (!wholeAtLeast(r.seatCount, minSeats)) problems.push(minSeats > 1 ? `Seats must be at least ${minSeats} (already booked or held).` : "Seats must be a whole number above 0.");
      if (!amount(r.price)) problems.push("Price must be greater than 0, e.g. 249 or 249.99.");
      if (!wholeAtLeast(r.freeBaggageBags, 0)) problems.push("Free bags must be a whole number (0 or more).");
      if (!amount(r.maxBagWeightKg)) problems.push("Bag weight must be greater than 0 kg.");
      if (problems.length) found[`cabin-${c}`] = problems;
    }
    for (const c of CABINS) if (!cabins[c].on && cabins[c].booked + cabins[c].held > 0) found[`cabin-${c}`] = ["This cabin has booked or held seats, so it cannot be removed."];
    return found;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).some((k) => k !== "general" && found[k])) return;
    const cabinList = CABINS.filter((c) => cabins[c].on).map((c) => ({
      category: c,
      seatCount: Number(cabins[c].seatCount),
      price: Number(cabins[c].price),
      freeBaggageBags: Number(cabins[c].freeBaggageBags),
      maxBagWeightKg: Number(cabins[c].maxBagWeightKg),
    }));
    setSaving(true);
    try {
      if (flight) {
        await api(`/flights/${flight.id}`, { method: "PATCH", body: { departureLocalDateTime: departure, arrivalLocalDateTime: arrival, cabins: cabinList } });
        setSaved(true);
        router.refresh();
      } else {
        const created = await api<{ id: string }>("/flights", {
          method: "POST",
          body: { flightNumber: number.trim().toUpperCase(), departureAirportCode: from, arrivalAirportCode: to, departureLocalDateTime: departure, arrivalLocalDateTime: arrival, cabins: cabinList },
        });
        router.push(`/moderator/flights/${created.id}?created=1`);
      }
    } catch (error) {
      setErrors({ general: error instanceof ApiError ? error.messages : ["Could not save the flight. Please try again."] });
    } finally {
      setSaving(false);
    }
  }

  const zoneHint = (code: string) => (zones[code] ? `Local time in ${zones[code].city} (${zones[code].timeZone})` : "Local time at the airport");
  const cell = "h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 disabled:opacity-50";

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {saved && <Alert tone="success">Flight updated. Passengers with confirmed bookings are notified of any time change; existing bookings keep the price they paid.</Alert>}
      <ErrorList messages={errors.general} />
      <Card title="Route and schedule" description={editing ? "The flight number and airports cannot change. Times are entered in each airport's local time." : "Times are entered in each airport's local time and stored in UTC."}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <TextField label="Flight number" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} errors={errors.flightNumber} disabled={editing} maxLength={12} />
          {editing ? (
            <>
              <TextField label="From" value={`${zones[from]?.city ?? ""} (${from})`} disabled />
              <TextField label="To" value={`${zones[to]?.city ?? ""} (${to})`} disabled />
            </>
          ) : (
            <>
              <AirportCombobox label="From" options={airports} value={from} onChange={setFrom} errors={errors.from} />
              <AirportCombobox label="To" options={airports.filter((a) => a.code !== from)} value={to} onChange={setTo} errors={errors.to} />
            </>
          )}
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <TextField label="Departure (local)" type="datetime-local" value={departure} onChange={(e) => setDeparture(e.target.value)} errors={errors.departure} hint={zoneHint(from)} />
          <TextField label="Arrival (local)" type="datetime-local" value={arrival} onChange={(e) => setArrival(e.target.value)} errors={errors.arrival} hint={zoneHint(to)} />
        </div>
      </Card>

      <Card title="Cabins" description="Each cabin can be offered once, with its seats, price and free baggage allowance. Price changes do not affect existing bookings.">
        <div className="space-y-3">
          {CABINS.map((c) => {
            const r = cabins[c];
            const locked = r.booked + r.held > 0;
            return (
              <div key={c} className={`rounded-xl border p-4 transition-colors ${r.on ? "border-accent/50 bg-surface" : "border-line bg-surface-2/50"}`}>
                <label className="flex items-center gap-3">
                  <input type="checkbox" checked={r.on} disabled={locked && r.on} onChange={(e) => setCabin(c, { on: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
                  <span className="font-medium">{c}</span>
                  {locked && (
                    <span className="text-xs text-muted">
                      {r.booked} booked{r.held ? ` · ${r.held} held` : ""}
                    </span>
                  )}
                </label>
                {r.on && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-4">
                    <label className="space-y-1 text-xs text-muted">
                      Seats
                      <input inputMode="numeric" value={r.seatCount} onChange={(e) => setCabin(c, { seatCount: e.target.value })} className={cell} aria-label={`${c} seats`} />
                    </label>
                    <label className="space-y-1 text-xs text-muted">
                      Price (USD)
                      <input inputMode="decimal" value={r.price} onChange={(e) => setCabin(c, { price: e.target.value })} className={cell} placeholder="e.g. 249" aria-label={`${c} price`} />
                    </label>
                    <label className="space-y-1 text-xs text-muted">
                      Free bags
                      <input inputMode="numeric" value={r.freeBaggageBags} onChange={(e) => setCabin(c, { freeBaggageBags: e.target.value })} className={cell} aria-label={`${c} free bags`} />
                    </label>
                    <label className="space-y-1 text-xs text-muted">
                      Max kg per bag
                      <input inputMode="decimal" value={r.maxBagWeightKg} onChange={(e) => setCabin(c, { maxBagWeightKg: e.target.value })} className={cell} aria-label={`${c} max kg per bag`} />
                    </label>
                  </div>
                )}
                {errors[`cabin-${c}`]?.map((m) => (
                  <p key={m} className="mt-2 text-xs text-danger">
                    {m}
                  </p>
                ))}
              </div>
            );
          })}
          {errors.cabins?.map((m) => (
            <p key={m} className="text-xs text-danger">
              {m}
            </p>
          ))}
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="submit" loading={saving}>
          {editing ? "Save changes" : "Schedule flight"}
        </Button>
      </div>
    </form>
  );
}
