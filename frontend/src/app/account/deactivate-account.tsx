"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";

/** ACC-12: deactivate after confirmation (GEN-03). The backend refuses while upcoming bookings exist. */
export function DeactivateAccount() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function deactivate() {
    setWorking(true);
    try {
      await api("/accounts/me/deactivate", { method: "POST", body: { confirm: true } });
      setUser(null);
      router.replace("/login?notice=deactivated");
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not deactivate the account. Please try again."]);
      setOpen(false);
      setWorking(false);
    }
  }

  return (
    <div className="space-y-4">
      <ErrorList messages={errors} />
      <Button variant="danger" onClick={() => setOpen(true)}>
        Deactivate my account
      </Button>
      <ConfirmDialog
        open={open}
        title="Deactivate your account?"
        confirmLabel="Deactivate"
        loading={working}
        onConfirm={() => void deactivate()}
        onCancel={() => setOpen(false)}
      >
        You will be signed out and will not be able to sign in again. Your posts and public itineraries will be hidden, and your comments and
        reviews will show as &ldquo;Deleted user&rdquo;. Accounts with upcoming confirmed bookings cannot be deactivated.
      </ConfirmDialog>
    </div>
  );
}
