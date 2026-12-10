"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import { passwordProblems } from "@/lib/validation";

type Errors = { currentPassword?: string[]; newPassword?: string[]; confirm?: string[]; general: string[] };

/**
 * ACC-08 (and the forced change after ACC-07a / ACC-13): the backend revokes every session
 * on success, so the user signs in again with the new password.
 */
export function PasswordForm({ next, submitLabel = "Change password" }: { next?: string | null; submitLabel?: string }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = { general: [] };
    if (!form.currentPassword) found.currentPassword = ["Enter your current password."];
    const problems = passwordProblems(form.newPassword);
    if (problems.length) found.newPassword = problems;
    else if (form.newPassword === form.currentPassword) found.newPassword = ["Choose a password different from the current one."];
    if (form.confirm !== form.newPassword) found.confirm = ["The passwords do not match."];
    setErrors(found);
    if (found.currentPassword || found.newPassword || found.confirm) return;

    setSaving(true);
    try {
      await api("/auth/password", { method: "POST", body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      setUser(null);
      const target = next ? `/login?notice=password-changed&next=${encodeURIComponent(next)}` : "/login?notice=password-changed";
      router.replace(target);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        const general = error.general(["currentPassword", "newPassword"]);
        setErrors({ general, currentPassword: error.forField("currentPassword"), newPassword: error.forField("newPassword") });
      } else setErrors({ general: ["Could not change your password. Please try again."] });
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <ErrorList messages={errors.general} />
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={form.currentPassword}
        onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
        errors={errors.currentPassword}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        value={form.newPassword}
        onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
        errors={errors.newPassword}
        hint="At least 8 characters, with at least one letter and one digit."
      />
      <TextField
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        value={form.confirm}
        onChange={(e) => setForm({ ...form, confirm: e.target.value })}
        errors={errors.confirm}
      />
      <Button type="submit" loading={saving}>
        {saving ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
