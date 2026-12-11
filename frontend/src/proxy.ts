import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

/** Pages that require a signed-in account. Pages also verify the session on the server. */
const PROTECTED = ["/account", "/admin", "/moderator", "/notifications", "/bookings", "/flights/book", "/itineraries", "/blog/mine", "/blog/new", "/favourites"];

const isProtected = (pathname: string) =>
  PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) || /^\/hotels\/[^/]+\/book(\/|$)/.test(pathname);

/**
 * Runs before every page request:
 * 1. If the short-lived access token has expired but the refresh token is still present,
 *    renews the session with the backend so the page renders signed in (ACC-06).
 * 2. Sends signed-out visitors on protected pages to /login?next=..., so they return to
 *    the page they wanted after signing in (ACC-10).
 * This is an optimistic check on cookie presence; pages and the backend verify the session.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname + search);
  const setCookies: string[] = [];
  let signedIn = request.cookies.has("access_token");

  if (!signedIn && request.cookies.has("refresh_token")) {
    try {
      const refreshed = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { cookie: `refresh_token=${request.cookies.get("refresh_token")!.value}` },
        cache: "no-store",
      });
      if (refreshed.ok) {
        setCookies.push(...refreshed.headers.getSetCookie());
        // Let this request's Server Components see the renewed cookies straight away.
        const renewed = new Map(request.cookies.getAll().map((c) => [c.name, c.value]));
        for (const header of setCookies) {
          const [pair] = header.split(";");
          const i = pair.indexOf("=");
          renewed.set(pair.slice(0, i), pair.slice(i + 1));
        }
        requestHeaders.set("cookie", [...renewed].map(([k, v]) => `${k}=${v}`).join("; "));
        signedIn = true;
      } else {
        // The session was revoked or expired: drop the stale cookie so we stop retrying.
        setCookies.push("refresh_token=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
      }
    } catch {
      // Backend unreachable: render as signed out; the page will show an error if it needs data.
    }
  }

  const response =
    !signedIn && isProtected(pathname)
      ? NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname + search)}`, request.url))
      : NextResponse.next({ request: { headers: requestHeaders } });
  for (const cookie of setCookies) response.headers.append("set-cookie", cookie);
  return response;
}

export const config = {
  // Pages only: skip the API proxy, uploads, Next.js internals and static files.
  matcher: ["/((?!api|uploads|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
