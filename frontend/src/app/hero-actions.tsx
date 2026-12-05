"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { ButtonLink } from "@/components/ui/button";
import { homeFor } from "@/lib/navigation";

const light = "bg-white text-hero hover:bg-white/90";
const ghost = "text-white hover:bg-white/10";

/**
 * Banner buttons on the static home page. They depend on who is signed in, so they render
 * in the browser: guests are invited to register, signed-in users go to their area.
 */
export function HeroActions() {
  const { user } = useAuth();

  // Same height while the session loads, so the banner does not jump.
  if (user === undefined) return <div className="mt-8 h-10" aria-hidden />;

  if (user) {
    const home = homeFor(user.role);
    return (
      <div className="mt-8 flex flex-wrap gap-3">
        {home !== "/" && (
          <ButtonLink href={home} className={light}>
            {user.role === "admin" ? "Open the admin dashboard" : "Open your dashboard"}
          </ButtonLink>
        )}
        <ButtonLink href="/account" className={home === "/" ? light : ghost}>
          Your account
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <ButtonLink href="/register" className={light}>
        Create a free account
      </ButtonLink>
      <ButtonLink href="/login" variant="ghost" className={ghost}>
        Sign in
      </ButtonLink>
    </div>
  );
}
