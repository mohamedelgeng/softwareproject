"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { notificationHref, timeAgo, type AppNotification } from "@/lib/admin";
import { api } from "@/lib/api";
import type { Role } from "@/lib/types";

/** GEN-01: one page of notifications; opening one marks it read, or mark the whole list read. */
export function NotificationList({ items, unread, role }: { items: AppNotification[]; unread: number; role: Role }) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [left, setLeft] = useState(unread);
  const [busy, setBusy] = useState(false);

  async function open(n: AppNotification) {
    if (!n.readAt) {
      setList((l) => l.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      setLeft((c) => Math.max(0, c - 1));
      await api(`/notifications/${n.id}/read`, { method: "PATCH" }).catch(() => undefined);
      window.dispatchEvent(new Event("notifications:changed"));
    }
    const href = notificationHref(n, role);
    if (href) router.push(href);
  }

  async function readAll() {
    setBusy(true);
    await api("/notifications/read-all", { method: "PATCH" }).catch(() => undefined);
    setList((l) => l.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
    setLeft(0);
    setBusy(false);
    window.dispatchEvent(new Event("notifications:changed"));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{left > 0 ? `${left} unread` : "All caught up"}</p>
        {left > 0 && (
          <Button variant="secondary" loading={busy} onClick={() => void readAll()}>
            Mark all as read
          </Button>
        )}
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        {list.map((n) => {
          const href = notificationHref(n, role);
          return (
            <li key={n.id}>
              <button type="button" onClick={() => void open(n)} className={`flex w-full gap-4 px-5 py-4 text-left ${href || !n.readAt ? "hover:bg-surface-2" : "cursor-default"} ${n.readAt ? "" : "bg-accent-soft/30"}`}>
                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-line" : "bg-accent"}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span className={n.readAt ? "text-ink" : "font-medium text-ink"}>
                      {n.title}
                      {!n.readAt && <span className="sr-only"> (unread)</span>}
                    </span>
                    <time className="text-xs text-muted" dateTime={n.createdAt}>
                      {timeAgo(n.createdAt)}
                    </time>
                  </span>
                  <span className="mt-1 block text-sm text-muted">{n.message}</span>
                  {href && <span className="mt-1.5 block text-xs text-accent-ink">Open →</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
