"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const EVENT = "navigation:start";

/** Shows the loading bar for a navigation started in code (e.g. `router.push` after a search form). */
export function startNavigation(href: string) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: href }));
}

/**
 * GEN-16: a thin bar at the top of the window while the next page is loading. Most pages are
 * rendered on the server per request, so without it a click looks like nothing happened.
 * It starts on a click on an internal link or the submit of a GET form (search and filter
 * forms) and finishes when the URL changes. It never blocks the page.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const timers = useRef<number[]>([]);
  const url = `${pathname}?${search}`;
  const last = useRef(url);

  useEffect(() => {
    const clear = () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
    const start = (target: URL) => {
      if (target.origin !== window.location.origin) return;
      if (target.pathname === window.location.pathname && target.search === window.location.search) return;
      clear();
      setState("loading");
      // Give up after a while (e.g. the navigation was cancelled) so the bar never sticks.
      timers.current.push(window.setTimeout(() => setState("idle"), 15000));
    };
    const onClick = (e: MouseEvent) => {
      // Not checking defaultPrevented here: next/link always prevents the default to navigate client-side.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download") || a.getAttribute("href")?.startsWith("#")) return;
      start(new URL(a.href));
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (e.defaultPrevented || (form.method || "get").toLowerCase() !== "get" || !form.getAttribute("action")) return;
      const target = new URL(form.action);
      target.search = new URLSearchParams(new FormData(form) as unknown as Record<string, string>).toString();
      start(target);
    };
    const onStart = (e: Event) => start(new URL(String((e as CustomEvent).detail), window.location.href));
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    window.addEventListener(EVENT, onStart);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener(EVENT, onStart);
      clear();
    };
  }, []);

  // The URL changed: the new page has rendered.
  useEffect(() => {
    if (last.current === url) return;
    last.current = url;
    const finish = window.setTimeout(() => setState((s) => (s === "loading" ? "done" : s)), 0);
    const hide = window.setTimeout(() => setState((s) => (s === "done" ? "idle" : s)), 400);
    return () => {
      window.clearTimeout(finish);
      window.clearTimeout(hide);
    };
  }, [url]);

  if (state === "idle") return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5" role="progressbar" aria-label="Loading page" aria-busy={state === "loading"}>
      <div className={`h-full bg-accent shadow-[0_0_8px_var(--color-accent)] ${state === "loading" ? "animate-nav-progress" : "w-full opacity-0 transition-opacity duration-300"}`} />
    </div>
  );
}
