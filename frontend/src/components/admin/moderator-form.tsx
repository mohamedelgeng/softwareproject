"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { temporaryPassword, type ProviderType } from "@/lib/admin";
import { api, ApiError } from "@/lib/api";

type Option = { id: string; name: string; detail: string };
const FIELDS = ["name", "email", "temporaryPassword", "providerId"];

/**
 * ACC-13: create a hotel or airline moderator linked to exactly one provider, with a
 * temporary password the moderator must change at first sign-in.
 */
export function ModeratorForm({ hotels, airlines, initialType, initialProvider }: { hotels: Option[]; airlines: Option[]; initialType: ProviderType; initialProvider?: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", temporaryPassword: temporaryPassword(), providerType: initialType, providerId: initialProvider ?? "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [general, setGeneral] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ name: string; email: string; password: string; provider: string } | null>(null);
  const options = form.providerType === "hotel" ? hotels : airlines;
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function validate() {
    const found: Record<string, string[]> = {};
    if (!form.name.trim()) found.name = ["Enter the moderator's name."];
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) found.email = ["Enter a valid email address."];
    if (form.temporaryPassword.length < 8 || !/[A-Za-z]/.test(form.temporaryPassword) || !/\d/.test(form.temporaryPassword)) found.temporaryPassword = ["Use at least 8 characters with a letter and a number."];
    if (!options.some((o) => o.id === form.providerId)) found.providerId = [`Choose the ${form.providerType} this moderator manages.`];
    return found;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    setGeneral([]);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api("/admin/accounts/moderators", { method: "POST", body: { ...form, name: form.name.trim(), email: form.email.trim().toLowerCase() } });
      setCreated({ name: form.name.trim(), email: form.email.trim().toLowerCase(), password: form.temporaryPassword, provider: options.find((o) => o.id === form.providerId)?.name ?? "" });
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(Object.fromEntries(FIELDS.map((f) => [f, error.forField(f)]).filter(([, m]) => m.length)));
        setGeneral(error.general(FIELDS));
      } else setGeneral(["Could not create the moderator. Please try again."]);
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <Card title="Moderator created" description="Share these details privately. The moderator must choose a new password at first sign-in.">
        <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted">Name</dt>
          <dd>{created.name}</dd>
          <dt className="text-muted">Email</dt>
          <dd>{created.email}</dd>
          <dt className="text-muted">Temporary password</dt>
          <dd className="font-mono font-semibold">{created.password}</dd>
          <dt className="text-muted">Manages</dt>
          <dd>{created.provider}</dd>
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(`${created.email}\n${created.password}`)}>
            Copy email and password
          </Button>
          <Link href="/admin/accounts?role=moderator" className={buttonClass("primary")}>
            Back to accounts
          </Link>
          <Button
            variant="ghost"
            onClick={() => {
              setCreated(null);
              setForm({ name: "", email: "", temporaryPassword: temporaryPassword(), providerType: form.providerType, providerId: "" });
            }}
          >
            Create another
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <ErrorList messages={general} />
      <Card title="Account" description="The moderator signs in with this email.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Full name" value={form.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} errors={errors.name} autoComplete="off" />
          <TextField label="Email" type="email" value={form.email} maxLength={254} onChange={(e) => set({ email: e.target.value })} errors={errors.email} autoComplete="off" />
          <div className="sm:col-span-2">
            <TextField
              label="Temporary password"
              value={form.temporaryPassword}
              onChange={(e) => set({ temporaryPassword: e.target.value })}
              errors={errors.temporaryPassword}
              hint="At least 8 characters with a letter and a number. Shown again after saving so you can share it."
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" className="mt-2 text-sm text-accent-ink hover:underline" onClick={() => set({ temporaryPassword: temporaryPassword() })}>
              Generate another
            </button>
          </div>
        </div>
      </Card>
      <Card title="Provider" description="Each hotel or airline has one moderator. Only providers without one are listed.">
        <fieldset className="mb-4 flex gap-2">
          <legend className="sr-only">Provider type</legend>
          {(["hotel", "airline"] as const).map((t) => (
            <label key={t} className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${form.providerType === t ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-surface text-muted hover:text-ink"}`}>
              <input type="radio" name="providerType" value={t} checked={form.providerType === t} onChange={() => set({ providerType: t, providerId: "" })} className="sr-only" />
              {t === "hotel" ? `Hotel (${hotels.length} available)` : `Airline (${airlines.length} available)`}
            </label>
          ))}
        </fieldset>
        {options.length === 0 ? (
          <Alert tone="info">
            Every active {form.providerType} already has a moderator.{" "}
            <Link href={`/admin/providers/new?type=${form.providerType}`} className="font-medium underline">
              Add a {form.providerType}
            </Link>{" "}
            first.
          </Alert>
        ) : (
          <SelectField label={form.providerType === "hotel" ? "Hotel" : "Airline"} value={form.providerId} onChange={(e) => set({ providerId: e.target.value })} errors={errors.providerId}>
            <option value="">Choose…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} · {o.detail}
              </option>
            ))}
          </SelectField>
        )}
      </Card>
      <div className="flex justify-end gap-2">
        <Link href="/admin/accounts" className={buttonClass("secondary")}>
          Cancel
        </Link>
        <Button type="submit" loading={busy}>
          Create moderator
        </Button>
      </div>
    </form>
  );
}
