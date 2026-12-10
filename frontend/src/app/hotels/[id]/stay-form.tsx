"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { nightsBetween } from "@/lib/hotels";
import { today } from "@/lib/format";
import { startNavigation } from "@/components/layout/navigation-progress";

/** Choose or change the stay dates and guests on a hotel page, then reload its availability. */
export function StayForm({ hotelId, initial }: { hotelId: string; initial: { checkIn: string; checkOut: string; guests: number } }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<{ checkIn?: string[]; checkOut?: string[] }>({});
  const nights = v.checkIn && v.checkOut > v.checkIn ? nightsBetween(v.checkIn, v.checkOut) : 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: typeof errors = {};
    if (!v.checkIn) found.checkIn = ["Choose a check-in date."];
    else if (v.checkIn < today()) found.checkIn = ["Check-in cannot be in the past."];
    if (!v.checkOut || (v.checkIn && v.checkOut <= v.checkIn)) found.checkOut = ["Check-out must be after check-in."];
    setErrors(found);
    if (found.checkIn || found.checkOut) return;
    startNavigation(`/hotels/${hotelId}?${new URLSearchParams({ checkIn: v.checkIn, checkOut: v.checkOut, guests: String(v.guests) }).toString()}#rooms`);
    router.push(`/hotels/${hotelId}?${new URLSearchParams({ checkIn: v.checkIn, checkOut: v.checkOut, guests: String(v.guests) }).toString()}#rooms`);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-[1fr_1fr_0.6fr_auto] sm:items-start">
      <TextField label="Check-in" type="date" min={today()} value={v.checkIn} onChange={(e) => setV({ ...v, checkIn: e.target.value })} errors={errors.checkIn} />
      <TextField
        label="Check-out"
        type="date"
        min={v.checkIn || today()}
        value={v.checkOut}
        onChange={(e) => setV({ ...v, checkOut: e.target.value })}
        errors={errors.checkOut}
        hint={nights ? `${nights} night${nights === 1 ? "" : "s"}` : undefined}
      />
      <SelectField label="Guests" value={v.guests} onChange={(e) => setV({ ...v, guests: Number(e.target.value) })}>
        {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </SelectField>
      <Button type="submit" className="sm:mt-6">
        {initial.checkIn ? "Update" : "Check availability"}
      </Button>
    </form>
  );
}
