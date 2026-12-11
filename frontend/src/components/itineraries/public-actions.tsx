"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { ReportButton } from "@/components/content/report-button";
import { ErrorList } from "@/components/ui/alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { loginUrl } from "@/lib/navigation";

/**
 * ITN-21 actions on a public itinerary. This page is cached (ISR), so who is looking is
 * decided here in the browser: the owner gets Edit, a traveller can clone or report, and a
 * guest is asked to sign in first and returns here.
 */
export function PublicActions({ itineraryId, authorId }: { itineraryId: string; authorId: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [cloning, setCloning] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  if (user === undefined) return <span className="block h-11 w-48 animate-pulse rounded-full bg-white/10" aria-hidden />;
  if (user?.id === authorId) {
    return (
      <ButtonLink href={`/itineraries/${itineraryId}`} className="bg-hero-accent text-hero hover:bg-hero-accent/90">
        Edit your itinerary
      </ButtonLink>
    );
  }

  async function clone() {
    setCloning(true);
    setErrors([]);
    try {
      const copy = await api<{ _id: string }>(`/itineraries/${itineraryId}/clone`, { method: "POST" });
      router.push(`/itineraries/${copy._id}`);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.messages : ["Could not clone the itinerary. Please try again."]);
      setCloning(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        {!user ? (
          <Link href={loginUrl(`/explore/${itineraryId}`)} className="inline-flex items-center rounded-full bg-hero-accent px-5 py-2.5 text-sm font-medium text-hero transition-colors hover:bg-hero-accent/90">
            Sign in to clone
          </Link>
        ) : user.role === "user" ? (
          <Button onClick={() => void clone()} loading={cloning} className="bg-hero-accent text-hero hover:bg-hero-accent/90">
            Clone to my itineraries
          </Button>
        ) : null}
        <a href={`/api/itineraries/public/${itineraryId}/pdf`} download className="inline-flex items-center gap-1.5 text-sm text-white/80 underline-offset-2 hover:text-white hover:underline">
          <span aria-hidden>↓</span> Download PDF
        </a>
        <ReportButton targetType="itinerary" targetId={itineraryId} className="text-sm text-white/70 underline-offset-2 hover:text-white hover:underline" />
      </div>
      {user?.role === "user" && <p className="text-xs text-white/60">Your copy is private, credits the author and can be changed freely.</p>}
      <ErrorList messages={errors} />
    </div>
  );
}
