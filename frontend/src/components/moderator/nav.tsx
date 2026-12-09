"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const AIRLINE = [
  { href: "/moderator", label: "Overview" },
  { href: "/moderator/flights", label: "Flights" },
  { href: "/moderator/airline", label: "Airline & policies" },
];
const HOTEL = [
  { href: "/moderator", label: "Overview" },
  { href: "/moderator/rooms", label: "Rooms" },
  { href: "/moderator/availability", label: "Availability" },
  { href: "/moderator/reservations", label: "Reservations" },
  { href: "/moderator/hotel", label: "Hotel & policies" },
];

/** Section tabs of the moderator dashboard (GEN-14). */
export function ModeratorNav({ provider }: { provider: "airline" | "hotel" }) {
  const pathname = usePathname();
  const links = provider === "airline" ? AIRLINE : HOTEL;
  const active = (href: string) => (href === "/moderator" ? pathname === href : pathname.startsWith(href));
  return (
    <nav aria-label="Dashboard" className="-mx-4 mb-8 overflow-x-auto px-4 sm:mx-0 sm:px-0">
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
