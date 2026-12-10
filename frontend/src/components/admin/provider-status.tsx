"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { AdminProvider } from "@/lib/admin";
import { api, ApiError } from "@/lib/api";

/**
 * ACC-15: deactivate or reactivate a hotel or airline. A deactivated provider is hidden from
 * search and cannot be booked; confirmed bookings stay valid. Its moderator and travellers
 * with upcoming bookings are notified.
 */
export function ProviderStatus({ provider }: { provider: AdminProvider }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const deactivating = provider.status === "active";
  const noun = provider.type === "airline" ? "airline" : "hotel";

  async function change() {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/admin/accounts/providers/${provider.type}/${provider.id}/status`, { method: "PATCH", body: { status: deactivating ? "deactivated" : "active" } });
      setOpen(false);
      router.refresh();
    } catch (error) {
      setOpen(false);
      setErrors(error instanceof ApiError ? error.messages : [`Could not change the ${noun}.`]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Button variant={deactivating ? "secondary" : "primary"} className="px-3.5 py-1.5 text-xs" onClick={() => setOpen(true)}>
        {deactivating ? "Deactivate" : "Reactivate"}
      </Button>
      <ErrorList messages={errors} />
      <ConfirmDialog
        open={open}
        title={`${deactivating ? "Deactivate" : "Reactivate"} ${provider.name}?`}
        confirmLabel={deactivating ? `Deactivate ${noun}` : `Reactivate ${noun}`}
        tone={deactivating ? "danger" : "primary"}
        loading={busy}
        onConfirm={() => void change()}
        onCancel={() => setOpen(false)}
      >
        {deactivating ? (
          <p>
            The {noun} {provider.type === "airline" ? "and its flights disappear" : "disappears"} from search and cannot be booked. Confirmed bookings stay valid. {provider.moderator ? "Its moderator and travellers" : "Travellers"} with upcoming bookings are notified.
          </p>
        ) : (
          <p>The {noun} appears in search again and can be booked. {provider.moderator ? "Its moderator is notified." : ""}</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
