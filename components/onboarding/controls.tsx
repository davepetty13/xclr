"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <span className="mb-2 block text-sm font-semibold text-ink">{children}</span>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  type = "text",
  inputMode,
  autoFocus,
  suffix,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  inputMode?: "text" | "numeric" | "decimal";
  autoFocus?: boolean;
  suffix?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="field flex items-center px-4 py-2.5 focus-within:border-green">
      <input
        className="tnum w-full bg-transparent text-lg font-medium text-ink outline-none placeholder:text-muted"
        value={value}
        type={type}
        inputMode={inputMode}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
      />
      {suffix ? (
        <span className="ml-2 shrink-0 text-sm font-semibold text-muted">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

// A textarea that grows with its content — wraps and expands, never scrolls
// internally. Used for medical condition + note entry.
export function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <div className="field px-4 py-2.5 focus-within:border-green">
      <textarea
        ref={ref}
        rows={1}
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        className="block w-full resize-none overflow-hidden bg-transparent text-lg font-medium leading-relaxed text-ink outline-none placeholder:text-muted"
      />
    </div>
  );
}

export function OptionCard({
  label,
  hint,
  selected,
  onClick,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full rounded-tile px-4 py-3.5 text-left shadow-card transition-colors ${
        selected
          ? "bg-green-soft shadow-[var(--shadow-card),inset_0_0_0_1.5px_var(--green)]"
          : "bg-card"
      }`}
    >
      <span className="block text-base font-semibold text-ink">{label}</span>
      {hint ? <span className="mt-0.5 block text-sm text-muted">{hint}</span> : null}
    </button>
  );
}

export function Chip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-[44px] rounded-control border px-4 text-sm font-semibold transition-colors ${
        selected
          ? "border-ink bg-ink text-card"
          : "border-hairline bg-card text-ink hover:border-muted"
      }`}
    >
      {label}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-control bg-segment p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`min-h-[44px] flex-1 rounded-[8px] px-3 text-sm font-semibold transition-colors ${
            value === o.value ? "bg-card font-bold text-ink shadow-card" : "text-muted"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  suffix,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  suffix?: string;
  label?: string;
}) {
  return (
    <div className="glass flex items-center justify-between rounded-tile px-3 py-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label={label ? `Decrease ${label}` : "Decrease"}
        disabled={value <= min}
        className="h-11 w-11 rounded-control border border-hairline bg-card text-xl font-semibold text-ink transition-opacity hover:opacity-80 disabled:opacity-40"
      >
        −
      </button>
      <span className="text-center">
        <span className="tnum font-display text-2xl font-bold text-ink">{value}</span>
        {suffix ? (
          <span className="ml-1 text-sm font-medium text-muted">{suffix}</span>
        ) : null}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label={label ? `Increase ${label}` : "Increase"}
        disabled={value >= max}
        className="h-11 w-11 rounded-control border border-hairline bg-card text-xl font-semibold text-ink transition-opacity hover:opacity-80 disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}

// The small tick box used by CheckCard / CheckTile (decorative — the button
// carries aria-pressed).
function TickBox({ on, size = "md" }: { on: boolean; size?: "md" | "sm" }) {
  const dim = size === "md" ? "h-6 w-6 rounded-mark text-sm" : "h-[18px] w-[18px] rounded-[5px] text-xs";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center font-extrabold ${dim} ${
        on ? "bg-green text-card" : "border-[1.5px] border-faint bg-card"
      }`}
    >
      {on ? "✓" : ""}
    </span>
  );
}

// A full-width checkbox card (goals). `trailing` sits outside the toggle button
// so it can hold its own button or link (MAIN badge, "Make main").
export function CheckCard({
  label,
  hint,
  selected,
  onToggle,
  trailing,
  disabled,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onToggle: () => void;
  trailing?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex min-h-[58px] items-center gap-2 rounded-[14px] border-2 pr-3 transition-colors ${
        selected ? "border-green bg-green-soft" : "border-control-border bg-card"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        disabled={disabled}
        className="flex min-h-[54px] flex-1 items-center gap-3 rounded-[12px] py-2 pl-3.5 text-left disabled:cursor-default"
      >
        <TickBox on={selected} />
        <span className="min-w-0">
          <span className="block text-[15px] font-bold text-ink">{label}</span>
          {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
        </span>
      </button>
      {trailing}
    </div>
  );
}

// The dark "MAIN" badge on the main goal.
export function MainBadge() {
  return (
    <span className="shrink-0 rounded-mark bg-ink px-2 py-1 text-[10px] font-bold tracking-[0.04em] text-card">
      MAIN
    </span>
  );
}

// Classes for the "Make main" action (a button in onboarding, a link in profile).
export const makeMainClass =
  "inline-flex min-h-[40px] shrink-0 items-center rounded-control px-2 text-xs font-bold text-green underline-offset-2 hover:underline";

// A two-column grid of tick tiles (equipment).
export function CheckTiles({
  options,
  values,
  onToggle,
  label,
}: {
  options: readonly { value: string; label: string }[];
  values: readonly string[];
  onToggle: (v: string) => void;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {options.map((o) => {
        const on = values.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onToggle(o.value)}
            aria-pressed={on}
            className={`flex min-h-[52px] items-center gap-2 rounded-[12px] border px-2.5 text-left text-[13px] font-bold text-ink transition-colors ${
              on ? "border-green bg-green-soft" : "border-control-border bg-card"
            }`}
          >
            <TickBox on={on} size="sm" />
            <span className="min-w-0">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// A single-choice 3-column grid (preferred time). Tapping the picked one again
// clears it.
export function ChoiceGrid({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: string; label: string }[];
  value: string | null;
  onChange: (v: string | null) => void;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-1.5">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? null : o.value)}
            className={`flex min-h-[46px] items-center justify-center rounded-[12px] border px-1.5 text-center text-[13px] font-semibold leading-tight transition-colors ${
              on ? "border-ink bg-ink text-card" : "border-control-border bg-card text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Soft green info box (plain words, never a warning).
export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[14px] bg-green-soft px-3 py-2.5 text-xs leading-relaxed text-ink">{children}</p>
  );
}
