"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextField } from "@/components/ui/field";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import { afterLogin } from "@/lib/navigation";
import { passwordProblems } from "@/lib/validation";
import type { User } from "@/lib/types";

type Field = "name" | "email" | "password" | "termsAccepted";
type Errors = Partial<Record<Field, string[]>> & { general: string[] };
const FIELDS: Field[] = ["name", "email", "password", "termsAccepted"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ACC-01: register with name, unique email, a valid password and the consent checkbox. */
export function RegisterForm({ next }: { next: string | null }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "", termsAccepted: false });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [submitting, setSubmitting] = useState(false);

  function validate(): Errors {
    const found: Errors = { general: [] };
    if (!form.name.trim()) found.name = ["Enter your name."];
    else if (form.name.trim().length > 100) found.name = ["Use at most 100 characters."];
    if (!EMAIL.test(form.email.trim())) found.email = ["Enter a valid email address."];
    const password = passwordProblems(form.password);
    if (password.length) found.password = password;
    if (!form.termsAccepted) found.termsAccepted = ["You must accept the terms and privacy policy."];
    return found;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (FIELDS.some((f) => found[f])) return;

    setSubmitting(true);
    const body = { name: form.name.trim(), email: form.email.trim(), password: form.password, termsAccepted: form.termsAccepted };
    try {
      await api("/auth/register", { method: "POST", body });
      // Sign straight in so the visitor can continue what they were doing (ACC-10).
      const { user } = await api<{ user: User }>("/auth/login", { method: "POST", body: { email: body.email, password: body.password } });
      setUser(user);
      router.replace(afterLogin(user, next));
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        // Backend validation is the authority (GEN-13): show its messages by field when possible.
        if (error.status === 409) {
          // "An account with this email already exists." belongs next to the email field.
          setErrors({ general: [], email: [error.messages[0]] });
        } else {
          const mapped: Errors = { general: error.general(FIELDS) };
          for (const f of FIELDS) {
            const messages = error.forField(f);
            if (messages.length) mapped[f] = messages;
          }
          setErrors(mapped);
        }
      } else {
        setErrors({ general: ["Registration failed. Please try again."] });
      }
      setSubmitting(false);
    }
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      <TextField label="Name" autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} errors={errors.name} />
      <TextField label="Email" type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} errors={errors.email} />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        value={form.password}
        onChange={(e) => set("password", e.target.value)}
        errors={errors.password}
        hint="At least 8 characters, with at least one letter and one digit."
      />
      <CheckboxField
        label="I accept the terms of use and the privacy policy."
        checked={form.termsAccepted}
        onChange={(e) => set("termsAccepted", e.target.checked)}
        errors={errors.termsAccepted}
      />
      <Button type="submit" loading={submitting} className="w-full">
        {submitting ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
