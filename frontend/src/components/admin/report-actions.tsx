"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ContentType } from "@/lib/admin";
import { api, ApiError } from "@/lib/api";
import { refreshContent } from "./refresh-content";

type Resolution = "dismissed" | "hidden" | "deleted";

/** GEN-10: dismiss a report, or hide or delete the reported content (other open reports on it close too). */
export function ReportActions({ reportId, targetType, targetId, postId, contentExists }: { reportId: string; targetType: ContentType; targetId: string; postId?: string | null; contentExists: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<Resolution | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function resolve(resolution: Resolution) {
    setBusy(true);
    setErrors([]);
    try {
      await api(`/admin/reports/${reportId}`, { method: "PATCH", body: { resolution } });
      if (resolution !== "dismissed") await refreshContent(targetType, targetId, postId);
      setPending(null);
      router.refresh();
    } catch (error) {
      setPending(null);
      setErrors(error instanceof ApiError ? error.messages : ["Could not resolve the report."]);
    } finally {
      setBusy(false);
    }
  }

  const copy: Record<Resolution, { title: string; label: string; body: string }> = {
    dismissed: { title: "Dismiss this report?", label: "Dismiss report", body: `The ${targetType} stays as it is and the report is closed.` },
    hidden: { title: `Hide this ${targetType}?`, label: `Hide ${targetType}`, body: `Only its author and admins will see it. Every open report on it is closed.` },
    deleted: { title: `Delete this ${targetType}?`, label: `Delete ${targetType}`, body: `It is removed for good${targetType === "post" ? ", with its comments" : ""}. Every open report on it is closed. This cannot be undone.` },
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" className="px-4 py-2 text-xs" onClick={() => setPending("dismissed")}>
          {contentExists ? "Dismiss" : "Close report"}
        </Button>
        {contentExists && (
          <>
            <Button variant="secondary" className="px-4 py-2 text-xs" onClick={() => setPending("hidden")}>
              Hide {targetType}
            </Button>
            <Button variant="danger" className="px-4 py-2 text-xs" onClick={() => setPending("deleted")}>
              Delete {targetType}
            </Button>
          </>
        )}
      </div>
      <ErrorList messages={errors} />
      {pending && (
        <ConfirmDialog open title={copy[pending].title} confirmLabel={copy[pending].label} tone={pending === "deleted" ? "danger" : "primary"} loading={busy} onConfirm={() => void resolve(pending)} onCancel={() => setPending(null)}>
          <p>{copy[pending].body}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
