"use client";

import { Fragment, useEffect, useState } from "react";
import { ErrorList } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { api, ApiError } from "@/lib/api";
import type { BookingSeats } from "@/lib/bookings";

type Segment = BookingSeats["segments"][number];

/**
 * FLT-28: choose a seat for each passenger on each flight of a confirmed booking.
 * Seats taken by other travellers are disabled; if two people pick the same seat at the
 * same moment, the backend gives it to one of them and the other is asked to choose again.
 */
export function SeatPicker({ bookingId }: { bookingId: string }) {
  const [data, setData] = useState<BookingSeats | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [passengerIndex, setPassengerIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<BookingSeats>(`/bookings/${bookingId}/seats`).then(
      (result) => {
        if (!active) return;
        setData(result);
        setPassengerIndex(firstWithoutSeat(result.segments[0]));
      },
      (error) => active && setErrors(error instanceof ApiError ? error.messages : ["The seat map could not be loaded."]),
    );
    return () => {
      active = false;
    };
  }, [bookingId]);

  if (!data) {
    return errors.length ? (
      <ErrorList messages={errors} />
    ) : (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Spinner /> Loading the seat map…
      </p>
    );
  }

  const segment = data.segments[segmentIndex];
  const seatHolders = new Map(segment.passengers.filter((p) => p.seat).map((p) => [p.seat!, p]));
  const active = segment.passengers.find((p) => p.index === passengerIndex && p.needsSeat) ?? null;

  async function choose(seat: string) {
    if (!active || !segment.editable) return;
    setErrors([]);
    setSaving(seat);
    try {
      const result = await api<BookingSeats>(`/bookings/${bookingId}/seat`, {
        method: "PATCH",
        body: { segmentIndex: segment.segmentIndex, passengerIndex: active.index, seat },
      });
      setData(result);
      // Move on to the next passenger who still needs a seat on this flight.
      const next = firstWithoutSeat(result.segments[segmentIndex]);
      setPassengerIndex(next ?? active.index);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["That seat could not be saved. Try again."]);
      // Someone may have just taken it: show the latest map.
      api<BookingSeats>(`/bookings/${bookingId}/seats`).then(setData, () => undefined);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-4">
      {data.segments.length > 1 && (
        <div role="tablist" aria-label="Flight" className="inline-flex rounded-full border border-line bg-surface-2 p-1 text-sm">
          {data.segments.map((s, i) => (
            <button
              key={s.segmentIndex}
              role="tab"
              aria-selected={i === segmentIndex}
              onClick={() => {
                setSegmentIndex(i);
                setPassengerIndex(firstWithoutSeat(s));
                setErrors([]);
              }}
              className={`rounded-full px-4 py-1.5 transition ${i === segmentIndex ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {i === 0 ? "Outbound" : "Return"} · {s.departureAirportCode} → {s.arrivalAirportCode}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {segment.flightNumber} · {segment.cabinCategory}
            {segment.editable ? " · pick a passenger, then a seat" : " · seats can no longer be changed"}
          </p>
          <ul className="space-y-2" aria-label="Passengers">
            {segment.passengers.map((p) => {
              const selected = active?.index === p.index;
              return (
                <li key={p.index}>
                  <button
                    type="button"
                    disabled={!p.needsSeat || !segment.editable}
                    onClick={() => setPassengerIndex(p.index)}
                    aria-pressed={selected}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition ${
                      selected ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent"
                    } disabled:cursor-default disabled:hover:border-line`}
                  >
                    <span className="flex items-center gap-2">
                      <Initials name={p.fullName} tone={selected ? "active" : "party"} />
                      <span>
                        {p.fullName}
                        <span className="block text-xs text-muted">{p.passengerType}</span>
                      </span>
                    </span>
                    <span className="font-medium tabular-nums">{p.needsSeat ? (p.seat ?? "—") : "On lap"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Legend />
          <ErrorList messages={errors} />
        </div>

        {segment.cabin ? (
          <div className="max-h-[30rem] overflow-auto rounded-2xl border border-line bg-surface-2 p-4">
            <div
              className="mx-auto grid w-max items-center gap-1.5"
              style={{ gridTemplateColumns: `2rem repeat(${segment.cabin.aisleAfter}, 2.25rem) 1.25rem repeat(${segment.cabin.letters.length - segment.cabin.aisleAfter}, 2.25rem)` }}
            >
              <span />
              {segment.cabin.letters.map((letter, i) => (
                <Fragment key={letter}>
                  {i === segment.cabin!.aisleAfter && <span />}
                  <span className="text-center text-xs font-medium text-muted">{letter}</span>
                </Fragment>
              ))}
              {segment.cabin.rows.map((row) => (
                <Fragment key={row.row}>
                  <span className="text-right text-xs tabular-nums text-muted">{row.row}</span>
                  {segment.cabin!.letters.map((letter, i) => {
                    const seat = row.seats.find((s) => s.label === `${row.row}${letter}`);
                    const aisle = i === segment.cabin!.aisleAfter ? <span aria-hidden /> : null;
                    if (!seat) return <Fragment key={letter}>{aisle}<span /></Fragment>;
                    const holder = seatHolders.get(seat.label);
                    const isActive = holder && active && holder.index === active.index;
                    const label = seat.taken ? `Seat ${seat.label}, taken` : holder ? `Seat ${seat.label}, ${holder.fullName}` : `Seat ${seat.label}, available`;
                    return (
                      <Fragment key={letter}>
                        {aisle}
                        <button
                          type="button"
                          title={label}
                          aria-label={label}
                          disabled={seat.taken || !segment.editable || !active || saving !== null}
                          onClick={() => void choose(seat.label)}
                          className={`flex h-9 w-9 items-center justify-center rounded-t-lg rounded-b-md text-[11px] font-semibold transition ${
                            seat.taken
                              ? "cursor-not-allowed bg-line text-muted/60"
                              : holder
                                ? isActive
                                  ? "bg-accent text-ink ring-2 ring-accent ring-offset-2 ring-offset-surface-2"
                                  : "bg-brand text-on-brand"
                                : "border border-line bg-surface text-muted hover:border-accent hover:text-ink disabled:hover:border-line"
                          }`}
                        >
                          {saving === seat.label ? <Spinner /> : holder ? initials(holder.fullName) : seat.taken ? "×" : ""}
                        </button>
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">The seat map for this flight is not available.</p>
        )}
      </div>
    </div>
  );
}

function firstWithoutSeat(segment: Segment | undefined): number | null {
  if (!segment) return null;
  return (segment.passengers.find((p) => p.needsSeat && !p.seat) ?? segment.passengers.find((p) => p.needsSeat))?.index ?? null;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

function Initials({ name, tone }: { name: string; tone: "active" | "party" }) {
  return (
    <span
      aria-hidden
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${tone === "active" ? "bg-accent text-ink" : "bg-brand text-on-brand"}`}
    >
      {initials(name)}
    </span>
  );
}

function Legend() {
  const item = (swatch: string, text: string) => (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={`h-3.5 w-3.5 rounded ${swatch}`} />
      {text}
    </span>
  );
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {item("border border-line bg-surface", "Available")}
      {item("bg-brand", "Your party")}
      {item("bg-accent", "Selected passenger")}
      {item("bg-line", "Taken")}
    </div>
  );
}
