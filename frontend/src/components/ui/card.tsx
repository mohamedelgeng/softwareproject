import type { ReactNode } from "react";

export function Card({ title, description, children, className = "" }: { title?: string; description?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-7 ${className}`}>
      {title && <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>}
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      {children && <div className={title || description ? "mt-5" : ""}>{children}</div>}
    </section>
  );
}

/** Small gold label above a heading, e.g. "Flights". */
export function Eyebrow({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "hero" }) {
  return (
    <p className={`flex items-center gap-3 text-xs font-medium uppercase tracking-[0.2em] ${tone === "hero" ? "text-hero-accent" : "text-accent-ink"}`}>
      <span className="gold-rule" aria-hidden />
      {children}
    </p>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
      <div className="space-y-2">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h1>
        {description && <p className="max-w-2xl text-muted">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

/** Friendly message for an empty list or search (GEN-04). */
export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      <p className="font-display text-xl text-ink">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Full-page message for 404, no-access and error pages, in the same style as page headers (GEN-16, GEN-17). */
export function StatusMessage({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center sm:py-24">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h1>
      <p className="mt-3 text-muted">{description}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  );
}
