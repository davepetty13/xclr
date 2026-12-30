"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { undoEndMyDay } from "@/app/(app)/day-actions";
import { wrapUpDay } from "@/app/(app)/chat/day-actions";

// Today, under the greeting: the "My day ends" state.
//  - Past midnight and the day is still open → "Still Saturday".
//  - Tap mode, from 6 PM → "End my day" (asks once, inline).
//  - Just ended by a tap → "Saturday ended at 1:42 AM · Undo".
export function DayEndBar({
  mode,
  date,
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
  date: string; // the day a tap ends, YYYY-MM-DD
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

  // The button tapped is swapped out, so focus moves to the one that took its place.
  const yes = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (asking) moved.current = true;
    if (moved.current) (asking ? yes : first).current?.focus({ preventScroll: true });
  }, [asking]);

  // Ends the day, then shows its summary in Coach.
  const end = () =>
    start(async () => {
      try {
        const r = await wrapUpDay({ action: "end", date });
        setAsking(false);
        if (r.ok) return router.push("/chat");
        setMsg({ ok: false, text: r.error });
        if (r.ended || r.stale) router.refresh();
      } catch {
        setMsg({ ok: false, text: "That didn't go through. Check your connection and try again." });
      }
    });

  const run = (fn: typeof undoEndMyDay) =>
    start(async () => {
      const r = await fn();
      setAsking(false);
      // On success the refreshed page shows the new state (e.g. "… · Undo").
      setMsg(r.ok ? null : { ok: false, text: r.error });
      if (r.ok) router.refresh();
    });

  if (canUndo && endedAtLabel) {
    return (
      <div className="panel flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <p className="min-w-0 text-sm text-muted">
          {prevLabel} ended at {endedAtLabel}. New food goes on today.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(undoEndMyDay)}
          className="btn-secondary shrink-0 !px-4 text-sm"
        >
          {pending ? "Undoing…" : "Undo"}
        </button>
        {msg && !msg.ok ? (
          <p role="alert" className="w-full text-sm text-ember-text">
            {msg.text}
          </p>
        ) : null}
      </div>
    );
  }

  if (mode === "time") {
    if (!stillPrevious) return null;
    return (
      <p className="text-sm text-muted">
        Still <span className="font-semibold text-ink">{dayLabel}</span>, your day ends at {endsAtLabel}.
      </p>
    );
  }

  if (!canEnd) return null;

  return (
    <div className="panel flex flex-col gap-2 px-4 py-3">
      {asking ? (
        <>
          <p className="text-sm text-ink">
            End <span className="font-semibold">{dayLabel}</span>? You&apos;ll get your day summary. Anything you log after this goes on {nextLabel}.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              ref={yes}
              type="button"
              disabled={pending}
              onClick={end}
              className="btn-primary text-sm"
            >
              {pending ? "Ending…" : "End my day"}
            </button>
            <button type="button" disabled={pending} onClick={() => setAsking(false)} className="btn-secondary text-sm">
              Not yet
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-muted">
            {stillPrevious ? (
              <>
                Still <span className="font-semibold text-ink">{dayLabel}</span> · ends by {endsAtLabel}
              </>
            ) : (
              <>Done for {dayLabel}?</>
            )}
          </p>
          <button ref={first} type="button" onClick={() => setAsking(true)} className="btn-secondary shrink-0 !px-4 text-sm">
            End my day
          </button>
        </div>
      )}
      {msg && !msg.ok ? (
        <p role="alert" className="text-sm text-ember-text">
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
