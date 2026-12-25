"use client";

import type { ReactNode } from "react";

// Small shared building blocks for the /profile forms. Token classes only.

// One form on its own page: the page title says what it is, so the heading
// here is for screen readers only.
export function ProfileSection({
  title,
  id,
  children,
  badge,
}: {
  title: string;
  id: string;
  children: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h2 id={id} className="sr-only">
        {title}
      </h2>
      {badge ? <div>{badge}</div> : null}
      {children}
    </section>
  );
}

export function FieldTitle({ children }: { children: ReactNode }) {
  return <span className="mb-1.5 block text-sm font-semibold text-ink">{children}</span>;
}

export const inputClass =
  "field tnum w-full text-base font-medium outline-none placeholder:text-muted focus:border-green";

export function Chip({
  on,
  onClick,
  children,
  role = "checkbox",
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  role?: "checkbox" | "radio";
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={on}
      onClick={onClick}
      className={`min-h-[44px] rounded-control border px-3.5 text-sm transition-colors ${
        on ? "border-ink bg-ink font-bold text-paper" : "border-control-border font-medium text-ink"
      }`}
    >
      {children}
    </button>
  );
}

export function ChipGroup({ label, children, radio = false }: { label: string; children: ReactNode; radio?: boolean }) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-semibold text-ink">{label}</legend>
      <div role={radio ? "radiogroup" : undefined} className="flex flex-wrap gap-2">
        {children}
      </div>
    </fieldset>
  );
}

export function SaveRow({
  busy,
  error,
  saved,
  onSave,
  label = "Save",
}: {
  busy: boolean;
  error: string | null;
  saved: boolean;
  onSave: () => void;
  label?: string;
}) {
  return (
    <div>
      {error ? (
        <p role="alert" className="mb-2 text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={busy}
          className="btn-primary btn-lg w-full"
        >
          {busy ? "Saving…" : label}
        </button>
        {saved && !error ? (
          <span aria-live="polite" className="text-center text-sm font-semibold text-green">
            Saved
          </span>
        ) : null}
      </div>
    </div>
  );
}
