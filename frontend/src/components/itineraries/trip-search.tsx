"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { AirportCombobox, type AirportOption } from "@/components/search/airport-combobox";
import { shortDate } from "@/lib/format";
import { nextDay } from "@/lib/itineraries";
import { startNavigation } from "@/components/layout/navigation-progress";

/**
 * ITN-25: hotels for a city group's dates (check-in on its first day, check-out the day
 * after its last), reusing the hotel search (HTL-11) with the guests and rooms entered here.
 */
export function FindStays({ cityCode, cityName, startDate, endDate }: { cityCode: string; cityName: string; startDate: string; endDate: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState(1);
  const [errors, setErrors] = useState<string[]>([]);
  const checkOut = nextDay(endDate);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (rooms > guests) return setErrors(["Each room needs at least one guest."]);
    const q = new URLSearchParams({ dest: `city:${cityCode}`, checkIn: startDate, checkOut, guests: String(guests), rooms: String(rooms) });
    startNavigation(`/hotels?${q.toString()}`);
    router.push(`/hotels?${q.toString()}`);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent">
        Find stays
      </button>
      <Modal open={open} title={`Stays in ${cityName}`} description={`Check-in ${shortDate(startDate)} · check-out ${shortDate(checkOut)}`} onClose={() => setOpen(false)}>
        <form onSubmit={submit} noValidate className="space-y-4">
          <ErrorList messages={errors} />
          <div className="grid grid-cols-2 gap-4">
            <SelectField label="Guests" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </SelectField>
            <SelectField label="Rooms" value={rooms} onChange={(e) => setRooms(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Search stays</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

/**
 * ITN-26: one-way or round-trip flights from a chosen airport to the airport(s) of the first
 * day's city, departing on the start date and returning on the last day; reuses FLT-11/FLT-12.
 */
export function FindFlights({ airports, destinations, startDate, endDate }: { airports: AirportOption[]; destinations: AirportOption[]; startDate: string; endDate: string }) {
  const router = useRouter();
  const [origin, setOrigin] = useState("");
  const [to, setTo] = useState(destinations[0]?.code ?? "");
  const [roundTrip, setRoundTrip] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);

  if (!destinations.length) return <p className="text-sm text-muted">No supported airport is listed for your first city.</p>;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!origin) return setErrors(["Choose the airport you are flying from."]);
    if (origin === to) return setErrors(["You are already starting from this city's airport."]);
    const q = new URLSearchParams({ from: origin, to, date: startDate, adults: "1" });
    if (roundTrip) q.set("return", endDate);
    startNavigation(`/flights?${q.toString()}`);
    router.push(`/flights?${q.toString()}`);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors} />
      <div className="inline-flex rounded-full border border-line p-1 text-sm" role="radiogroup" aria-label="Trip type">
        {[
          [true, "Round trip"],
          [false, "One way"],
        ].map(([value, label]) => (
          <button
            key={String(value)}
            type="button"
            role="radio"
            aria-checked={roundTrip === value}
            onClick={() => setRoundTrip(value as boolean)}
            className={`rounded-full px-3.5 py-1.5 transition-colors ${roundTrip === value ? "bg-brand text-on-brand" : "text-muted hover:text-ink"}`}
          >
            {label as string}
          </button>
        ))}
      </div>
      <AirportCombobox label="Flying from" options={airports} value={origin} onChange={setOrigin} />
      {destinations.length > 1 ? (
        <SelectField label="Flying to" value={to} onChange={(e) => setTo(e.target.value)}>
          {destinations.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name} ({d.code})
            </option>
          ))}
        </SelectField>
      ) : (
        <p className="text-sm text-muted">
          To <span className="text-ink">{destinations[0].city} ({destinations[0].code})</span>
        </p>
      )}
      <p className="text-sm text-muted">
        Out {shortDate(startDate)}
        {roundTrip ? ` · back ${shortDate(endDate)}` : ""}
      </p>
      <Button type="submit" className="w-full">
        Search flights
      </Button>
    </form>
  );
}
