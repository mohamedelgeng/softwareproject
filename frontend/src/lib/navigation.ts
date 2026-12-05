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

/** Where to send a user right after they sign in. */
export function afterLogin(user: User, next: string | null): string {
  if (user.mustChangePassword) {
    return next ? `/account/password?next=${encodeURIComponent(next)}` : "/account/password";
  }
  return next ?? homeFor(user.role);
}

export function loginUrl(next?: string | null): string {
  return next ? `/login?next=${encodeURIComponent(next)}` : "/login";
}
