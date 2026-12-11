import { SectionNav } from "@/components/ui/section-nav";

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
  { href: "/moderator/reviews", label: "Reviews" },
  { href: "/moderator/hotel", label: "Hotel & policies" },
];

/** Section tabs of the moderator dashboard (GEN-14). */
export function ModeratorNav({ provider }: { provider: "airline" | "hotel" }) {
  return <SectionNav links={provider === "airline" ? AIRLINE : HOTEL} root="/moderator" />;
}
