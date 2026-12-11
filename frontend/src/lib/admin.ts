import type { BookingStatus } from "./moderator";
import type { Role } from "./types";

/** Types and helpers for the admin dashboard (ACC-13 to ACC-17, GEN-07, GEN-10) and notifications (GEN-01). */

export type AccountStatus = "active" | "suspended" | "deactivated";
export type ProviderType = "hotel" | "airline";
export type ProviderRef = { type: ProviderType; id: string; name: string; status: string };

/** GET /admin/accounts */
export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  registeredAt: string;
  provider: ProviderRef | null;
};

/** GET /admin/providers */
export type AdminProvider = {
  id: string;
  type: ProviderType;
  name: string;
  status: "active" | "deactivated";
  createdAt: string;
  code?: string;
  logoUrl?: string | null;
  cityCode?: string;
  countryCode?: string;
  starClass?: number;
  imageUrl?: string | null;
  averageRating?: number;
  reviewCount?: number;
  moderator: { id: string; name: string; email: string; status: AccountStatus } | null;
};
export type ProvidersPage = { items: AdminProvider[]; page: number; totalPages: number; totalItems: number; statusCounts: { active: number; deactivated: number } };

/** GET /bookings/admin/all */
export type AdminBooking = {
  id: string;
  reference: string | null;
  type: "flight" | "hotel";
  status: BookingStatus;
  user: { _id: string; name: string; email: string } | null;
  provider: { _id: string; name: string } | null;
  travelDate: string | null;
  checkIn: string | null;
  checkOut: string | null;
  flights: { id: string; flightNumber: string; from: string; to: string; departureAt: string }[];
  amount: number;
  currency: string;
  refundAmount: number | null;
  refundStatus: string | null;
  createdAt: string;
};

/** GET /admin/audit-logs */
export type AuditEvent = {
  id: string;
  action: AuditAction;
  createdAt: string;
  actor: { id: string; name: string; email: string } | null;
  targetType: string;
  targetId: string | null;
  targetUser: { id: string; name: string; email: string; role: Role; status: AccountStatus } | null;
  targetLabel: string | null;
};
export type AuditAction =
  | "user_suspended"
  | "user_reactivated"
  | "moderator_suspended"
  | "moderator_reactivated"
  | "provider_deactivated"
  | "provider_reactivated"
  | "content_hidden"
  | "content_deleted"
  | "report_resolved";
export const AUDIT_LABEL: Record<AuditAction, string> = {
  user_suspended: "Suspended user",
  user_reactivated: "Reactivated user",
  moderator_suspended: "Suspended moderator",
  moderator_reactivated: "Reactivated moderator",
  provider_deactivated: "Deactivated provider",
  provider_reactivated: "Reactivated provider",
  content_hidden: "Hid content",
  content_deleted: "Deleted content",
  report_resolved: "Resolved report",
};

export type ContentType = "post" | "comment" | "review" | "itinerary";
/** GET /admin/reports: the report and what it points at (null once the content is gone). */
export type OpenReport = {
  _id: string;
  targetType: ContentType;
  targetId: string;
  reason: string;
  createdAt: string;
  reporter: { name: string; email?: string } | null;
  target:
    | ({ _id: string; hidden?: boolean; createdAt?: string } & {
        title?: string;
        body?: string;
        text?: string;
        rating?: number;
        status?: string;
        visibility?: string;
        postId?: string;
        hotelId?: string;
        /** The author (post, comment), reviewer or itinerary owner; "Deleted user" for closed accounts. */
        author?: { name: string } | null;
      })
    | null;
};

/** GET /notifications */
export type AppNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
};

/** Where a notification leads, for the signed-in role. */
export function notificationHref(n: AppNotification, role: Role | undefined): string | null {
  if (n.entityType === "booking" && n.entityId) return role === "user" ? `/bookings/${n.entityId}` : null;
  if (n.type === "review_reply" && n.entityId) return `/hotels/${n.entityId}#reviews`;
  if (n.type.startsWith("provider_")) return "/moderator";
  if (n.type.startsWith("account_")) return "/account";
  return null;
}

/** "3 min ago", "yesterday", "4 Dec". */
export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** "4 Dec 2026, 14:05" in the viewer's time zone. */
export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** A short random temporary password that meets the rules (8+ characters, a letter and a number). */
export function temporaryPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const pick = (set: string, n: number) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (v) => set[v % set.length]).join("");
  return `${pick(letters, 4)}-${pick(digits, 2)}${pick(letters, 2)}-${pick(digits, 3)}`;
}

/** Query string from defined values only. */
export function qs(params: Record<string, string | number | undefined | null | false>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== false && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}
