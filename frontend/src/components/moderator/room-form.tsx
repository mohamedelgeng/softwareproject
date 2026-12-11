"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";
import { shortDate, today } from "@/lib/format";
import { addDays, nightsBetween, type ModRoom } from "@/lib/moderator";
import { ChipInput } from "./policy-inputs";

type Period = { startDate: string; endDate: string; nightlyPrice: string; availableRooms: string };
type Errors = Record<string, string[] | undefined> & { general: string[]; periods: string[] };

const ROOM_AMENITIES = ["City view", "River view", "Balcony", "Bathtub", "Minibar", "Coffee machine", "Desk", "Safe", "Sofa bed", "Smart TV"];
const whole = (v: string, min: number) => /^\d{1,4}$/.test(v.trim()) && Number(v) >= min;
const amount = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) > 0;

/**
 * HTL-03: add a room type with a name unique within the hotel, type, beds, maximum occupancy
 * and how many identical rooms there are. HTL-04: non-overlapping date ranges when it can be
 * booked, each with a price per night. HTL-05: edit beds, occupancy, price and availability;
 * existing reservations keep their price, and reserved dates cannot be removed.
 */
export function RoomForm({ hotelId, room }: { hotelId: string; room?: ModRoom }) {
  const router = useRouter();
  const start = today();
  const [form, setForm] = useState({
    name: room?.name ?? "",
    type: room?.type ?? "",
    beds: String(room?.beds ?? 1),
    capacity: String(room?.capacity ?? 2),
    roomCount: String(room?.roomCount ?? 1),
    amenities: room?.amenities ?? [],
  });
  const initialPeriods: Period[] = room?.availability.map((p) => ({ startDate: p.startDate, endDate: p.endDate, nightlyPrice: String(p.nightlyPrice), availableRooms: String(p.availableRooms) })) ?? [
    { startDate: start, endDate: addDays(start, 90), nightlyPrice: "", availableRooms: "1" },
  ];
  const [periods, setPeriods] = useState<Period[]>(initialPeriods);
  const [errors, setErrors] = useState<Errors>({ general: [], periods: [] });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const setPeriod = (i: number, patch: Partial<Period>) => setPeriods((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  function validate(): Errors {
    const found: Errors = { general: [], periods: [] };
    if (!form.name.trim()) found.name = ["Name the room, e.g. Deluxe King or Room 204."];
    if (!form.type.trim()) found.type = ["Enter the room type, e.g. King, Twin or Suite."];
    if (!whole(form.beds, 1)) found.beds = ["At least 1 bed."];
    if (!whole(form.capacity, 1)) found.capacity = ["At least 1 guest."];
    if (!whole(form.roomCount, 1)) found.roomCount = ["At least 1 room."];
    const count = Number(form.roomCount);
    const sorted = periods.map((p, i) => ({ ...p, i })).sort((a, b) => a.startDate.localeCompare(b.startDate));
    sorted.forEach((p, k) => {
      const n = p.i + 1;
      if (!p.startDate || !p.endDate || p.endDate <= p.startDate) found.periods.push(`Period ${n}: the end date must be after the start date.`);
      if (!amount(p.nightlyPrice)) found.periods.push(`Period ${n}: enter a price per night greater than 0.`);
      if (!whole(p.availableRooms, 1) || (whole(form.roomCount, 1) && Number(p.availableRooms) > count)) found.periods.push(`Period ${n}: rooms available must be between 1 and ${whole(form.roomCount, 1) ? count : "the number of rooms"}.`);
      if (k > 0 && sorted[k - 1].endDate > p.startDate) found.periods.push(`Periods ${sorted[k - 1].i + 1} and ${n} overlap.`);
    });
    return found;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const found = validate();
    setErrors(found);
    if (found.periods.length || Object.keys(found).some((k) => k !== "general" && k !== "periods" && found[k])) return;
    const availability = periods.map((p) => ({ startDate: p.startDate, endDate: p.endDate, nightlyPrice: Number(p.nightlyPrice), availableRooms: Number(p.availableRooms) }));
    const body = { name: form.name.trim(), type: form.type.trim(), beds: Number(form.beds), capacity: Number(form.capacity), roomCount: Number(form.roomCount), amenities: form.amenities };
    const availabilityChanged = JSON.stringify(periods) !== JSON.stringify(initialPeriods);
    setSaving(true);
    try {
      if (room) {
        await api(`/hotels/${hotelId}/rooms/${room.id}`, { method: "PATCH", body: { ...body, ...(availabilityChanged ? { availability } : {}) } });
        setSaved(true);
        router.refresh();
      } else {
        await api(`/hotels/${hotelId}/rooms`, { method: "POST", body: { ...body, availability } });
        router.push("/moderator/rooms?created=1");
        router.refresh();
      }
    } catch (error) {
      setErrors({ general: error instanceof ApiError ? error.messages : ["Could not save the room. Please try again."], periods: [] });
    } finally {
      setSaving(false);
    }
  }

  const cell = "h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15";

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {saved && <Alert tone="success">Room saved. Existing reservations keep the price they were booked at.</Alert>}
      <ErrorList messages={errors.general} />
      <Card title="Room" description="One entry per kind of room. If you have several identical rooms, set how many there are.">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Room name" value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} errors={errors.name} placeholder="e.g. Deluxe King" hint="Unique within your hotel." />
          <TextField label="Type" value={form.type} maxLength={80} onChange={(e) => setForm({ ...form, type: e.target.value })} errors={errors.type} placeholder="e.g. King, Twin, Suite" />
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <TextField label="Beds" inputMode="numeric" value={form.beds} onChange={(e) => setForm({ ...form, beds: e.target.value })} errors={errors.beds} />
          <TextField label="Maximum guests" inputMode="numeric" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} errors={errors.capacity} />
          <TextField label="Number of rooms" inputMode="numeric" value={form.roomCount} onChange={(e) => setForm({ ...form, roomCount: e.target.value })} errors={errors.roomCount} hint="Identical rooms of this kind." />
        </div>
        <div className="mt-5">
          <ChipInput label="Room amenities" values={form.amenities} onChange={(amenities) => setForm((f) => ({ ...f, amenities }))} suggestions={ROOM_AMENITIES} max={20} />
        </div>
      </Card>

      <Card title="Availability and prices" description="Date ranges when the room can be booked, each with its own nightly price. Ranges cannot overlap; the end date is the last check-out day.">
        <div className="space-y-3">
          {periods.map((p, i) => {
            const nights = p.startDate && p.endDate && p.endDate > p.startDate ? nightsBetween(p.startDate, p.endDate) : 0;
            return (
              <div key={i} className="rounded-xl border border-line p-4">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="font-medium">
                    Period {i + 1}
                    {nights > 0 && (
                      <span className="ml-2 font-normal text-muted">
                        {shortDate(p.startDate)} – {shortDate(p.endDate)} · {nights} night{nights === 1 ? "" : "s"}
                      </span>
                    )}
                  </span>
                  {periods.length > 1 && (
                    <button type="button" onClick={() => setPeriods(periods.filter((_, j) => j !== i))} className="text-xs text-muted hover:text-danger">
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <label className="space-y-1 text-xs text-muted">
                    From
                    <input type="date" value={p.startDate} onChange={(e) => setPeriod(i, { startDate: e.target.value })} className={cell} aria-label={`Period ${i + 1} start date`} />
                  </label>
                  <label className="space-y-1 text-xs text-muted">
                    To (check-out)
                    <input type="date" value={p.endDate} min={p.startDate || undefined} onChange={(e) => setPeriod(i, { endDate: e.target.value })} className={cell} aria-label={`Period ${i + 1} end date`} />
                  </label>
                  <label className="space-y-1 text-xs text-muted">
                    Price per night (EGP)
                    <input inputMode="decimal" value={p.nightlyPrice} onChange={(e) => setPeriod(i, { nightlyPrice: e.target.value })} className={cell} placeholder="e.g. 180" aria-label={`Period ${i + 1} price per night`} />
                  </label>
                  <label className="space-y-1 text-xs text-muted">
                    Rooms available
                    <input inputMode="numeric" value={p.availableRooms} onChange={(e) => setPeriod(i, { availableRooms: e.target.value })} className={cell} aria-label={`Period ${i + 1} rooms available`} />
                  </label>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => {
              const last = [...periods].sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
              const from = last?.endDate && last.endDate > start ? last.endDate : start;
              setPeriods([...periods, { startDate: from, endDate: addDays(from, 30), nightlyPrice: last?.nightlyPrice ?? "", availableRooms: last?.availableRooms ?? form.roomCount }]);
            }}
            className="text-sm font-medium text-accent-ink hover:underline"
          >
            + Add a period
          </button>
          {errors.periods.map((m) => (
            <p key={m} className="text-xs text-danger">
              {m}
            </p>
          ))}
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          {room ? "Save room" : "Add room"}
        </Button>
      </div>
    </form>
  );
}
