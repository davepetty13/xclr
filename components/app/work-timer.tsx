"use client";

import { useEffect, useState } from "react";
import { Chevron, Ring, RowText } from "@/components/app/ui";
import { useScreenOn } from "@/components/app/clock-hooks";
import type { LogExercise } from "@/components/app/log-session";
import { mmss } from "@/lib/look";

// Countdown for anything in minutes (a walk, mobility). Runs on the clock like
// the rest timer, so it stays right with the phone locked.
export type Work = {
  row: string; // exercise row and set it is for
  set: number;
  len: number; // seconds
  end: number; // when it runs out (ms)
  pausedLeft: number | null; // seconds left while paused
  at: number; // when it was started (ms)
  ex: LogExercise; // as it was, in case the list changes meanwhile
  home: boolean;
};

const leftOf = (w: Work) => (w.pausedLeft != null ? w.pausedLeft : Math.max(0, Math.ceil((w.end - Date.now()) / 1000)));
const totalMin = (w: Work) => Math.round((w.len / 60) * 100) / 100;
// Full minutes only, unless it ran to the end.
export const minutesDone = (w: Work) => (leftOf(w) === 0 ? totalMin(w) : Math.floor((w.len - leftOf(w)) / 60));

function useLeft(work: Work) {
  const [left, setLeft] = useState(() => leftOf(work));
  useEffect(() => {
    setLeft(leftOf(work));
    if (work.pausedLeft != null) return;
    const t = setInterval(() => setLeft(leftOf(work)), 250);
    return () => clearInterval(t);
  }, [work]);
  return left;
}

// On the list and the finish screen: the way back to a timer that is on. When
// its exercise is no longer listed (Train at home, a swap) it is settled here.
export function TimerRow({ work, onOpen, onLog, onCancel }: { work: Work; onOpen: (() => void) | null; onLog: (minutes: number) => void; onCancel: () => void }) {
  const left = useLeft(work);
  const did = minutesDone(work);
  const state = left === 0 ? `Time's up · ${totalMin(work)} min, not logged yet` : `${mmss(left)} left${work.pausedLeft != null ? " · paused" : ""}`;
  if (onOpen)
    return (
      <button type="button" onClick={onOpen} className="row tnum">
        <RowText title={`Timer: ${work.ex.name}`} hint={state} />
        <span className="text-muted">
          <Chevron />
        </span>
      </button>
    );
  return (
    <div className="flex flex-col gap-2 border-y border-hairline py-3">
      <p className="text-base font-semibold text-ink">Timer: {work.ex.name}</p>
      <p className="tnum text-xs text-muted">{state}</p>
      <div className="flex gap-2">
        {did > 0 ? (
          <button type="button" className="btn-secondary tnum flex-1" onClick={() => onLog(did)}>
            Log {did} min
          </button>
        ) : null}
        <button type="button" className="btn-secondary flex-1" onClick={onCancel}>
          Cancel it
        </button>
      </div>
    </div>
  );
}

export function WorkTimer({ work, setWork, onLog, onCancel, focusTop }: { work: Work; setWork: (w: Work) => void; onLog: (minutes: number) => void; onCancel: () => void; focusTop: () => void }) {
  const paused = work.pausedLeft != null;
  const left = useLeft(work);
  const up = left === 0;
  useScreenOn(!paused && !up);
  // Pause and +1 go away at zero: don't leave the focus nowhere.
  useEffect(() => {
    if (up && document.activeElement === document.body) focusTop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up]);

  const total = totalMin(work);
  const did = minutesDone(work);
  const min = (n: number) => `${n} min`;
  return (
    <div role="group" aria-label="Timer" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p role="timer" aria-live="off" className={`tnum font-display font-bold tracking-[-0.02em] text-ink ${mmss(left).length > 4 ? "text-3xl min-[380px]:text-hero" : "text-hero"}`}>
            {mmss(left)}
          </p>
          <p className="text-base text-muted">{up ? "Time's up" : paused ? `Paused · ${min(total)} total` : `left of ${min(total)}`}</p>
        </div>
        <Ring arcs={[{ pct: up ? 1 : 1 - left / work.len, color: up ? "green" : "amber" }]} label={up ? "Time's up" : `${did} of ${total} minutes done`}>
          {did}/{Math.ceil(total)}
        </Ring>
      </div>
      <p className="sr-only" aria-live="polite">
        {up ? `Time's up. ${min(total)} done.` : ""}
      </p>
      {up ? null : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setWork(paused ? { ...work, end: Date.now() + left * 1000, pausedLeft: null } : { ...work, pausedLeft: left })}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            type="button"
            aria-label="+1 min, one minute more"
            className="btn-secondary"
            onClick={() => setWork({ ...work, len: work.len + 60, end: work.end + 60_000, pausedLeft: paused ? left + 60 : null })}
          >
            +1 min
          </button>
        </div>
      )}
      <button type="button" className="btn-primary btn-lg tnum w-full" onClick={() => (did > 0 ? onLog(did) : onCancel())}>
        {up ? `Log ${min(total)}` : did > 0 ? `Stop and log ${min(did)}` : "Stop, log nothing"}
      </button>
      {did > 0 ? (
        <button type="button" className="btn-text self-center text-sm" onClick={onCancel}>
          {up ? "Don't log it" : "Cancel the timer"}
        </button>
      ) : null}
      {up ? null : <p className="text-center text-xs text-muted">It beeps when time is up while Xclr is open. With the phone locked it can&apos;t beep, but the time stays right.</p>}
    </div>
  );
}
