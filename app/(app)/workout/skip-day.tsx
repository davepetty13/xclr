"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { skipDay, undoSkip } from "./actions";
import { Chevron, RowText } from "@/components/app/ui";
import { InjuryPrompt } from "@/components/app/injury-prompt";
import { guessInjury, looksLikeInjury } from "@/lib/injury";

// "Skip this day" with an optional reason. The weekly review reads skips and
// reasons; nothing in the program changes here. Undo puts the day back.
export function SkipDay({
  dayId,
  dayName,
  skipId,
  skipNote,
  today,
  hasConsent,
}: {
  dayId: string;
  dayName: string;
  skipId: string | null;
  skipNote: string | null;
  today: string;
  hasConsent: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After a skip whose reason sounds like an injury: offer to keep it in the plan.
  const [injuryNote, setInjuryNote] = useState<string | null>(null);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r.ok) {
        setOpen(false);
        setNote("");
        router.refresh();
      } else setError(r.error ?? "Something went wrong.");
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const errorLine = error ? (
    <p role="alert" className="text-xs font-semibold text-ember-text">
      {error}
    </p>
  ) : null;

  if (injuryNote) {
    return (
      <InjuryPrompt
        note={injuryNote}
        today={today}
        initial={guessInjury(injuryNote, today)}
        hasConsent={hasConsent}
        onDone={() => setInjuryNote(null)}
      />
    );
  }

  if (skipId) {
    return (
      <section aria-label={`${dayName} skipped`} className="panel my-2 flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">Skipped this week</p>
            <p className="text-xs text-muted">
              {skipNote ? `“${skipNote}”` : "No reason added."} Your coach sees this in the weekly review.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => undoSkip(skipId))}
            className="btn-secondary shrink-0 px-3 text-sm"
          >
            {busy ? "Undoing…" : "Undo"}
          </button>
        </div>
        {errorLine}
      </section>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="row">
        <RowText title="Skip this day" />
        <span className="text-muted">
          <Chevron />
        </span>
      </button>
    );
  }

  return (
    <section aria-label={`Skip ${dayName}`} className="panel my-2 flex flex-col gap-3 p-4">
      <p className="text-sm font-bold text-ink">Skip {dayName} this week?</p>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
        Why? (optional — helps your coach plan next week)
        <input
          type="text"
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. sick, work ran late, knee sore"
          className="field bg-card font-normal"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="btn-secondary px-3 text-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const n = note.trim();
            void run(async () => {
              const r = await skipDay(dayId, n);
              if (r.ok && looksLikeInjury(n)) setInjuryNote(n);
              return r;
            });
          }}
          className="btn-primary px-3 text-sm"
        >
          {busy ? "Skipping…" : "Skip day"}
        </button>
      </div>
      {errorLine}
    </section>
  );
}
