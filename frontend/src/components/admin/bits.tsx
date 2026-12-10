import Link from "next/link";
import { AUDIT_LABEL, dateTime, type AuditEvent } from "@/lib/admin";
import { STATUS_TONE } from "@/lib/moderator";

/** What an audit event was about, in words. */
export function auditTarget(e: AuditEvent): string {
  if (e.targetUser) return `${e.targetUser.name} (${e.targetUser.email})`;
  if (e.targetLabel) return `${e.targetType === "airline" ? "Airline" : "Hotel"} ${e.targetLabel}`;
  if (e.targetType.startsWith("report:")) return `Report on a ${e.targetType.slice(7)}`;
  if (["post", "comment", "review", "itinerary"].includes(e.targetType)) return `A ${e.targetType}${e.targetId ? ` (…${e.targetId.slice(-6)})` : ""}`;
  return e.targetId ? `${e.targetType} …${e.targetId.slice(-6)}` : e.targetType;
}

const TONE: Record<string, string> = { suspended: "suspended", deactivated: "deactivated", hidden: "hidden", deleted: "Cancelled", reactivated: "active", resolved: "Completed" };

/** One line of the audit log. */
export function AuditLine({ e }: { e: AuditEvent }) {
  const verb = e.action.split("_").pop() ?? "";
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3.5">
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[TONE[verb] ?? "Completed"]}`}>{AUDIT_LABEL[e.action] ?? e.action}</span>
          <span className="text-sm text-ink">{auditTarget(e)}</span>
        </span>
        <span className="mt-1 block text-xs text-muted">by {e.actor?.name ?? "an admin"}</span>
      </span>
      <time className="text-xs tabular-nums text-muted" dateTime={e.createdAt}>
        {dateTime(e.createdAt)}
      </time>
    </li>
  );
}

/** "See all" link in a card header. */
export function SeeAll({ href, children = "See all" }: { href: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="text-sm text-accent-ink hover:underline">
      {children} →
    </Link>
  );
}
