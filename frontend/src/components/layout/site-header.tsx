"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { buttonClass } from "@/components/ui/button";
import { NotificationBell, useUnreadCount } from "./notification-bell";
import { homeFor, loginUrl } from "@/lib/navigation";

/** Main navigation (GEN-14). Links are added here as each area of the app is built. */
const PUBLIC_LINKS: { href: string; label: string }[] = [
  { href: "/flights", label: "Flights" },
  { href: "/hotels", label: "Stays" },
  { href: "/explore", label: "Explore" },
  { href: "/blog", label: "Stories" },
];

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-xl font-semibold tracking-tight ${className}`}>
      Trip<span className="text-accent">·</span>Planner
    </span>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

export function SiteHeader() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { count: unread } = useUnreadCount(Boolean(user) && menuOpen);

  const roleLinks =
    user?.role === "admin"
      ? [{ href: "/admin", label: "Admin" }]
      : user?.role === "moderator"
        ? [{ href: "/moderator", label: "Dashboard" }]
        : user?.role === "user"
          ? [
              { href: "/itineraries", label: "My plans" },
              { href: "/bookings", label: "My trips" },
              { href: "/favourites", label: "Saved" },
            ]
          : [];
  const links = [...PUBLIC_LINKS, ...roleLinks];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  // Keep the current page so signing in returns here (ACC-10); never loop back to the auth pages.
  const next = pathname === "/login" || pathname === "/register" ? null : pathname;

  const signOut = () => {
    setSigningOut(true);
    void logout().finally(() => setSigningOut(false));
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-page/80 backdrop-blur-xl supports-[backdrop-filter]:bg-page/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={user ? homeFor(user.role) : "/"} className="text-ink" aria-label="TripPlanner home">
          <Wordmark />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={`relative rounded-full px-4 py-2 text-sm transition-colors ${
                isActive(link.href) ? "font-medium text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {link.label}
              {isActive(link.href) && <span className="absolute inset-x-4 -bottom-[13px] h-px bg-accent" aria-hidden />}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user === undefined ? (
            <span className="h-9 w-40 animate-pulse rounded-full bg-surface-2" aria-hidden />
          ) : user ? (
            <>
              <NotificationBell />
              <Link href="/account" className="group flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 hover:bg-surface-2" title="Your account">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-semibold text-on-brand">{initials(user.name)}</span>
                <span className="text-sm text-ink">{user.name.split(" ")[0]}</span>
              </Link>
              <button type="button" className={buttonClass("secondary", "px-4 py-2")} disabled={signingOut} onClick={signOut}>
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </>
          ) : (
            <>
              <Link href={loginUrl(next)} className="rounded-full px-4 py-2 text-sm text-ink hover:bg-surface-2">
                Sign in
              </Link>
              <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className={buttonClass("primary", "px-4 py-2")}>
                Join
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          {user && <NotificationBell />}
          <button
            type="button"
            className="rounded-full border border-line px-4 py-2 text-sm"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-line bg-surface px-4 py-3 md:hidden">
          <nav aria-label="Main" className="flex flex-col gap-1">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={`rounded-xl px-3 py-2.5 text-sm ${isActive(link.href) ? "bg-surface-2 font-medium" : "hover:bg-surface-2"}`}
              >
                {link.label}
              </Link>
            ))}
            <div className="my-2 h-px bg-line" />
            {user ? (
              <>
                <Link href="/notifications" onClick={() => setMenuOpen(false)} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2">
                  Notifications
                  {unread > 0 && <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-on-danger">{unread}</span>}
                </Link>
                <Link href="/account" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2">
                  Account · {user.name}
                </Link>
                <button type="button" onClick={signOut} className="rounded-xl px-3 py-2.5 text-left text-sm hover:bg-surface-2">
                  Sign out
                </button>
              </>
            ) : user === null ? (
              <>
                <Link href={loginUrl(next)} onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2">
                  Sign in
                </Link>
                <Link href="/register" onClick={() => setMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2">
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
