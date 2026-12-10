"use client";

import { useState } from "react";

export type TierRow = { days: string; refund: string };

const whole = (v: string) => /^\d{1,4}$/.test(v.trim());
const percent = (v: string) => /^\d{1,3}(\.\d{1,2})?$/.test(v.trim()) && Number(v) <= 100;

/** Problems with cancellation tiers (FLT-09, HTL-10): whole-day thresholds >= 0, unique, refund 0-100%. */
export function tierProblems(rows: TierRow[]): string[] {
  const problems: string[] = [];
  if (rows.some((r) => !whole(r.days))) problems.push("Days must be a whole number of 0 or more.");
  if (rows.some((r) => !percent(r.refund))) problems.push("Refunds must be a percentage from 0 to 100.");
  const days = rows.filter((r) => whole(r.days)).map((r) => Number(r.days));
  if (new Set(days).size !== days.length) problems.push("Each tier needs a different number of days.");
  return problems;
}

export const toRows = (tiers: { days: number; refundPercentage: number }[]): TierRow[] => [...tiers].sort((a, b) => b.days - a.days).map((t) => ({ days: String(t.days), refund: String(t.refundPercentage) }));
export const fromRows = (rows: TierRow[]) => rows.map((r) => ({ days: Number(r.days), refundPercentage: Number(r.refund) })).sort((a, b) => b.days - a.days);

/** "14+ days before departure: 75% refund" lines, from the highest threshold down (FLT-09 rule). */
function policyLines(rows: TierRow[], noun: string): string[] {
  const tiers = rows.filter((r) => whole(r.days) && percent(r.refund)).map((r) => ({ days: Number(r.days), refund: Number(r.refund) })).sort((a, b) => b.days - a.days);
  if (!tiers.length) return [`No tiers: cancelling gives no refund.`];
  const lines = tiers.map((t, i) => {
    const upper = i === 0 ? null : tiers[i - 1].days - 1;
    const range = upper === null ? `${t.days}+ days` : upper === t.days ? `${t.days} day${t.days === 1 ? "" : "s"}` : `${t.days}–${upper} days`;
    return `${range} before ${noun}: ${t.refund === 0 ? "no refund" : `${t.refund}% refund`}`;
  });
  const lowest = tiers[tiers.length - 1].days;
  if (lowest > 0) lines.push(`${lowest === 1 ? "0 days" : `0–${lowest - 1} days`} before ${noun}: no refund`);
  return lines;
}

/**
 * FLT-09 / HTL-10: edit cancellation tiers as rows of "days before" and "refund %", with the
 * resulting policy written out underneath as travellers will read it.
 */
export function TiersEditor({ rows, onChange, noun, errors = [] }: { rows: TierRow[]; onChange: (rows: TierRow[]) => void; noun: "departure" | "check-in"; errors?: string[] }) {
  const cell = "h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15";
  const set = (i: number, patch: Partial<TierRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      {rows.length > 0 && (
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-xs uppercase tracking-[0.12em] text-muted">
          <span>Days before {noun}</span>
          <span>Refund %</span>
          <span className="w-8" />
        </div>
      )}
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
          <input aria-label={`Tier ${i + 1}: days before ${noun}`} inputMode="numeric" value={r.days} onChange={(e) => set(i, { days: e.target.value })} className={cell} placeholder="e.g. 7" />
          <input aria-label={`Tier ${i + 1}: refund percentage`} inputMode="decimal" value={r.refund} onChange={(e) => set(i, { refund: e.target.value })} className={cell} placeholder="e.g. 50" />
          <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove tier ${i + 1}`}>
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rows, { days: "", refund: "" }])} className="text-sm font-medium text-accent-ink hover:underline">
        + Add a tier
      </button>
      <div className="rounded-xl bg-surface-2 px-4 py-3 text-sm">
        <p className="mb-1 text-xs uppercase tracking-[0.12em] text-muted">Travellers will see</p>
        <ul className="space-y-0.5">
          {policyLines(rows, noun).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
      {errors.map((m) => (
        <p key={m} className="text-xs text-danger">
          {m}
        </p>
      ))}
    </div>
  );
}

/** A list of short labels (e.g. amenities) with one-click suggestions. */
export function ChipInput({ label, values, onChange, suggestions = [], max = 30, maxLength = 40, placeholder }: { label: string; values: string[]; onChange: (v: string[]) => void; suggestions?: string[]; max?: number; maxLength?: number; placeholder?: string }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const v = raw.trim().slice(0, maxLength);
    if (!v || values.some((x) => x.toLowerCase() === v.toLowerCase()) || values.length >= max) return setText("");
    onChange([...values, v]);
    setText("");
  };
  const id = `chips-${label.replace(/\W+/g, "-").toLowerCase()}`;
  const unused = suggestions.filter((s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()));
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">
        {label}
      </label>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface px-2 py-1.5 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 text-xs text-accent-ink">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="rounded-full px-1 hover:bg-accent/20" aria-label={`Remove ${v}`}>
              ×
            </button>
          </span>
        ))}
        {values.length < max && (
          <input
            id={id}
            value={text}
            onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value.slice(0, -1)) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(text);
              } else if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1));
            }}
            onBlur={() => add(text)}
            placeholder={placeholder ?? "Type and press Enter"}
            className="h-8 min-w-32 flex-1 bg-transparent px-1.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
        )}
      </div>
      {unused.length > 0 && values.length < max && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          Add:
          {unused.slice(0, 10).map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-line px-2.5 py-0.5 hover:border-accent hover:text-accent-ink">
              + {s}
            </button>
          ))}
        </p>
      )}
    </div>
  );
}
