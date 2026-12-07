"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveInjury } from "@/app/(app)/workout/plan-actions";
import { AVOID_OPTIONS, type Avoid, untilOptions } from "@/lib/injury";
import { Chip, ChipGroup } from "@/components/app/profile-ui";

// "Keep this in your plan?" — after a skip note that sounds like an injury
// (or "+ Add a short-term injury" in Profile). Pre-filled, fully editable.
// Every weekly plan leaves out what's ticked until the date.
export function InjuryPrompt({
  note,
  today,
  initial,
  hasConsent,
  onDone,
}: {
  note: string | null;
  today: string;
  initial: { label: string; avoid: Avoid[]; until: string };
  hasConsent: boolean;
  onDone: (saved: boolean) => void;
}) {
  const router = useRouter();
  const [label, setLabel] = useState(initial.label);
  const [until, setUntil] = useState(initial.until);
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
        const r = await saveInjury({ label, note, until, avoid, consent });
        if (r.ok) {
          setSavedMsg(`Saved. Every plan leaves this out until ${new Date(`${until}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}.`);
          setTimeout(() => onDone(true), 2500);
          router.refresh();
        } else setError(r.error);
      } catch {
        setError("That didn't go through. Check your connection and try again.");
      }
    });

  if (savedMsg)
    return (
      <p role="status" className="rounded-card bg-green-soft px-4 py-3 text-[13px] font-semibold text-ink">
        {savedMsg}
      </p>
    );

  return (
    <section aria-label="Keep this injury in your plan" className="glass flex flex-col gap-3 px-4 py-4">
      {note ? <p className="text-xs italic text-muted">“{note}”</p> : null}
      <div>
        <h3 className="font-display text-[17px] font-bold tracking-[-0.01em] text-ink">Keep this in your plan?</h3>
        <p className="mt-0.5 text-[13px] text-muted">
          Every weekly plan leaves out what you tick until the date below, and your coach knows about it.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
          What
          <input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} className="field text-sm font-normal" />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
          Until
          <select value={until} onChange={(e) => setUntil(e.target.value)} className="field text-sm font-normal">
            {untilOptions(today, until).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ChipGroup label="Leave out">
        {AVOID_OPTIONS.map((o) => (
          <Chip key={o.value} on={avoid.includes(o.value)} onClick={() => toggle(o.value)}>
            {o.label}
          </Chip>
        ))}
      </ChipGroup>
      {!hasConsent ? (
        <label className="flex min-h-[44px] items-start gap-2 text-[13px] text-ink">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 accent-green" />
          <span>Let Xclr keep health info like this. Only you and your coach see it, and you can delete it in Profile.</span>
        </label>
      ) : null}
      <div className="flex flex-col gap-2">
        <button type="button" disabled={pending || (!hasConsent && !consent) || !label.trim()} onClick={save} className="btn-primary w-full text-sm">
          {pending ? "Saving…" : "Save & keep it in my plan"}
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
      <p className="text-[11px] text-muted">Your coach plans around it and doesn&apos;t diagnose. If it gets worse, see a doctor or physio.</p>
    </section>
  );
}

// "+ Add a short-term injury" (Profile health, the weekly plan page).
export function AddInjury({ today, hasConsent, defaultUntil }: { today: string; hasConsent: boolean; defaultUntil: string }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary w-full text-sm">
        + Add a short-term injury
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
