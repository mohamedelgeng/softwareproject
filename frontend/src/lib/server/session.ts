import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ApiErrorBody, Role, User } from "../types";
import { loginUrl } from "../navigation";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

export type BackendResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; messages: string[] };

/**
 * Calls the backend from a Server Component, forwarding the visitor's session cookies.
 * Reading cookies makes the page dynamic (rendered per request), which is what
 * authenticated pages need (project description §9).
 */
export async function backendFetch<T>(path: string, init: RequestInit = {}): Promise<BackendResult<T>> {
  const cookieHeader = (await cookies()).toString();
  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}/api${path}`, {
      ...init,
      cache: "no-store",
      headers: { ...(cookieHeader ? { cookie: cookieHeader } : {}), ...init.headers },
    });
  } catch {
    return { ok: false, status: 0, messages: ["The server could not be reached."] };
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as ApiErrorBody | null)?.message;
    return { ok: false, status: response.status, messages: Array.isArray(message) ? message : message ? [message] : [] };
  }
  return { ok: true, status: response.status, data: data as T };
}

/** The signed-in account, or null. Cached for the duration of one request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const result = await backendFetch<User>("/auth/me");
  return result.ok ? result.data : null;
});

/**
 * Server-side route protection for a page. The backend still authorizes every API call;
 * this only decides what to render (GEN-13).
 */
export async function requireUser(options: { roles?: Role[]; allowPasswordChange?: boolean } = {}): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    // proxy.ts records the requested path so the visitor can come back after login (ACC-10).
    redirect(loginUrl((await headers()).get("x-pathname")));
  }
  if (user.mustChangePassword && !options.allowPasswordChange) redirect("/account/password");
  if (options.roles && !options.roles.includes(user.role)) redirect("/forbidden");
  return user;
}
