"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ModerateContent } from "@/components/admin/moderate-content";
import { useAuth } from "@/components/auth/auth-provider";
import { Alert, ErrorList } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TextAreaField } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { api, ApiError } from "@/lib/api";
import { loginUrl } from "@/lib/navigation";

/**
 * GEN-09: a registered user reports a post, comment, review or itinerary with a reason, at
 * most once per item. Guests are invited to sign in and come back. Admins see Hide and Delete instead.
 */
export function ReportButton({ targetType, targetId, label = "Report", className = "" }: { targetType: "post" | "comment" | "review" | "itinerary"; targetId: string; label?: string; className?: string }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [reasonError, setReasonError] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const style = className || "text-sm text-muted underline-offset-2 hover:text-ink hover:underline";
  // Admins moderate directly instead of reporting (GEN-10).
  if (user?.role === "admin") return <ModerateContent targetType={targetType} targetId={targetId} className={style} />;
  if (user === undefined || (user && user.role !== "user")) return null;
  if (!user) {
    return (
      <Link href={loginUrl(pathname)} className={style}>
        {label}
      </Link>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors([]);
    if (reason.trim().length < 3) return setReasonError(["Tell us briefly what is wrong (at least 3 characters)."]);
    setReasonError([]);
    setSending(true);
    try {
      await api("/reports", { method: "POST", body: { targetType, targetId, reason: reason.trim() } });
      setDone(true);
    } catch (error) {
      // 409: this user already reported the item; the backend message says so.
      setErrors(error instanceof ApiError ? error.messages : ["Could not send the report. Please try again."]);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={style}>
        {done ? "Reported" : label}
      </button>
      <Modal open={open} title={`Report this ${targetType}`} description="An admin reviews every report. You can report each item once." onClose={() => setOpen(false)} busy={sending}>
        {done ? (
          <div className="space-y-4">
            <Alert tone="success">Thank you. Your report has been sent to the admins.</Alert>
            <div className="flex justify-end">
              <Button onClick={() => setOpen(false)}>Close</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            <ErrorList messages={errors} />
            <TextAreaField label="Reason" rows={4} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} errors={reasonError} hint={`${reason.trim().length}/500`} placeholder="e.g. Spam, offensive content or misleading information" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={sending}>
                Cancel
              </Button>
              <Button type="submit" loading={sending}>
                Send report
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
