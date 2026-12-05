"use client";

import { useId } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const control =
  "w-full rounded-lg border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none aria-[invalid=true]:border-danger";

type Common = { label: string; errors?: string[]; hint?: ReactNode };

/** A labelled control with its validation messages directly underneath (GEN-02). */
function Wrapper({ id, label, errors, hint, children }: Common & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && !errors?.length && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {errors?.map((message) => (
        <p key={message} id={`${id}-error`} className="text-xs text-danger">
          {message}
        </p>
      ))}
    </div>
  );
}

export function TextField({ label, errors, hint, className = "", ...rest }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const invalid = Boolean(errors?.length);
  return (
    <Wrapper id={id} label={label} errors={errors} hint={hint}>
      <input
        id={id}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`${control} ${invalid ? "border-danger" : "border-line"} ${className}`}
        {...rest}
      />
    </Wrapper>
  );
}

export function SelectField({ label, errors, hint, children, ...rest }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const invalid = Boolean(errors?.length);
  return (
    <Wrapper id={id} label={label} errors={errors} hint={hint}>
      <select id={id} aria-invalid={invalid} className={`${control} ${invalid ? "border-danger" : "border-line"}`} {...rest}>
        {children}
      </select>
    </Wrapper>
  );
}

export function CheckboxField({ label, errors, ...rest }: { label: ReactNode; errors?: string[] } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const invalid = Boolean(errors?.length);
  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2">
        <input id={id} type="checkbox" aria-invalid={invalid} className="mt-0.5 h-4 w-4 accent-brand" {...rest} />
        <label htmlFor={id} className="text-sm text-ink">
          {label}
        </label>
      </div>
      {errors?.map((message) => (
        <p key={message} className="text-xs text-danger">
          {message}
        </p>
      ))}
    </div>
  );
}
