"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";

type Errors = { password?: string[]; confirm?: string[]; general: string[] };

/** ACC-07: sets the new password; every session is signed out, so the user signs in again. */
export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [submitting, setSubmitting] = useState(false);
  const [expired, setExpired] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = { general: [] };
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) found.password = ["Use at least 8 characters, including a letter and a number."];
    if (confirm !== password) found.confirm = ["The passwords do not match."];
    setErrors(found);
    if (found.password || found.confirm) return;
    setSubmitting(true);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, newPassword: password } });
      setUser(null);
      router.replace("/login?notice=password-reset");
    } catch (error) {
      const messages = error instanceof ApiError ? error.messages : ["Something went wrong. Please try again."];
      setExpired(error instanceof ApiError && error.status === 400 && messages.some((m) => m.includes("link")));
      setErrors({ general: messages });
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      {expired && (
        <p className="text-sm">
          <Link href="/forgot-password" className="font-medium text-accent-ink underline">
            Request a new reset link
          </Link>
        </p>
      )}
      <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} errors={errors.password} hint="At least 8 characters, including a letter and a number." />
      <TextField label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} errors={errors.confirm} />
      <Button type="submit" loading={submitting} className="w-full">
        {submitting ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
