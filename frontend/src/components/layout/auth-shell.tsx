import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/card";

/** Split layout for sign-in and registration: a brand panel beside the form on large screens. */
export function AuthShell({ eyebrow, title, quote, children }: { eyebrow: string; title: string; quote: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-line bg-surface shadow-float lg:grid-cols-2">
      <div
        className="relative hidden flex-col justify-between bg-hero p-10 text-white lg:flex"
        style={{ backgroundImage: "radial-gradient(30rem 20rem at 100% 0%, rgb(226 197 143 / 0.22), transparent 60%)" }}
      >
        <Eyebrow tone="hero">{eyebrow}</Eyebrow>
        <div className="space-y-4">
          <p className="font-display text-3xl leading-snug">&ldquo;{quote}&rdquo;</p>
          <p className="text-sm text-white/60">Flights, stays and day-by-day plans, in one calm place.</p>
        </div>
      </div>
      <div className="space-y-6 p-8 sm:p-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
        {children}
      </div>
    </div>
  );
}
