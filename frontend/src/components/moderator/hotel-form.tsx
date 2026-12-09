"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { ImagePicker } from "@/components/ui/image-picker";
import { api, ApiError } from "@/lib/api";
import type { ModHotel } from "@/lib/moderator";
import { ChipInput, fromRows, tierProblems, TiersEditor, toRows, type TierRow } from "./policy-inputs";

const AMENITIES = ["Free Wi-Fi", "Pool", "Spa", "Gym", "Restaurant", "Bar", "Breakfast included", "Airport shuttle", "Parking", "Room service", "Air conditioning", "Family rooms"];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

type Errors = Record<string, string[] | undefined> & { general: string[] };

/**
 * HTL-01: the hotel moderator edits the profile (name, address, city and country,
 * description, photos, star class, amenities). HTL-09: check-in and check-out times.
 * HTL-10: cancellation tiers.
 */
export function HotelForm({ hotel, cities }: { hotel: ModHotel; cities: { code: string; name: string; countryCode: string; country: string }[] }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: hotel.name,
    description: hotel.description,
    address: hotel.address,
    cityCode: hotel.cityCode,
    starClass: String(hotel.starClass),
    amenities: hotel.amenities,
    imageUrls: hotel.imageUrls,
    checkInTime: hotel.checkInTime,
    checkOutTime: hotel.checkOutTime,
  });
  const [tiers, setTiers] = useState<TierRow[]>(toRows(hotel.cancellationTiers.map((t) => ({ days: t.daysBeforeCheckIn, refundPercentage: t.refundPercentage }))));
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);
  const city = cities.find((c) => c.code === form.cityCode);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const found: Errors = { general: [] };
    if (!form.name.trim()) found.name = ["Enter the hotel name."];
    if (!form.description.trim()) found.description = ["Describe the hotel for guests."];
    if (!form.address.trim()) found.address = ["Enter the street address."];
    if (!city) found.cityCode = ["Choose a city."];
    if (!TIME.test(form.checkInTime)) found.checkInTime = ["Use a time such as 15:00."];
    if (!TIME.test(form.checkOutTime)) found.checkOutTime = ["Use a time such as 11:00."];
    const tp = tierProblems(tiers);
    if (tp.length) found.tiers = tp;
    setErrors(found);
    if (Object.keys(found).some((k) => k !== "general" && found[k])) return;
    setSaving(true);
    try {
      await api(`/hotels/${hotel.id}`, {
        method: "PATCH",
        body: {
          name: form.name.trim(),
          description: form.description.trim(),
          address: form.address.trim(),
          cityCode: form.cityCode,
          countryCode: city!.countryCode,
          starClass: Number(form.starClass),
          amenities: form.amenities,
          imageUrls: form.imageUrls,
          checkInTime: form.checkInTime,
          checkOutTime: form.checkOutTime,
          cancellationTiers: fromRows(tiers).map((t) => ({ daysBeforeCheckIn: t.days, refundPercentage: t.refundPercentage })),
        },
      });
      setSaved(true);
      router.refresh();
    } catch (error) {
      setErrors({ general: error instanceof ApiError ? error.messages : ["Could not save. Please try again."] });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {saved && <Alert tone="success">Saved. Your hotel page shows the changes now; existing reservations keep the policy they were booked under.</Alert>}
      <ErrorList messages={errors.general} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="Profile" description="What guests see on your hotel page and in search results.">
          <div className="space-y-5">
            <TextField label="Hotel name" value={form.name} maxLength={160} onChange={(e) => setForm({ ...form, name: e.target.value })} errors={errors.name} />
            <TextAreaField label="Description" rows={6} maxLength={3000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} errors={errors.description} />
            <TextField label="Address" value={form.address} maxLength={500} onChange={(e) => setForm({ ...form, address: e.target.value })} errors={errors.address} />
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField label="City" value={form.cityCode} onChange={(e) => setForm({ ...form, cityCode: e.target.value })} errors={errors.cityCode} hint={city ? `Country: ${city.country}` : undefined}>
                {cities.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}, {c.country}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Star class" value={form.starClass} onChange={(e) => setForm({ ...form, starClass: e.target.value })}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {"★".repeat(n)} {n} star{n === 1 ? "" : "s"}
                  </option>
                ))}
              </SelectField>
            </div>
            <ChipInput label="Amenities" values={form.amenities} onChange={(amenities) => setForm((f) => ({ ...f, amenities }))} suggestions={AMENITIES} max={30} />
          </div>
        </Card>
        <div className="space-y-6">
          <Card title="Photos" description="Up to five. The first is the cover in search results.">
            <ImagePicker id="hotel-photos" label="Hotel photos" images={form.imageUrls} onChange={(imageUrls) => setForm((f) => ({ ...f, imageUrls }))} onUploadingChange={setUploading} columns="grid-cols-3" />
          </Card>
          <Card title="Check-in and check-out" description="Shown on the hotel page and the booking summary.">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Check-in from" type="time" value={form.checkInTime} onChange={(e) => setForm({ ...form, checkInTime: e.target.value })} errors={errors.checkInTime} />
              <TextField label="Check-out by" type="time" value={form.checkOutTime} onChange={(e) => setForm({ ...form, checkOutTime: e.target.value })} errors={errors.checkOutTime} />
            </div>
          </Card>
        </div>
      </div>
      <Card title="Cancellation policy" description="The refund uses the tier with the highest number of days that is not more than the days left before check-in. If no tier applies, there is no refund.">
        <TiersEditor rows={tiers} onChange={setTiers} noun="check-in" errors={errors.tiers} />
      </Card>
      <div className="flex justify-end">
        <Button type="submit" loading={saving} disabled={uploading}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
