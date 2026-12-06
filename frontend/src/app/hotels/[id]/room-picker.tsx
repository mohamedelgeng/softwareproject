"use client";

import { useState } from "react";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { encodeSelection, type Room } from "@/lib/hotels";
import { money } from "@/lib/format";

/**
 * HTL-15: choose how many of each available room type to book. Shows the capacity against
 * the guests and the running total; continuing goes to guest details (sign-in first if needed).
 */
export function RoomPicker({ hotelId, rooms, checkIn, checkOut, guests, nights }: { hotelId: string; rooms: Room[]; checkIn: string; checkOut: string; guests: number; nights: number }) {
  const [selection, setSelection] = useState<Record<string, number>>({});
  const chosen = rooms.filter((r) => (selection[r.id] ?? 0) > 0);
  const roomCount = chosen.reduce((s, r) => s + selection[r.id], 0);
  const capacity = chosen.reduce((s, r) => s + selection[r.id] * r.capacity, 0);
  const total = chosen.reduce((s, r) => s + selection[r.id] * (r.totalStayPrice ?? 0), 0);
  const problem = !roomCount ? null : capacity < guests ? `These rooms sleep ${capacity}; add rooms for ${guests} guests.` : roomCount > guests ? "Each room needs at least one guest." : null;
  const href = `/hotels/${hotelId}/book?${new URLSearchParams({ checkIn, checkOut, guests: String(guests), rooms: encodeSelection(selection) }).toString()}`;

  return (
    <div className="space-y-4 pb-24">
      <ul className="space-y-3">
        {rooms.map((room) => {
          const count = selection[room.id] ?? 0;
          return (
            <li key={room.id} className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-surface p-5 transition-colors ${count ? "border-accent shadow-card" : "border-line"}`}>
              <div className="space-y-1">
                <p className="font-display text-xl font-semibold">{room.name}</p>
                <p className="text-sm text-muted">
                  {room.type} · {room.beds} bed{room.beds === 1 ? "" : "s"} · sleeps {room.capacity}
                </p>
                {(room.availableRooms ?? 0) <= 2 && <p className="text-xs font-medium text-warning">Only {room.availableRooms} left for these dates</p>}
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <p className="font-display text-2xl font-semibold">{money(room.nightlyPrice ?? 0)}</p>
                  <p className="text-xs text-muted">
                    per night · {money(room.totalStayPrice ?? 0)} for {nights} night{nights === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex items-center rounded-full border border-line" role="group" aria-label={`${room.name} rooms`}>
                  <button
                    type="button"
                    className="h-9 w-9 rounded-full text-lg text-ink hover:bg-surface-2 disabled:opacity-40"
                    disabled={count === 0}
                    onClick={() => setSelection({ ...selection, [room.id]: count - 1 })}
                    aria-label={`One fewer ${room.name}`}
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-sm font-medium" aria-live="polite">
                    {count}
                  </span>
                  <button
                    type="button"
                    className="h-9 w-9 rounded-full text-lg text-ink hover:bg-surface-2 disabled:opacity-40"
                    disabled={count >= (room.availableRooms ?? 0)}
                    onClick={() => setSelection({ ...selection, [room.id]: count + 1 })}
                    aria-label={`One more ${room.name}`}
                  >
                    +
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-float backdrop-blur">
        <div className="text-sm">
          {roomCount ? (
            <>
              <span className="font-display text-lg font-semibold">{money(total)}</span>
              <span className="text-muted">
                {" "}
                for {roomCount} room{roomCount === 1 ? "" : "s"} · {nights} night{nights === 1 ? "" : "s"} · sleeps {capacity}
              </span>
              {problem && <p className="text-xs text-danger">{problem}</p>}
            </>
          ) : (
            <span className="text-muted">Choose one or more rooms for {guests} guest{guests === 1 ? "" : "s"}.</span>
          )}
        </div>
        {roomCount && !problem ? (
          <ButtonLink href={href}>Continue to guest details</ButtonLink>
        ) : (
          <span className={buttonClass("primary", "pointer-events-none opacity-60")} aria-disabled>
            Continue to guest details
          </span>
        )}
      </div>
    </div>
  );
}
