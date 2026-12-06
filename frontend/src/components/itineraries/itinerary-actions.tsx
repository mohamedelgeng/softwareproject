"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { refreshPublicItinerary } from "@/app/explore/actions";
import { ErrorList } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { api, ApiError } from "@/lib/api";
import type { Itinerary } from "@/lib/itineraries";
import { DetailsForm, type CountryOption } from "./details-form";

const heroButton = "inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm text-white transition-colors hover:border-hero-accent hover:text-hero-accent disabled:opacity-50";

/**
 * Hero actions for the owner: Public/Private switch (ITN-20), share link, edit details and
 * delete after confirmation (ITN-01).
 */
export function ItineraryActions({ itinerary, countries }: { itinerary: Pick<Itinerary, "_id" | "title" | "countryCodes" | "startDate" | "visibility" | "hidden">; countries: CountryOption[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const isPublic = itinerary.visibility === "public";

  async function toggleVisibility() {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/itineraries/${itinerary._id}`, { method: "PATCH", body: { visibility: isPublic ? "private" : "public" } });
      // Drop the cached public page so going Private takes effect immediately (ITN-20).
      await refreshPublicItinerary(itinerary._id);
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not change the visibility. Please try again."]);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/itineraries/${itinerary._id}`, { method: "DELETE" });
      await refreshPublicItinerary(itinerary._id);
      router.push("/itineraries");
      router.refresh();
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not delete the itinerary. Please try again."]);
      setConfirmDelete(false);
      setBusy(false);
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/explore/${itinerary._id}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" role="switch" aria-checked={isPublic} onClick={() => void toggleVisibility()} disabled={busy} className={heroButton}>
          <span className={`relative h-5 w-9 rounded-full transition-colors ${isPublic ? "bg-hero-accent" : "bg-white/25"}`} aria-hidden>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${isPublic ? "left-[1.125rem]" : "left-0.5"}`} />
          </span>
          {isPublic ? "Public" : "Private"}
        </button>
        {isPublic && !itinerary.hidden && (
          <>
            <Link href={`/explore/${itinerary._id}`} className={heroButton}>
              View public page
            </Link>
            <button type="button" onClick={() => void copyLink()} className={heroButton}>
              {copied ? "Link copied" : "Copy link"}
            </button>
          </>
        )}
        <button type="button" onClick={() => setEditing(true)} className={heroButton}>
          Edit details
        </button>
        <button type="button" onClick={() => setConfirmDelete(true)} className={heroButton}>
          Delete
        </button>
      </div>
      <p className="text-xs text-white/60">{isPublic ? "Anyone can find and view this itinerary; only you can change it." : "Only you can see this itinerary."}</p>
      <ErrorList messages={errors} />

      <Modal open={editing} title="Itinerary details" onClose={() => setEditing(false)}>
        <DetailsForm countries={countries} itinerary={itinerary} onDone={() => setEditing(false)} />
      </Modal>
      <ConfirmDialog open={confirmDelete} title={`Delete “${itinerary.title}”?`} confirmLabel="Delete itinerary" loading={busy} onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove()}>
        All its days, activities and budgets are deleted and it disappears from public search. Copies other travellers have already cloned are not affected.
      </ConfirmDialog>
    </div>
  );
}
