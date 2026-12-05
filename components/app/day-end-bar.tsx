"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { endMyDay, undoEndMyDay } from "@/app/(app)/day-actions";

// Today, under the greeting: the "My day ends" state.
//  - Past midnight and the day is still open → "Still Saturday".
//  - Tap mode, from 6 PM → "End my day" (asks once, inline).
//  - Just ended by a tap → "Saturday ended at 1:42 AM · Undo".
export function DayEndBar({
  mode,
  dayLabel,
  nextLabel,
  stillPrevious,
  endsAtLabel,
  canEnd,
  endedAtLabel,
  prevLabel,
  canUndo,
}: {
  mode: "time" | "tap";
  dayLabel: string; // "Sat, Dec 5"
  nextLabel: string; // "Sun, Dec 6"
  stillPrevious: boolean;
  endsAtLabel: string; // "3 AM"
  canEnd: boolean;
  endedAtLabel: string | null; // "1:42 AM"
  prevLabel: string;
  canUndo: boolean;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: typeof endMyDay) =>
    start(async () => {
      const r = await fn();
      setAsking(false);
      // On success the refreshed page shows the new state (e.g. "… · Undo").
      setMsg(r.ok ? null : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });

  if (canUndo && endedAtLabel) {
    return (
      <div className="glass flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <p className="min-w-0 text-[13px] text-muted">
          {prevLabel} ended at {endedAtLabel}. New food goes on today.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(undoEndMyDay)}
          className="btn-secondary shrink-0 px-3 text-xs"
        >
          {pending ? "Undoing…" : "Undo"}
        </button>
        {msg && !msg.ok ? (
          <p role="alert" className="w-full text-xs text-ember-text">
            {msg.text}
          </p>
        ) : null}
      </div>
    );
  }

  if (mode === "time") {
    if (!stillPrevious) return null;
    return (
      <p className="glass px-4 py-2.5 text-[13px] text-muted">
        Still <span className="font-semibold text-ink">{dayLabel}</span> — your day ends at {endsAtLabel}.
      </p>
    );
  }

  if (!canEnd) return null;

  return (
    <div className="glass flex flex-col gap-2 px-4 py-2.5">
      {asking ? (
        <>
          <p className="text-[13px] text-ink">
            End <span className="font-semibold">{dayLabel}</span>? Anything you log after this goes on {nextLabel}.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => run(endMyDay)}
              className="btn-primary px-4 text-xs"
            >
              {pending ? "Ending…" : "End day"}
            </button>
            <button type="button" disabled={pending} onClick={() => setAsking(false)} className="btn-secondary px-4 text-xs">
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-[13px] text-muted">
            {stillPrevious ? (
              <>
                Still <span className="font-semibold text-ink">{dayLabel}</span> · ends by {endsAtLabel}
              </>
            ) : (
              <>Done for {dayLabel}?</>
            )}
          </p>
          <button type="button" onClick={() => setAsking(true)} className="btn-secondary shrink-0 px-3 text-xs">
            End my day
          </button>
        </div>
      )}
      {msg && !msg.ok ? (
        <p role="alert" className="text-xs text-ember-text">
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
