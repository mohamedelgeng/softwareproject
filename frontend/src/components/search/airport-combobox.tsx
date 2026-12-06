"use client";

import { useId, useMemo, useRef, useState } from "react";

export type AirportOption = { code: string; name: string; city: string; country: string };

/**
 * Type-ahead airport picker: matches city, IATA code, airport name or country ("lon" finds
 * London Heathrow). Follows the ARIA combobox pattern, with arrow keys, Enter and Escape.
 */
export function AirportCombobox({
  label,
  options,
  value,
  onChange,
  errors,
  placeholder = "City or airport",
}: {
  label: string;
  options: AirportOption[];
  value: string;
  onChange: (code: string) => void;
  errors?: string[];
  placeholder?: string;
}) {
  const id = useId();
  const selected = options.find((o) => o.code === value);
  const display = (o?: AirportOption) => (o ? `${o.city} (${o.code})` : "");
  const [text, setText] = useState(display(selected));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // Keep the text in step when the value changes from outside (e.g. the swap button).
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(display(selected));
  }

  const selectedLabel = display(selected);
  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    // Show everything while the box still shows the current choice; filter once the user types.
    if (!q || q === selectedLabel.toLowerCase()) return options;
    return options.filter((o) => [o.code, o.city, o.name, o.country].some((field) => field.toLowerCase().includes(q)));
  }, [text, options, selectedLabel]);

  const choose = (o: AirportOption) => {
    onChange(o.code);
    setText(display(o));
    setOpen(false);
  };

  const invalid = Boolean(errors?.length);
  return (
    <div className="relative space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium uppercase tracking-[0.12em] text-muted">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${matches[active].code}` : undefined}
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
          // Leave a valid choice in the box: restore the selected airport if the text matches nothing.
          setTimeout(() => {
            setOpen(false);
            setText(display(options.find((o) => o.code === value)));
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
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted">No airport matches &ldquo;{text}&rdquo;</li>
          ) : (
            matches.map((o, i) => (
              <li
                key={o.code}
                id={`${id}-${o.code}`}
                role="option"
                aria-selected={o.code === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${i === active ? "bg-surface-2" : ""}`}
              >
                <span>
                  <span className="block text-sm font-medium text-ink">
                    {o.city}, {o.country}
                  </span>
                  <span className="block text-xs text-muted">{o.name}</span>
                </span>
                <span className="rounded-md border border-line px-2 py-0.5 font-mono text-xs text-accent-ink">{o.code}</span>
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
