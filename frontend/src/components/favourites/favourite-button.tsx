"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { api, ApiError } from "@/lib/api";

type Props = { targetType: "hotel" | "itinerary"; targetId: string; ownerId?: string; tone?: "hero" | "default" };

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.6 0 5.8 3.6 4.5 7.1-1.8 4.8-9.3 9.4-9.3 9.4z" strokeLinejoin="round" />
    </svg>
  );
}

/** BON-02: save a hotel or a public itinerary to the traveller's favourites. */
export function FavouriteButton({ targetType, targetId, ownerId, tone = "default" }: Props) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const eligible = user?.role === "user" && user.id !== ownerId;

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    api<{ saved: boolean }>(`/favourites/${targetType}/${targetId}`).then(
      (r) => active && setSaved(r.saved),
      () => active && setSaved(false),
    );
    return () => {
      active = false;
    };
  }, [eligible, targetType, targetId]);

  const cls =
    tone === "hero"
      ? "inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm text-white backdrop-blur-md transition hover:border-hero-accent hover:text-hero-accent"
      : "inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm text-ink transition hover:border-accent hover:text-accent-ink";

  if (user === null)
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} className={cls}>
        <Heart filled={false} /> Save
      </Link>
    );
  if (!eligible) return null;

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      const r = saved
        ? await api<{ saved: boolean }>(`/favourites/${targetType}/${targetId}`, { method: "DELETE" })
        : await api<{ saved: boolean }>("/favourites", { method: "POST", body: { targetType, targetId } });
      setSaved(r.saved);
    } catch (e) {
      setError(e instanceof ApiError ? e.messages[0] : "Could not update your favourites.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={toggle} disabled={busy || saved === null} aria-pressed={Boolean(saved)} className={`${cls} disabled:opacity-60 ${saved ? (tone === "hero" ? "text-hero-accent" : "text-accent-ink") : ""}`}>
        <Heart filled={Boolean(saved)} />
        {saved ? "Saved" : "Save"}
      </button>
      {error && <span className={`text-xs ${tone === "hero" ? "text-white/80" : "text-danger"}`}>{error}</span>}
    </span>
  );
}
