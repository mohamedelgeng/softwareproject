"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { ImagePicker } from "@/components/ui/image-picker";
import type { ProviderType } from "@/lib/admin";
import { api, ApiError } from "@/lib/api";

type City = { code: string; name: string; countryCode: string; country: string };
const HOTEL_FIELDS = ["name", "description", "cityCode", "address", "starClass"];
const AIRLINE_FIELDS = ["name", "code"];

/**
 * FLT-01 / HTL-01: an admin adds an airline (name, code, logo) or a hotel (name, description,
 * city, address, stars, photos). The provider's moderator completes the rest of the profile.
 */
export function ProviderForm({ type, cities }: { type: ProviderType; cities: City[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", code: "", description: "", cityCode: "", address: "", starClass: "4" });
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [general, setGeneral] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const city = cities.find((c) => c.code === form.cityCode);
  const fields = type === "hotel" ? HOTEL_FIELDS : AIRLINE_FIELDS;

  function validate() {
    const found: Record<string, string[]> = {};
    if (!form.name.trim()) found.name = [`Enter the ${type}'s name.`];
    if (type === "airline" && !/^[A-Za-z0-9]{2,4}$/.test(form.code.trim())) found.code = ["Use 2 to 4 letters or digits, e.g. AZC."];
    if (type === "hotel") {
      if (form.description.trim().length < 20) found.description = ["Describe the hotel in at least 20 characters."];
      if (!city) found.cityCode = ["Choose a city."];
      if (!form.address.trim()) found.address = ["Enter the street address."];
    }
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
      const created = await api<{ id: string; name: string }>(type === "airline" ? "/airlines" : "/hotels", {
        method: "POST",
        body:
          type === "airline"
            ? { name: form.name.trim(), code: form.code.trim().toUpperCase(), ...(images[0] ? { logoUrl: images[0] } : {}) }
            : { name: form.name.trim(), description: form.description.trim(), cityCode: form.cityCode, countryCode: city!.countryCode, address: form.address.trim(), starClass: Number(form.starClass), imageUrls: images },
      });
      router.push(`/admin/providers?type=${type}&created=${encodeURIComponent(created.id)}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(Object.fromEntries(fields.map((f) => [f, error.forField(f)]).filter(([, m]) => m.length)));
        setGeneral(error.general(fields));
      } else setGeneral([`Could not add the ${type}. Please try again.`]);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <ErrorList messages={general} />
      {type === "airline" ? (
        <Card title="Airline" description="The code prefixes every flight number and cannot be changed later.">
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <TextField label="Airline name" value={form.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} errors={errors.name} />
            <TextField label="Code" value={form.code} maxLength={4} onChange={(e) => set({ code: e.target.value.toUpperCase() })} errors={errors.code} hint="2–4 letters or digits" className="uppercase" />
          </div>
          <div className="mt-4">
            <ImagePicker id="new-airline-logo" label="Logo (optional)" images={images} onChange={setImages} onUploadingChange={setUploading} max={1} columns="grid-cols-3" />
          </div>
        </Card>
      ) : (
        <Card title="Hotel" description="Rooms, prices, amenities and policies are added by the hotel's moderator.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField label="Hotel name" value={form.name} maxLength={160} onChange={(e) => set({ name: e.target.value })} errors={errors.name} />
            </div>
            <SelectField label="City" value={form.cityCode} onChange={(e) => set({ cityCode: e.target.value })} errors={errors.cityCode} hint={city ? `Country: ${city.country}` : undefined}>
              <option value="">Choose a city…</option>
              {cities.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}, {c.country}
                </option>
              ))}
            </SelectField>
            <SelectField label="Star class" value={form.starClass} onChange={(e) => set({ starClass: e.target.value })} errors={errors.starClass}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {"★".repeat(n)} {n}-star
                </option>
              ))}
            </SelectField>
            <div className="sm:col-span-2">
              <TextField label="Address" value={form.address} maxLength={500} onChange={(e) => set({ address: e.target.value })} errors={errors.address} />
            </div>
            <div className="sm:col-span-2">
              <TextAreaField label="Description" rows={5} maxLength={3000} value={form.description} onChange={(e) => set({ description: e.target.value })} errors={errors.description} />
            </div>
          </div>
          <div className="mt-4">
            <ImagePicker id="new-hotel-photos" label="Photos (optional)" images={images} onChange={setImages} onUploadingChange={setUploading} />
          </div>
        </Card>
      )}
      <div className="flex justify-end gap-2">
        <Link href={`/admin/providers?type=${type}`} className={buttonClass("secondary")}>
          Cancel
        </Link>
        <Button type="submit" loading={busy} disabled={uploading}>
          Add {type}
        </Button>
      </div>
    </form>
  );
}
