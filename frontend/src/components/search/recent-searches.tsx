"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";

/**
 * Recent searches, remembered in this browser only (localStorage). They hold search criteria,
 * never account or payment data, so local storage is appropriate here (ACC-19 covers tokens).
 */
export type RecentSearch = { href: string; title: string; detail: string };

const EVENT = "tp-recent-searches";
const read = (key: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(key));

export function rememberSearch(key: string, search: RecentSearch, max = 4) {
  try {
    const list: RecentSearch[] = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    const next = [search, ...list.filter((s) => s.href !== search.href)].slice(0, max);
    window.localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // Storage full or disabled: recent searches are a convenience, so ignore.
  }
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

export function RecentSearches({ storageKey, label = "Recent searches" }: { storageKey: string; label?: string }) {
  const raw = useSyncExternalStore(subscribe, () => read(storageKey), () => null);
  const searches = useMemo<RecentSearch[]>(() => {
    try {
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, [raw]);
  if (!searches.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs uppercase tracking-[0.12em] text-muted">{label}</span>
      {searches.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          className="group rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink transition-colors hover:border-accent hover:bg-accent-soft"
        >
          <span className="font-medium">{s.title}</span>
          <span className="ml-1.5 text-muted group-hover:text-accent-ink">{s.detail}</span>
        </Link>
      ))}
    </div>
  );
}
