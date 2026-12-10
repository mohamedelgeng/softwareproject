"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ContentType } from "@/lib/admin";
import { api, ApiError } from "@/lib/api";
import { refreshContent } from "./refresh-content";

/**
 * GEN-10: an admin hides or deletes a post, comment, review or itinerary directly where it is
 * shown. Open reports on it are closed and the action is recorded in the audit log.
 */
export function ModerateContent({ targetType, targetId, className }: { targetType: ContentType; targetId: string; className: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, setPending] = useState<"hidden" | "deleted" | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function moderate(resolution: "hidden" | "deleted") {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/admin/content/${targetType}/${targetId}`, { method: "PATCH", body: { resolution } });
      await refreshContent(targetType, targetId, pathname.match(/^\/blog\/([a-f0-9]{24})/i)?.[1]);
      setPending(null);
      // The post or itinerary page itself is gone for the public; leave it. Comments and reviews reload in place.
      if (targetType === "post") router.push("/blog");
      else if (targetType === "itinerary") router.push("/explore");
      else window.location.reload();
    } catch (error) {
      setPending(null);
      setErrors(error instanceof ApiError ? error.messages : [`Could not change the ${targetType}.`]);
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex gap-3">
        <button type="button" className={className} onClick={() => setPending("hidden")}>
          Hide
        </button>
        <button type="button" className={className} onClick={() => setPending("deleted")}>
          Delete
        </button>
      </span>
      <ErrorList messages={errors} />
      {pending && (
        <ConfirmDialog
          open
          title={`${pending === "hidden" ? "Hide" : "Delete"} this ${targetType}?`}
          confirmLabel={pending === "hidden" ? `Hide ${targetType}` : `Delete ${targetType}`}
          tone={pending === "deleted" ? "danger" : "primary"}
          loading={busy}
          onConfirm={() => void moderate(pending)}
          onCancel={() => setPending(null)}
        >
          <p>
            {pending === "hidden"
              ? `Only its author and admins will see it.`
              : `It is removed for good${targetType === "post" ? ", with its comments" : ""}. This cannot be undone.`}{" "}
            Any open reports on it are closed and the action is recorded in the audit log.
          </p>
        </ConfirmDialog>
      )}
    </span>
  );
}
