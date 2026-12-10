"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { temporaryPassword, type AdminAccount } from "@/lib/admin";
import { api, ApiError } from "@/lib/api";

/**
 * ACC-15 / ACC-16: suspend or reactivate a traveller or moderator (they cannot sign in while
 * suspended; bookings and content stay). ACC-07a: set a temporary password they must change.
 */
export function AccountActions({ account }: { account: AdminAccount }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [resetOpen, setResetOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [resetErrors, setResetErrors] = useState<string[]>([]);
  const [passwordError, setPasswordError] = useState<string[]>([]);
  const [resetDone, setResetDone] = useState(false);

  if (account.role === "admin" || account.status === "deactivated") return <span className="text-xs text-muted">—</span>;
  const suspending = account.status === "active";
  const moderator = account.role === "moderator";

  async function changeStatus() {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/admin/accounts/${account.id}/${moderator ? "moderator-status" : "status"}`, { method: "PATCH", body: { status: suspending ? "suspended" : "active" } });
      setConfirm(false);
      router.refresh();
    } catch (error) {
      setConfirm(false);
      setErrors(error instanceof ApiError ? error.messages : ["Could not change the account status."]);
    } finally {
      setBusy(false);
    }
  }

  function openReset() {
    setPassword(temporaryPassword());
    setResetErrors([]);
    setPasswordError([]);
    setResetDone(false);
    setResetOpen(true);
  }

  async function reset(event: React.FormEvent) {
    event.preventDefault();
    setResetErrors([]);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return setPasswordError(["Use at least 8 characters with a letter and a number."]);
    setPasswordError([]);
    setBusy(true);
    try {
      await api(`/admin/accounts/${account.id}/temporary-password`, { method: "PATCH", body: { temporaryPassword: password } });
      setResetDone(true);
    } catch (error) {
      setResetErrors(error instanceof ApiError ? error.messages : ["Could not reset the password."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap justify-start gap-1.5 sm:justify-end">
        <Button variant={suspending ? "secondary" : "primary"} className="px-3.5 py-1.5 text-xs" onClick={() => setConfirm(true)}>
          {suspending ? "Suspend" : "Reactivate"}
        </Button>
        <Button variant="ghost" className="px-3.5 py-1.5 text-xs" onClick={openReset}>
          Reset password
        </Button>
      </div>
      <ErrorList messages={errors} />
      <ConfirmDialog
        open={confirm}
        title={`${suspending ? "Suspend" : "Reactivate"} ${account.name}?`}
        confirmLabel={suspending ? "Suspend account" : "Reactivate account"}
        tone={suspending ? "danger" : "primary"}
        loading={busy}
        onConfirm={() => void changeStatus()}
        onCancel={() => setConfirm(false)}
      >
        {suspending ? (
          <p>
            {account.email} will be signed out and cannot sign in until reactivated.{" "}
            {moderator ? `Their ${account.provider?.type ?? "provider"} stays listed; only this account is blocked.` : "Their bookings stay valid and their posts stay visible unless you hide them."} They get a notification.
          </p>
        ) : (
          <p>{account.email} can sign in again and is notified.</p>
        )}
      </ConfirmDialog>
      <Modal open={resetOpen} title={`Reset password for ${account.name}`} description="The account is signed out everywhere and must choose a new password at its next sign-in." onClose={() => setResetOpen(false)} busy={busy}>
        {resetDone ? (
          <div className="space-y-4">
            <Alert tone="success">
              Temporary password set. Give it to {account.email} privately: <span className="font-mono font-semibold">{password}</span>
            </Alert>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(password)}>
                Copy password
              </Button>
              <Button onClick={() => setResetOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={reset} noValidate className="space-y-4">
            <ErrorList messages={resetErrors} />
            <TextField label="Temporary password" value={password} onChange={(e) => setPassword(e.target.value)} errors={passwordError} hint="At least 8 characters with a letter and a number." autoComplete="off" spellCheck={false} />
            <div className="flex flex-wrap justify-between gap-2">
              <Button type="button" variant="ghost" onClick={() => setPassword(temporaryPassword())} disabled={busy}>
                Generate another
              </Button>
              <span className="flex gap-2">
                <Button type="button" variant="secondary" onClick={() => setResetOpen(false)} disabled={busy}>
                  Cancel
                </Button>
                <Button type="submit" loading={busy}>
                  Set temporary password
                </Button>
              </span>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
