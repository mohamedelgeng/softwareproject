"use client";

import { useId, useMemo, useState } from "react";
import Image from "next/image";

export type ComboOption = {
  value: string;
  /** Main line, e.g. "London, United Kingdom". */
  title: string;
  /** Second line, e.g. the airport name. */
  subtitle?: string;
  /** Small tag on the right, e.g. "LHR". */
  tag?: string;
  /** Text shown in the box once chosen, e.g. "London (LHR)". */
  display: string;
  /** Extra words that should match, e.g. the country name. */
  keywords?: string[];
  /** A small photo of the place, shown beside the option. */
  image?: string;
};

/**
 * Type-ahead picker following the ARIA combobox pattern (arrow keys, Enter, Escape). Typing
 * filters by title, subtitle, tag and keywords; leaving the box restores the current choice.
 */
export function Combobox({
  label,
  options,
  value,
  onChange,
  errors,
  placeholder,
  emptyText = "No matches",
}: {
  label: string;
  options: ComboOption[];
  value: string;
  onChange: (value: string) => void;
  errors?: string[];
  placeholder?: string;
  emptyText?: string;
}) {
  const id = useId();
  const selected = options.find((o) => o.value === value);
  const selectedLabel = selected?.display ?? "";
  const [text, setText] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Keep the text in step when the value changes from outside (e.g. a swap button).
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(selectedLabel);
  }

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    // Show everything while the box still shows the current choice; filter once the user types.
    if (!q || q === selectedLabel.toLowerCase()) return options;
    return options.filter((o) => [o.title, o.subtitle ?? "", o.tag ?? "", ...(o.keywords ?? [])].some((field) => field.toLowerCase().includes(q)));
  }, [text, options, selectedLabel]);

  const choose = (o: ComboOption) => {
    onChange(o.value);
    setText(o.display);
    setOpen(false);
  };

  const invalid = Boolean(errors?.length);
  return (
    <div className="relative space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${matches[active].value}` : undefined}
        aria-invalid={invalid}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onBlur={() => {
          setTimeout(() => {
            setOpen(false);
            setText(options.find((o) => o.value === value)?.display ?? "");
          }, 120);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, matches.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            choose(matches[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={`h-11 w-full rounded-xl border bg-surface px-3.5 text-sm text-ink shadow-[inset_0_1px_2px_rgb(0_0_0/0.04)] transition-colors placeholder:text-muted/70 hover:border-accent/60 focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 ${invalid ? "border-danger" : "border-line"}`}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-float">
          {matches.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted">
              {emptyText} &ldquo;{text}&rdquo;
            </li>
          ) : (
            matches.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${o.value}`}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${i === active ? "bg-surface-2" : ""}`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  {o.image && (
                    <Image src={o.image} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-line" />
                  )}
                  <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{o.title}</span>
                  {o.subtitle && <span className="block text-xs text-muted">{o.subtitle}</span>}
                  </span>
                </span>
                {o.tag && <span className="rounded-md border border-line px-2 py-0.5 font-mono text-xs text-accent-ink">{o.tag}</span>}
              </li>
            ))
          )}
        </ul>
      )}
      {errors?.map((m) => (
        <p key={m} className="text-xs text-danger">
          {m}
        </p>
      ))}
    </div>
  );
}
