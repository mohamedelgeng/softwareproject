"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextField } from "@/components/ui/field";
import { ImagePicker } from "@/components/ui/image-picker";
import { api, ApiError } from "@/lib/api";
import type { Airline } from "@/lib/moderator";
import { fromRows, tierProblems, TiersEditor, toRows, type TierRow } from "./policy-inputs";

type Errors = { name?: string[]; extraBagPrice?: string[]; maxExtraBags?: string[]; tiers?: string[]; general: string[] };

/**
 * FLT-01: the airline moderator edits the airline's name and logo (the code is set by an
 * admin). FLT-08: price per extra bag and the most extra bags per passenger. FLT-09:
 * cancellation tiers.
 */
export function AirlineForm({ airline }: { airline: Airline }) {
  const router = useRouter();
  const [name, setName] = useState(airline.name);
  const [logo, setLogo] = useState<string[]>(airline.logoUrl ? [airline.logoUrl] : []);
  const [price, setPrice] = useState(airline.extraBagPrice > 0 ? String(airline.extraBagPrice) : "");
  const [maxBags, setMaxBags] = useState(String(airline.maxExtraBags));
  const [tiers, setTiers] = useState<TierRow[]>(toRows(airline.cancellationTiers.map((t) => ({ days: t.daysBeforeDeparture, refundPercentage: t.refundPercentage }))));
  const [errors, setErrors] = useState<Errors>({ general: [] });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaved(false);
    const found: Errors = { general: [] };
    if (!name.trim()) found.name = ["Enter the airline name."];
    else if (name.trim().length > 120) found.name = ["Use at most 120 characters."];
    const bags = Number(maxBags);
    if (!/^\d{1,2}$/.test(maxBags.trim()) || bags > 10) found.maxExtraBags = ["Enter a whole number from 0 to 10."];
    const priceValue = price.trim() ? Number(price) : null;
    if (price.trim() && (!/^\d+(\.\d{1,2})?$/.test(price.trim()) || !(Number(price) > 0))) found.extraBagPrice = ["Enter a price greater than 0, e.g. 25 or 19.99."];
    else if (bags > 0 && priceValue === null) found.extraBagPrice = ["Set a price to offer extra bags."];
    const tp = tierProblems(tiers);
    if (tp.length) found.tiers = tp;
    setErrors(found);
    if (found.name || found.maxExtraBags || found.extraBagPrice || found.tiers) return;

    setSaving(true);
    try {
      await api("/airlines/me", {
        method: "PATCH",
        body: {
          name: name.trim(),
          logoUrl: logo[0] ?? null,
          maxExtraBags: bags,
          ...(priceValue !== null ? { extraBagPrice: priceValue } : {}),
          cancellationTiers: fromRows(tiers).map((t) => ({ daysBeforeDeparture: t.days, refundPercentage: t.refundPercentage })),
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
      {saved && <Alert tone="success">Saved. New bookings use these policies; existing bookings keep the ones they were made under.</Alert>}
      <ErrorList messages={errors.general} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Card title="Profile" description="How travellers see your airline in search results and on tickets.">
          <div className="space-y-5">
            <TextField label="Airline name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} errors={errors.name} />
            <TextField label="Airline code" value={airline.code} disabled hint="Set by an administrator; used in flight numbers." />
            <ImagePicker id="airline-logo" label="Logo" images={logo} onChange={setLogo} onUploadingChange={setUploading} max={1} columns="grid-cols-3" />
          </div>
        </Card>
        <Card title="Extra baggage" description="Each extra bag has the same weight limit as the cabin's free allowance.">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Price per extra bag (EGP)" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} errors={errors.extraBagPrice} placeholder="e.g. 200" />
            <TextField label="Most extra bags per passenger" inputMode="numeric" value={maxBags} onChange={(e) => setMaxBags(e.target.value)} errors={errors.maxExtraBags} hint="0 means extra bags are not offered." />
          </div>
        </Card>
      </div>
      <Card title="Cancellation policy" description="The refund uses the tier with the highest number of days that is not more than the days left before departure. If no tier applies, there is no refund. A flight you cancel is always refunded in full.">
        <TiersEditor rows={tiers} onChange={setTiers} noun="departure" errors={errors.tiers} />
      </Card>
      <div className="flex justify-end">
        <Button type="submit" loading={saving} disabled={uploading}>
          Save changes
        </Button>
      </div>
    </form>
  );
}
