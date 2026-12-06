"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckboxField, SelectField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";
import { describeTiers } from "@/lib/flights";
import { hotelTiers, type Hotel, type Room } from "@/lib/hotels";
import { money, shortDate } from "@/lib/format";

export type SelectedRoom = { room: Room; count: number };
type Occupancy = { adults: number; children: number };

/** Spread the party over the room units: one adult in each first, then fill by capacity. */
function initialOccupancies(selected: SelectedRoom[], guests: number): Occupancy[][] {
  const units = selected.flatMap((s, i) => Array.from({ length: s.count }, () => ({ i, capacity: s.room.capacity })));
  const occ = units.map(() => ({ adults: 0, children: 0 }));
  let left = guests;
  units.forEach((_, u) => {
    if (left > 0) {
      occ[u].adults = 1;
      left--;
    }
  });
  units.forEach((unit, u) => {
    const add = Math.min(unit.capacity - occ[u].adults, left);
    occ[u].adults += add;
    left -= add;
  });
  const grouped: Occupancy[][] = selected.map(() => []);
  units.forEach((unit, u) => grouped[unit.i].push(occ[u]));
  return grouped;
}

/**
 * HTL-16: adults and children (0-17) per room, at least one adult, within each room's capacity;
 * summary with nightly prices x nights; PAY-02: the hotel's policies must be accepted. Continuing
 * holds all rooms together for 10 minutes (HTL-18). The backend recalculates and is the authority.
 */
export function HotelBookingForm({ hotel, selected, checkIn, checkOut, nights, guests }: { hotel: Hotel; selected: SelectedRoom[]; checkIn: string; checkOut: string; nights: number; guests: number }) {
  const router = useRouter();
  const [occupancies, setOccupancies] = useState(() => initialOccupancies(selected, guests));
  const [accepted, setAccepted] = useState(false);
  const [acceptError, setAcceptError] = useState<string[]>();
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const total = selected.reduce((sum, s) => sum + s.count * (s.room.totalStayPrice ?? 0), 0);
  const adults = occupancies.flat().reduce((s, o) => s + o.adults, 0);
  const children = occupancies.flat().reduce((s, o) => s + o.children, 0);
  const overfull = selected.flatMap((s, i) => occupancies[i].map((o, u) => (o.adults + o.children > s.room.capacity ? `${s.room.name} ${u + 1}` : null))).filter(Boolean);
  const empty = occupancies.flat().some((o) => o.adults + o.children === 0);
  const problems = [
    ...(adults < 1 ? ["The reservation needs at least one adult."] : []),
    ...(overfull.length ? [`Too many guests in: ${overfull.join(", ")}.`] : []),
    ...(empty ? ["Every room needs at least one guest."] : []),
  ];

  const setOcc = (i: number, u: number, patch: Partial<Occupancy>) =>
    setOccupancies((all) => all.map((list, li) => (li === i ? list.map((o, ui) => (ui === u ? { ...o, ...patch } : o)) : list)));

  async function reserve() {
    if (problems.length) {
      setErrors(problems);
      return;
    }
    if (!accepted) {
      setAcceptError(["Accept the hotel's policies to continue to payment."]);
      return;
    }
    setSubmitting(true);
    setErrors([]);
    try {
      const hold = await api<{ id: string }>("/bookings/hotels", {
        method: "POST",
        body: { hotelId: hotel.id, checkIn, checkOut, rooms: selected.map((s, i) => ({ roomId: s.room.id, rooms: s.count, occupancies: occupancies[i] })), acceptPolicies: true },
      });
      router.push(`/bookings/${hold.id}/pay`);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The rooms could not be held. Please try again."]);
      setSubmitting(false);
    }
  }

  const options = (max: number, min = 0) =>
    Array.from({ length: max - min + 1 }, (_, n) => n + min).map((n) => (
      <option key={n} value={n}>
        {n}
      </option>
    ));

  return (
    <div className="space-y-6">
      <ErrorList messages={errors} />
      <Card title="Who is staying" description={`${shortDate(checkIn)} – ${shortDate(checkOut)} · ${nights} night${nights === 1 ? "" : "s"}. Children are 0 to 17 years old.`}>
        <div className="space-y-4">
          {selected.map((s, i) =>
            occupancies[i].map((o, u) => (
              <div key={`${s.room.id}-${u}`} className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-[1fr_8rem_8rem] sm:items-end">
                <div>
                  <p className="font-medium">
                    {s.room.name}
                    {s.count > 1 ? ` ${u + 1}` : ""}
                  </p>
                  <p className={`text-xs ${o.adults + o.children > s.room.capacity ? "text-danger" : "text-muted"}`}>
                    Sleeps up to {s.room.capacity} · {o.adults + o.children} assigned
                  </p>
                </div>
                <SelectField label="Adults" value={o.adults} onChange={(e) => setOcc(i, u, { adults: Number(e.target.value) })}>
                  {options(s.room.capacity)}
                </SelectField>
                <SelectField label="Children" value={o.children} onChange={(e) => setOcc(i, u, { children: Number(e.target.value) })}>
                  {options(s.room.capacity)}
                </SelectField>
              </div>
            )),
          )}
          {problems.length > 0 && (
            <ul className="space-y-1 text-xs text-danger">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          {adults + children !== guests && !problems.length && (
            <p className="text-xs text-muted">
              {adults + children} guest{adults + children === 1 ? "" : "s"} assigned (you searched for {guests}).
            </p>
          )}
        </div>
      </Card>

      <Card title="Summary">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-line">
            {selected.map((s) => (
              <tr key={s.room.id}>
                <td className="py-2">
                  {s.count} × {s.room.name}
                  <span className="text-muted">
                    {" "}
                    · {money(s.room.nightlyPrice ?? 0)} × {nights} night{nights === 1 ? "" : "s"}
                  </span>
                </td>
                <td className="py-2 text-right">{money(s.count * (s.room.totalStayPrice ?? 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
          <span className="font-medium">Total</span>
          <span className="font-display text-2xl font-semibold">{money(total)}</span>
        </div>
        <p className="mt-2 text-xs text-muted">
          {adults} adult{adults === 1 ? "" : "s"}
          {children ? `, ${children} child${children === 1 ? "" : "ren"}` : ""} · prices fixed at booking time
        </p>
      </Card>

      <Card title="Hotel policies" description="You must accept these before payment.">
        <p className="text-sm">
          Check-in from <strong>{hotel.checkInTime}</strong>, check-out by <strong>{hotel.checkOutTime}</strong>.
        </p>
        <h3 className="mt-4 text-xs font-medium uppercase tracking-[0.12em] text-muted">Cancellation</h3>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
          {describeTiers(hotelTiers(hotel.cancellationTiers), "check-in").map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">Reservations are cancelled as a whole; partial cancellation is not possible.</p>
        <div className="mt-5">
          <CheckboxField
            label="I have read and accept the hotel's check-in, check-out and cancellation policies."
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              setAcceptError(undefined);
            }}
            errors={acceptError}
          />
        </div>
      </Card>

      <Alert tone="info">Continuing holds all your rooms together for 10 minutes while you pay. If payment is not completed in time, they are released.</Alert>
      <div className="flex justify-end">
        <Button onClick={() => void reserve()} loading={submitting}>
          {submitting ? "Holding your rooms…" : `Continue to payment · ${money(total)}`}
        </Button>
      </div>
    </div>
  );
}
