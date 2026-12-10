"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Spinner } from "@/components/ui/spinner";
import { notificationHref, timeAgo, type AppNotification } from "@/lib/admin";
import { api } from "@/lib/api";

const POLL_MS = 60_000;

/** Unread count, checked on navigation, every minute while the tab is visible, and on demand. */
export function useUnreadCount(enabled: boolean) {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      setCount((await api<{ count: number }>("/notifications/unread-count")).count);
    } catch {
      /* signed out or offline: keep the last value */
    }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    api<{ count: number }>("/notifications/unread-count").then(
      (r) => active && setCount(r.count),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [enabled, pathname]);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => document.visibilityState === "visible" && void refresh(), POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("notifications:changed", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("notifications:changed", onFocus);
    };
  }, [enabled, refresh]);
  return { count, setCount, refresh };
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

/**
 * GEN-01: the notification bell in the header, for every signed-in role. Shows the unread count;
 * opening it lists the latest notifications, marks one read when opened, or all at once.
 */
export function NotificationBell() {
  const { user } = useAuth();
  const router = useRouter();
  const { count, setCount, refresh } = useUnreadCount(Boolean(user));
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setFailed(false);
    try {
      const page = await api<{ items: AppNotification[]; unreadCount: number }>("/notifications?limit=6");
      setItems(page.items);
      setCount(page.unreadCount);
    } catch {
      setFailed(true);
    }
  }

  async function openItem(n: AppNotification) {
    const href = notificationHref(n, user?.role);
    if (!n.readAt) {
      setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)) ?? null);
      setCount((c) => Math.max(0, c - 1));
      await api(`/notifications/${n.id}/read`, { method: "PATCH" }).catch(() => refresh());
      window.dispatchEvent(new Event("notifications:changed"));
    }
    if (href) {
      setOpen(false);
      router.push(href);
    }
  }

  async function readAll() {
    setItems((list) => list?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })) ?? null);
    setCount(0);
    await api("/notifications/read-all", { method: "PATCH" }).catch(() => refresh());
    window.dispatchEvent(new Event("notifications:changed"));
    router.refresh();
  }

  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => void toggle()} aria-label={label} aria-expanded={open} aria-haspopup="dialog" className="relative flex h-10 w-10 items-center justify-center rounded-full text-ink hover:bg-surface-2">
        <BellIcon />
        {count > 0 && (
          <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-on-danger tabular-nums" aria-hidden>
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 top-12 z-50 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-medium">Notifications</p>
            {count > 0 && (
              <button type="button" onClick={() => void readAll()} className="text-xs text-accent-ink hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          {failed ? (
            <p className="px-4 py-6 text-sm text-muted">Notifications could not be loaded.</p>
          ) : items === null ? (
            <p className="flex justify-center px-4 py-6 text-muted">
              <Spinner />
            </p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">You&rsquo;re all caught up. Booking updates, refunds and account notices appear here.</p>
          ) : (
            <ul className="max-h-[26rem] divide-y divide-line overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => void openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2 ${n.readAt ? "" : "bg-accent-soft/30"}`}>
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-accent"}`} aria-hidden />
                    <span className="min-w-0">
                      <span className={`block text-sm ${n.readAt ? "text-ink" : "font-medium text-ink"}`}>
                        {n.title}
                        {!n.readAt && <span className="sr-only"> (unread)</span>}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.message}</span>
                      <span className="mt-1 block text-[11px] text-muted">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm text-accent-ink hover:bg-surface-2">
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
