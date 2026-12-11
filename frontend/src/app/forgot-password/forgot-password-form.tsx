"use client";

import { useState } from "react";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { api, ApiError } from "@/lib/api";

/** ACC-07: the answer is the same whether or not the address has an account. */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ email?: string[]; general: string[] }>({ general: [] });
  const [sent, setSent] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErrors({ email: ["Enter a valid email address."], general: [] });
    setErrors({ general: [] });
    setSubmitting(true);
    try {
      const { message } = await api<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
      setSent(message);
    } catch (error) {
      setErrors({ general: error instanceof ApiError ? error.messages : ["Something went wrong. Please try again."] });
    } finally {
      setSubmitting(false);
    }
  }

  if (sent)
    return (
      <Alert tone="success" title="Check your inbox">
        {sent} Didn&apos;t get it? Check your spam folder, or{" "}
        <button type="button" onClick={() => setSent(null)} className="font-medium underline">
          send another link
        </button>
        .
      </Alert>
    );

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} errors={errors.email} />
      <Button type="submit" loading={submitting} className="w-full">
        {submitting ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
