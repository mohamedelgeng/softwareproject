"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CheckboxField } from "@/components/ui/field";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import type { Booking } from "@/lib/bookings";
import { describeTiers } from "@/lib/flights";
import { hotelTiers, type HotelRoomsPage } from "@/lib/hotels";

/**
 * "Hold the same rooms again" for an expired hotel reservation: a new hold with the same hotel,
 * dates, rooms and guests (Expired stays final, GEN-11), after accepting the hotel's current
 * policies (PAY-02). Availability and prices are checked again by the backend (HTL-18).
 */
export function RebookHotel({ booking, hotelId }: { booking: Pick<Booking, "checkIn" | "checkOut" | "items">; hotelId: string }) {
  const router = useRouter();
  const [data, setData] = useState<HotelRoomsPage | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [acceptError, setAcceptError] = useState<string[]>();
  const [loading, setLoading] = useState(false);
  const [holding, setHolding] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function open() {
    setErrors([]);
    setLoading(true);
    try {
      const query = new URLSearchParams({ checkIn: booking.checkIn!, checkOut: booking.checkOut!, page: "1", limit: "10" });
      setData(await api<HotelRoomsPage>(`/hotels/${hotelId}/rooms?${query.toString()}`));
      setAccepted(false);
    } catch {
      setErrors(["The hotel could not be loaded. Please try again."]);
    } finally {
      setLoading(false);
    }
  }

  async function hold() {
    if (!accepted) {
      setAcceptError(["Accept the hotel's policies to continue."]);
      return;
    }
    setHolding(true);
    try {
      const created = await api<{ id: string }>("/bookings/hotels", {
        method: "POST",
        body: {
          hotelId,
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
          rooms: booking.items.map((i) => ({ roomId: i.roomId, rooms: i.rooms, occupancies: i.occupancies })),
          acceptPolicies: true,
        },
      });
      router.push(`/bookings/${created.id}/pay`);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["The rooms could not be held. Please try again."]);
      setData(null);
      setHolding(false);
    }
  }

  const unavailable = data ? booking.items.some((i) => (data.rooms.find((r) => r.id === i.roomId)?.availableRooms ?? 0) < i.rooms) : false;

  return (
    <div className="space-y-3">
      <ErrorList messages={errors} />
      <Button onClick={() => void open()} loading={loading}>
        Hold the same rooms again
      </Button>
      <ConfirmDialog
        open={data !== null}
        title="Hold the same rooms again?"
        confirmLabel={unavailable ? "Not available" : "Hold rooms"}
        tone="primary"
        loading={holding}
        onConfirm={() => (unavailable ? setData(null) : void hold())}
        onCancel={() => setData(null)}
      >
        {data && (
          <div className="space-y-3 text-ink">
            {unavailable ? (
              <p className="text-danger">Some of these rooms are no longer free for your dates. Choose rooms again on the hotel page.</p>
            ) : (
              <>
                <p className="text-muted">Same hotel, dates, rooms and guests. Current prices apply; your rooms are held for 10 minutes while you pay.</p>
                <p className="text-sm">
                  Check-in from {data.hotel.checkInTime}, check-out by {data.hotel.checkOutTime}.
                </p>
                <ul className="list-disc pl-5 text-sm text-muted">
                  {describeTiers(hotelTiers(data.hotel.cancellationTiers), "check-in").map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <CheckboxField
                  label="I accept the hotel's check-in, check-out and cancellation policies."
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
