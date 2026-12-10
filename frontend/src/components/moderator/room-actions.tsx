"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";
import { shortDate, today } from "@/lib/format";
import { addDays, nightsBetween, type ModRoom } from "@/lib/moderator";

/**
 * HTL-06: deactivate or reactivate a room, or delete one that was never reserved. Both are
 * refused while the room has a pending or confirmed reservation; the backend explains why.
 */
export function RoomStatusActions({ hotelId, room, redirectTo }: { hotelId: string; room: ModRoom; redirectTo?: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"deactivate" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const active = room.status === "active";

  async function run(action: "activate" | "deactivate" | "delete") {
    setBusy(true);
    setErrors([]);
    try {
      if (action === "delete") await api(`/hotels/${hotelId}/rooms/${room.id}`, { method: "DELETE" });
      else await api(`/hotels/${hotelId}/rooms/${room.id}/status`, { method: "PATCH", body: { status: action === "activate" ? "active" : "inactive" } });
      setConfirm(null);
      if (action === "delete" && redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not update the room."]);
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {active ? (
          <Button variant="secondary" onClick={() => setConfirm("deactivate")} disabled={busy}>
            Deactivate
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => void run("activate")} loading={busy}>
            Reactivate
          </Button>
        )}
        {!room.everReserved && (
          <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setConfirm("delete")} disabled={busy}>
            Delete
          </Button>
        )}
      </div>
      <ErrorList messages={errors} />
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "delete" ? `Delete ${room.name}?` : `Deactivate ${room.name}?`}
        confirmLabel={confirm === "delete" ? "Delete room" : "Deactivate"}
        onConfirm={() => void run(confirm!)}
        onCancel={() => setConfirm(null)}
        loading={busy}
        tone={confirm === "delete" ? "danger" : "primary"}
      >
        {confirm === "delete"
          ? "The room and its availability are removed for good. Only rooms that were never reserved can be deleted."
          : "Guests will no longer find or book this room. You can reactivate it later. Rooms with upcoming reservations or holds cannot be deactivated."}
      </ConfirmDialog>
    </div>
  );
}

/** HTL-06: block dates for maintenance or private use, or lift a block. */
export function BlockDates({ hotelId, roomId }: { hotelId: string; roomId: string }) {
  const router = useRouter();
  const start = addDays(today(), 1);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(addDays(start, 2));
  const [busy, setBusy] = useState<"block" | "unblock" | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState("");
  const nights = from && to && to > from ? nightsBetween(from, to) : 0;

  async function run(action: "block" | "unblock") {
    setErrors([]);
    setDone("");
    if (!nights) return setErrors(["The end date must be after the start date."]);
    setBusy(action);
    try {
      if (action === "block") await api(`/hotels/${hotelId}/rooms/${roomId}/blocks`, { method: "POST", body: { startDate: from, endDate: to } });
      else await api(`/hotels/${hotelId}/rooms/${roomId}/blocks?startDate=${from}&endDate=${to}`, { method: "DELETE" });
      setDone(`${action === "block" ? "Blocked" : "Unblocked"} ${shortDate(from)} – ${shortDate(to)} (${nights} night${nights === 1 ? "" : "s"}).`);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not update the dates."]);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="From" type="date" value={from} min={today()} onChange={(e) => setFrom(e.target.value)} />
        <TextField label="To (not included)" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} hint={nights ? `${nights} night${nights === 1 ? "" : "s"}` : undefined} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void run("block")} loading={busy === "block"} disabled={busy !== null}>
          Block dates
        </Button>
        <Button variant="secondary" onClick={() => void run("unblock")} loading={busy === "unblock"} disabled={busy !== null}>
          Remove block
        </Button>
      </div>
      {done && <Alert tone="success">{done}</Alert>}
      <ErrorList messages={errors} />
      <p className="text-xs text-muted">Dates with a reservation, a payment hold or an existing block cannot be blocked. Blocked dates are not offered to guests.</p>
    </div>
  );
}
