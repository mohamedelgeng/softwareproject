import type { Role, User } from "./types";

/** The page each role lands on after login (ACC-04). */
export function homeFor(role: Role): string {
  if (role === "admin") return "/admin";
  if (role === "moderator") return "/moderator";
  return "/";
}

/**
 * The page to return to after login (ACC-10). Only same-site paths are accepted,
 * so a crafted link such as ?next=https://evil.example cannot redirect elsewhere.
 */
export function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

/** Areas only one role may open; they match the `roles` checks of those pages. */
const ROLE_AREAS: Array<[prefix: string, role: Role]> = [
  ["/admin", "admin"],
  ["/moderator", "moderator"],
  ["/bookings", "user"],
  ["/itineraries", "user"],
  ["/blog/mine", "user"],
  ["/blog/new", "user"],
  ["/favourites", "user"],
];

/** False when the path belongs to another role's area (it would only show "No access"). */
export function canOpen(role: Role, path: string): boolean {
  const pathname = path.split(/[?#]/)[0];
  const area = ROLE_AREAS.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return !area || area[1] === role;
}

/**
 * Where to send a user right after they sign in. The page they came from is kept only if
 * their role can open it, so signing in as an admin from a moderator page lands on /admin.
 */
export function afterLogin(user: User, next: string | null): string {
  const target = next && canOpen(user.role, next) ? next : null;
  if (user.mustChangePassword) {
    return target ? `/account/password?next=${encodeURIComponent(target)}` : "/account/password";
  }
  return target ?? homeFor(user.role);
}

export function loginUrl(next?: string | null): string {
  return next ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
