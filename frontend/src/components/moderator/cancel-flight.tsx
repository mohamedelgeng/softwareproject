"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api, ApiError } from "@/lib/api";

/**
 * FLT-06: cancel a Scheduled flight after confirmation. Its confirmed bookings are cancelled
 * with a 100% refund, pending holds are released and passengers are notified.
 */
export function CancelFlight({ flightId, flightNumber, confirmedBookings }: { flightId: string; flightNumber: string; confirmedBookings: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function cancel() {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/flights/${flightId}/cancel`, { method: "POST", body: { confirm: true } });
      setOpen(false);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not cancel the flight."]);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button variant="danger" onClick={() => setOpen(true)}>
        Cancel this flight
      </Button>
      <ErrorList messages={errors} />
      <ConfirmDialog open={open} title={`Cancel flight ${flightNumber}?`} confirmLabel="Cancel flight" onConfirm={() => void cancel()} onCancel={() => setOpen(false)} loading={busy}>
        <p>The flight is removed from search and cannot be booked again.</p>
        <p className="mt-2">
          {confirmedBookings > 0
            ? `${confirmedBookings} confirmed booking${confirmedBookings === 1 ? "" : "s"} will be cancelled with a full refund, and the passengers notified.`
            : "There are no confirmed bookings to refund."}{" "}
          Seats held for payment are released. This cannot be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
