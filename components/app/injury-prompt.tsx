"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Chevron, RowText } from "@/components/app/ui";
import { saveInjury } from "@/app/(app)/workout/plan-actions";
import { AVOID_OPTIONS, type Avoid } from "@/lib/injury";
import { addDays } from "@/lib/time";
import { Chip, ChipGroup } from "@/components/app/profile-ui";

// "Save to your coach notebook?" — after a skip note that sounds like an
// injury, an old note, or "+ Add" in the notebook. Pre-filled, fully
// editable. The user picks how long (the coach never decides); every weekly
// plan leaves out what's ticked until then.
const LENGTHS = [2, 4, 6] as const;
const pretty = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export function InjuryPrompt({
  note,
  today,
  initial,
  hasConsent,
  onDone,
}: {
  note: string | null;
  today: string;
  initial: { label: string; avoid: Avoid[]; until: string; since?: string };
  hasConsent: boolean;
  onDone: (saved: boolean) => void;
}) {
  const router = useRouter();
  const [label, setLabel] = useState(initial.label);
  const [since, setSince] = useState(initial.since && initial.since <= today ? initial.since : today);
  // Nothing pre-picked: the user decides how long (never the app or coach).
  const [weeks, setWeeks] = useState<number | "date" | null>(null);
  const [date, setDate] = useState(initial.until > today ? initial.until : addDays(today, 14));
  const fromWeeks = typeof weeks === "number" ? addDays(since, weeks * 7) : null;
  const clamped = !!fromWeeks && fromWeeks <= today;
  const until = weeks === "date" ? date : fromWeeks ? (clamped ? addDays(today, 7) : fromWeeks) : "";
  const pickDate = weeks === "date";
  const statusRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    statusRef.current?.focus();
  });
  const [avoid, setAvoid] = useState<Avoid[]>(initial.avoid);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const toggle = (a: Avoid) => setAvoid((cur) => (cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]));
  const save = () =>
    start(async () => {
      setError(null);
      try {
        const r = await saveInjury({ label, note, until, avoid, consent, since });
        if (r.ok) {
          setSavedMsg(`Saved to your coach notebook. Every plan leaves this out until ${pretty(until)}.`);
          // Refresh after the message has been read (the card may leave the page).
          setTimeout(() => {
            onDone(true);
            router.refresh();
          }, 2500);
        } else setError(r.error);
      } catch {
        setError("That didn't go through. Check your connection and try again.");
      }
    });

  if (savedMsg)
    return (
      <p role="status" tabIndex={-1} ref={statusRef} className="rounded-card bg-green-soft px-4 py-3 text-sm font-semibold text-ink">
        {savedMsg}
      </p>
    );

  return (
    <section aria-label="Save to your coach notebook" className="panel flex flex-col gap-3 p-4">
      {note ? <p className="text-xs italic text-muted">“{note}”</p> : null}
      <div>
        <h3 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">Save to your coach notebook?</h3>
        <p className="mt-0.5 text-xs text-muted">
          Your coach reads the notebook every time it plans. It leaves out what you tick until the date you pick.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
          What
          <input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} className="field text-sm font-normal" />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
          Since
          <input
            type="date"
            value={since}
            max={today}
            min={addDays(today, -365)}
            onChange={(e) => {
              const v = e.target.value;
              if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > today) return;
              setSince(v);
            }}
            className="field text-sm font-normal"
          />
        </label>
      </div>
      <ChipGroup radio label="How long (your call — ask a physio if unsure)">
        {LENGTHS.map((w) => (
          <Chip key={w} role="radio" on={weeks === w} onClick={() => setWeeks(w)}>
            {w} weeks
          </Chip>
        ))}
        <Chip role="radio" on={pickDate} onClick={() => setWeeks("date")}>
          Pick a date
        </Chip>
      </ChipGroup>
      {pickDate ? (
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
          Until
          <input
            type="date"
            value={date}
            min={addDays(today, 1)}
            max={addDays(today, 365)}
            onChange={(e) => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && setDate(e.target.value)}
            className="field text-sm font-normal"
          />
        </label>
      ) : until ? (
        <p className="text-sm font-semibold text-ink">
          Until {pretty(until)}
          {clamped ? " (at least a week from today)" : ""}
        </p>
      ) : null}
      <ChipGroup label="Leave out">
        {AVOID_OPTIONS.map((o) => (
          <Chip key={o.value} on={avoid.includes(o.value)} onClick={() => toggle(o.value)}>
            {o.label}
          </Chip>
        ))}
      </ChipGroup>
      {!hasConsent ? (
        <label className="flex min-h-[44px] items-start gap-2 text-xs text-ink">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 accent-green" />
          <span>Let Xclr keep health info like this. Only you and your coach see it, and you can delete it any time under You.</span>
        </label>
      ) : null}
      <div className="flex flex-col gap-2">
        <button type="button" disabled={pending || (!hasConsent && !consent) || !label.trim() || !until || until <= today} onClick={save} className="btn-primary w-full text-sm">
          {pending ? "Saving…" : "Save to notebook"}
        </button>
        <button type="button" disabled={pending} onClick={() => onDone(false)} className="btn-secondary w-full text-sm">
          Not now
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-xs font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
      <p className="text-xs text-muted">Your coach plans around it and doesn&apos;t diagnose. If it gets worse, see a doctor or physio.</p>
    </section>
  );
}

// "+ Add an injury" (notebook, Profile health, the weekly plan page).
export function AddInjury({ today, hasConsent, defaultUntil }: { today: string; hasConsent: boolean; defaultUntil: string }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="row">
        <RowText title="Add an injury" hint="Every plan works around it until the date you pick" />
        <span className="text-muted">
          <Chevron />
        </span>
      </button>
    );
  return (
    <InjuryPrompt
      note={null}
      today={today}
      initial={{ label: "", avoid: [], until: defaultUntil }}
      hasConsent={hasConsent}
      onDone={() => setOpen(false)}
    />
  );
}
