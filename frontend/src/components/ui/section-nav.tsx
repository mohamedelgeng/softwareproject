"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Section tabs of a dashboard (GEN-14). `root` is only active on its own page; other tabs also match sub-pages. */
export function SectionNav({ links, root, label = "Dashboard" }: { links: { href: string; label: string }[]; root: string; label?: string }) {
  const pathname = usePathname();
  const active = (href: string) => (href === root ? pathname === href : pathname.startsWith(href));
  return (
    <nav aria-label={label} className="-mx-4 mb-8 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 rounded-full border border-line bg-surface p-1 shadow-card">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active(l.href) ? "page" : undefined}
              className={`block whitespace-nowrap rounded-full px-4 py-2 text-sm transition-colors ${active(l.href) ? "bg-brand text-on-brand" : "text-muted hover:text-ink"}`}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
