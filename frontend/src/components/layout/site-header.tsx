"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { buttonClass } from "@/components/ui/button";
import { homeFor, loginUrl } from "@/lib/navigation";

/** Main navigation (GEN-14). Links are added here as each area of the app is built. */
const PUBLIC_LINKS: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/flights", label: "Flights" },
];

export function SiteHeader() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const roleLink =
    user?.role === "admin"
      ? { href: "/admin", label: "Admin" }
      : user?.role === "moderator"
        ? { href: "/moderator", label: "Dashboard" }
        : user?.role === "user"
          ? { href: "/bookings", label: "My bookings" }
          : null;
  const links = [...PUBLIC_LINKS, ...(roleLink ? [roleLink] : [])];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // Keep the current page so signing in returns here (ACC-10); never loop back to the auth pages.
  const next = pathname === "/login" || pathname === "/register" ? null : pathname;

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href={user ? homeFor(user.role) : "/"} className="text-lg font-semibold tracking-tight text-brand">
          TripPlanner
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm ${isActive(link.href) ? "bg-brand-soft font-medium text-brand-strong" : "text-muted hover:text-ink"}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {user === undefined ? (
            <span className="h-9 w-40 animate-pulse rounded-lg bg-page" aria-hidden />
          ) : user ? (
            <>
              <Link href="/account" className="rounded-lg px-3 py-2 text-sm text-muted hover:text-ink">
                {user.name}
              </Link>
              <button
                type="button"
                className={buttonClass("secondary")}
                disabled={signingOut}
                onClick={() => {
                  setSigningOut(true);
                  void logout().finally(() => setSigningOut(false));
                }}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </>
          ) : (
            <>
              <Link href={loginUrl(next)} className={buttonClass("ghost")}>
                Sign in
              </Link>
              <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className={buttonClass("primary")}>
                Create account
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-lg border border-line px-3 py-2 text-sm md:hidden"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          Menu
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line px-4 py-3 md:hidden">
          <nav aria-label="Main" className="flex flex-col gap-1">
            {links.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-page">
                {link.label}
              </Link>
            ))}
            {user ? (
              <>
                <Link href="/account" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-page">
                  Account ({user.name})
                </Link>
                <button type="button" onClick={() => void logout()} className="rounded-lg px-3 py-2 text-left text-sm hover:bg-page">
                  Sign out
                </button>
              </>
            ) : user === null ? (
              <>
                <Link href={loginUrl(next)} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-page">
                  Sign in
                </Link>
                <Link href="/register" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-page">
                  Create account
                </Link>
              </>
            ) : null}
          </nav>
        </div>
      )}
    </header>
  );
}
