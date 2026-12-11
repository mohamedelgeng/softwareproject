"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { amount, compact, percent } from "@/lib/dashboards";
import { shortDate } from "@/lib/format";

type Point = { day: string; values: number[] };
type Props = {
  /** Series names, in the fixed colour order viz-1, viz-2. */
  series: string[];
  points: Point[];
  /** "money" values are whole currency amounts; "ratio" values are 0..1 and shown as percentages. */
  format?: "money" | "ratio";
  currency?: string;
  /** Upper bound of the y axis (e.g. 1 for ratios); computed from the data when left out. */
  max?: number;
  /** Shown over the plot when every value is zero. */
  emptyText?: string;
  /** Extra line in the tooltip for each column, e.g. "4 of 12 rooms". */
  details?: Array<string | undefined>;
  label: string;
};

const HEIGHT = 200;
const PAD = { top: 12, right: 4, bottom: 24, left: 44 };
const COLORS = ["var(--viz-1)", "var(--viz-2)"];

/** Rounds a maximum up to a readable axis top and returns 4 evenly spaced ticks above zero. */
function niceTicks(max: number): number[] {
  if (max <= 0) return [0.25, 0.5, 0.75, 1].map((t) => t * 1000);
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  return [1, 2, 3, 4].map((i) => i * step);
}

/** A bar with a 4px rounded top, anchored flat on the baseline. */
function barPath(x: number, y: number, w: number, h: number, round: boolean): string {
  const r = round ? Math.min(4, w / 2, h) : 0;
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Daily columns (one or two stacked series) drawn as SVG at the container's width.
 * Hover, touch or arrow keys show the day's values; a table view lists every value.
 */
export function ColumnChart({ series, points, format = "money", currency = "", max, emptyText, details, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const tableId = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const totals = points.map((p) => p.values.reduce((s, v) => s + v, 0));
  const ticks = max ? [0.25, 0.5, 0.75, 1].map((t) => t * max) : niceTicks(Math.max(0, ...totals));
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = points.length ? plotW / points.length : 0;
  const barW = Math.max(2, Math.min(24, slot - 2));
  const y = (v: number) => PAD.top + plotH - (Math.min(v, top) / top) * plotH;
  const show = (v: number) => (format === "ratio" ? percent(v) : `${amount(v)}${currency ? ` ${currency}` : ""}`);
  const tick = (v: number) => (format === "ratio" ? percent(v) : compact(v));
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(1, Math.floor(plotW / 56))));
  const empty = totals.every((t) => t === 0);

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    const i = Math.floor(x / slot);
    setActive(i >= 0 && i < points.length ? i : null);
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const last = points.length - 1;
    setActive((i) => {
      if (e.key === "Home") return 0;
      if (e.key === "End") return last;
      if (i == null) return last;
      return Math.max(0, Math.min(last, i + (e.key === "ArrowRight" ? 1 : -1)));
    });
  };

  const tip = active != null ? points[active] : null;
  const tipLeft = active != null ? PAD.left + slot * active + slot / 2 : 0;

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
          {series.map((name, i) => (
            <li key={name} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLORS[i] }} aria-hidden />
              {name}
            </li>
          ))}
        </ul>
      )}
      <div ref={box} className="relative" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${label}. Use the arrow keys to read each day, or open the table below.`}
            aria-describedby={tableId}
            tabIndex={0}
            className="touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setActive(null)}
            onKeyDown={keys}
            onBlur={() => setActive(null)}
          >
            {[0, ...ticks].map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={t === 0 ? 1 : 0.75} strokeDasharray={t === 0 ? undefined : "2 3"} />
                <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[10px] tabular-nums">
                  {tick(t)}
                </text>
              </g>
            ))}
            {active != null && <rect x={PAD.left + slot * active} y={PAD.top} width={slot} height={plotH} fill="var(--surface-2)" />}
            {points.map((p, i) => {
              const x = PAD.left + slot * i + (slot - barW) / 2;
              let base = PAD.top + plotH;
              const last = p.values.reduce((k, v, j) => (v > 0 ? j : k), -1);
              return (
                <g key={p.day}>
                  {p.values.map((v, j) => {
                    if (v <= 0) return null;
                    // A 2px surface gap separates a segment from the one below it.
                    const gap = base < PAD.top + plotH ? 2 : 0;
                    const segH = Math.max(1, (Math.min(v, top) / top) * plotH - gap);
                    const yTop = base - gap - segH;
                    base = yTop;
                    return <path key={j} d={barPath(x, yTop, barW, segH, j === last)} fill={COLORS[j]} opacity={active == null || active === i ? 1 : 0.55} />;
                  })}
                  {i % labelEvery === 0 && (
                    <text x={PAD.left + slot * i + slot / 2} y={HEIGHT - 6} textAnchor="middle" className="fill-muted text-[10px]">
                      {shortDate(p.day).slice(0, -5)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        {empty && emptyText && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-sm text-muted" style={{ paddingLeft: PAD.left }}>
            {emptyText}
          </p>
        )}
        {tip && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-float"
            style={{ left: Math.min(Math.max(tipLeft, 80), width - 80), transform: "translateX(-50%)" }}
            role="status"
          >
            <p className="font-medium text-ink">{shortDate(tip.day)}</p>
            {series.map((name, j) => (
              <p key={name} className="mt-1 flex items-center justify-between gap-4 text-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: COLORS[j] }} aria-hidden />
                  {name}
                </span>
                <span className="tabular-nums text-ink">{show(tip.values[j] ?? 0)}</span>
              </p>
            ))}
            {series.length > 1 && (
              <p className="mt-1 flex justify-between gap-4 border-t border-line pt-1 text-muted">
                Total <span className="tabular-nums text-ink">{show(totals[active!])}</span>
              </p>
            )}
            {details?.[active!] && <p className="mt-1 text-muted">{details[active!]}</p>}
          </div>
        )}
      </div>
      <details id={tableId} className="mt-3 text-xs text-muted">
        <summary className="cursor-pointer select-none hover:text-ink">Show as table</summary>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-line">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-surface-2">
              <tr>
                <th className="px-3 py-1.5 font-medium">Day</th>
                {series.map((s) => (
                  <th key={s} className="px-3 py-1.5 text-right font-medium">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-ink">
              {points.map((p) => (
                <tr key={p.day}>
                  <td className="px-3 py-1">{shortDate(p.day)}</td>
                  {series.map((s, j) => (
                    <td key={s} className="px-3 py-1 text-right tabular-nums">
                      {show(p.values[j] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
