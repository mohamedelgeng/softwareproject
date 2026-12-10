"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import { afterLogin } from "@/lib/navigation";
import type { User } from "@/lib/types";

type Errors = { email?: string[]; password?: string[]; general: string[] };

/** ACC-04, ACC-05, ACC-10: sign in, then go back to the page that asked for it. */
export function LoginForm({ next }: { next: string | null }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = { general: [] };
    if (!email.trim()) found.email = ["Enter your email address."];
    if (!password) found.password = ["Enter your password."];
    setErrors(found);
    if (found.email || found.password) return;

    setSubmitting(true);
    try {
      const { user } = await api<{ user: User }>("/auth/login", { method: "POST", body: { email: email.trim(), password } });
      setUser(user);
      router.replace(afterLogin(user, next));
      router.refresh();
    } catch (error) {
      // The backend's wording is shown as-is: a generic "Invalid email or password.",
      // "Account suspended." or the 15-minute lockout message.
      const messages = error instanceof ApiError ? error.messages : ["Sign-in failed. Please try again."];
      setErrors({ general: messages });
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} errors={errors.email} />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        errors={errors.password}
      />
      <Button type="submit" loading={submitting} className="w-full">
        {submitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
