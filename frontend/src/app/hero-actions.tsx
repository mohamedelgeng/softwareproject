"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { homeFor } from "@/lib/navigation";

/**
 * The personal line in the home banner. It depends on who is signed in, so it renders in the
 * browser and the page itself stays static: guests are invited to join, members are greeted.
 */
export function HeroActions() {
  const { user } = useAuth();

  // Same height while the session loads, so the banner does not jump.
  if (user === undefined) return <p className="h-6" aria-hidden />;

  if (user) {
    const home = homeFor(user.role);
    return (
      <p className="text-sm text-white/75">
        Welcome back, <span className="text-hero-accent">{user.name.split(" ")[0]}</span>.{" "}
        <Link href={home === "/" ? "/bookings" : home} className="underline decoration-hero-accent/60 underline-offset-4 hover:text-white">
          {user.role === "user" ? "View your trips" : user.role === "admin" ? "Open the admin dashboard" : "Open your dashboard"}
        </Link>
      </p>
    );
  }

  return (
    <p className="text-sm text-white/75">
      New here?{" "}
      <Link href="/register" className="text-hero-accent underline decoration-hero-accent/60 underline-offset-4 hover:text-white">
        Create a free account
      </Link>{" "}
      to book and keep your trips in one place.
    </p>
  );
}
