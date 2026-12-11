"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { Alert, ErrorList } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import type { Currency, User } from "@/lib/types";

type Field = "name" | "phone" | "preferredCurrency";
type Errors = Partial<Record<Field, string[]>> & { general: string[] };
const FIELDS: Field[] = ["name", "phone", "preferredCurrency"];

/** ACC-09: edit name, phone and preferred currency; saved only if every field is valid. */
export function ProfileForm({ user, currencies }: { user: User; currencies: Currency[] }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [form, setForm] = useState({ name: user.name, phone: user.phone ?? "", preferredCurrency: user.preferredCurrency });
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const found: Errors = { general: [] };
    if (!form.name.trim()) found.name = ["Enter your name."];
    else if (form.name.trim().length > 100) found.name = ["Use at most 100 characters."];
    if (form.phone && !/^[+()\-\s.\d]{0,30}$/.test(form.phone)) found.phone = ["Use digits, spaces and + ( ) - . only, up to 30 characters."];
    setErrors(found);
    if (FIELDS.some((f) => found[f])) return;

    setSaving(true);
    try {
      const updated = await api<User>("/accounts/me", {
        method: "PATCH",
        body: { name: form.name.trim(), phone: form.phone.trim() || null, preferredCurrency: form.preferredCurrency },
      });
      setUser(updated);
      setSaved(true);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        const mapped: Errors = { general: error.general(FIELDS) };
        for (const f of FIELDS) if (error.forField(f).length) mapped[f] = error.forField(f);
        setErrors(mapped);
      } else setErrors({ general: ["Could not save your profile. Please try again."] });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {saved && <Alert tone="success">Profile saved.</Alert>}
      <ErrorList messages={errors.general} />
      <TextField label="Name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} errors={errors.name} />
      <TextField
        label="Phone number"
        type="tel"
        autoComplete="tel"
        value={form.phone}
        onChange={(e) => setForm({ ...form, phone: e.target.value })}
        errors={errors.phone}
        hint="Optional."
      />
      <SelectField
        label="Preferred currency"
        value={form.preferredCurrency}
        onChange={(e) => setForm({ ...form, preferredCurrency: e.target.value })}
        errors={errors.preferredCurrency}
        hint="Itinerary budgets are converted to this currency. Booking prices stay in EGP."
      >
        {currencies.map((c) => (
          <option key={c.code} value={c.code}>
            {c.code} · {c.name}
          </option>
        ))}
      </SelectField>
      <Button type="submit" loading={saving}>
        {saving ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
