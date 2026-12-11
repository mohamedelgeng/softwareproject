"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

/** BON-02: remove one saved item from the Saved page. */
export function RemoveFavourite({ targetType, targetId }: { targetType: "hotel" | "itinerary"; targetId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api(`/favourites/${targetType}/${targetId}`, { method: "DELETE" });
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
      className="font-medium text-muted underline-offset-2 hover:text-danger hover:underline disabled:opacity-50"
    >
      {busy ? "Removing…" : "Remove"}
    </button>
  );
}
