"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { api, ApiError } from "@/lib/api";

/** ACC-02: reminds an unconfirmed traveller to open the emailed link, with a resend button. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  if (!user || user.role !== "user" || user.emailVerified) return null;

  async function resend() {
    setState("sending");
    try {
      await api("/auth/verify-email/resend", { method: "POST" });
      setState("sent");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.messages[0] : "Could not send the email.");
      setState("error");
    }
  }

  return (
    <div role="status" className="border-b border-line bg-accent-soft">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm text-ink sm:px-6">
        <span aria-hidden className="text-accent-ink">✉</span>
        <span>
          Confirm your email address to start booking. We sent a link to <strong className="font-medium">{user.email}</strong>.
        </span>
        {state === "sent" ? (
          <span className="font-medium text-success">New link sent.</span>
        ) : (
          <button type="button" onClick={resend} disabled={state === "sending"} className="font-medium text-accent-ink underline underline-offset-4 disabled:opacity-60">
            {state === "sending" ? "Sending…" : "Resend link"}
          </button>
        )}
        {state === "error" && <span className="text-danger">{message}</span>}
      </p>
    </div>
  );
}

/** Reloads the signed-in user once, e.g. after the email was confirmed, so the banner disappears. */
export function RefreshSignedInUser() {
  const { reload } = useAuth();
  useEffect(() => {
    void reload();
  }, [reload]);
  return null;
}
