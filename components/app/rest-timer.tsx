"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Switch } from "@/components/app/switch";
import { mmss } from "@/lib/look";

// Rest between sets. Runs on the clock, not on ticks, so it stays right when
// the phone sleeps or you leave the page. −15/+15 change this rest only.
export type Rest = {
  row: string; // exercise row it belongs to
  set: number; // the set just logged
  len: number; // seconds
  end: number; // when it runs out (ms)
  pausedLeft: number | null; // seconds left while paused
};

export function RestTimer({
  rest,
  setRest,
  nextLabel,
  nextLine,
  readyLabel,
  onReady,
  undoLabel,
  onUndo,
  auto,
  onAuto,
  defaultSeconds,
}: {
  rest: Rest;
  setRest: (r: Rest | null) => void;
  nextLabel: string;
  nextLine: string;
  readyLabel: string;
  onReady: () => void;
  undoLabel: string;
  onUndo: () => void;
  auto: boolean;
  onAuto: (on: boolean) => void;
  defaultSeconds: number;
}) {
  const leftNow = () => (rest.pausedLeft != null ? rest.pausedLeft : Math.max(0, Math.ceil((rest.end - Date.now()) / 1000)));
  const [left, setLeft] = useState(leftNow);
  useEffect(() => {
    setLeft(leftNow());
    if (rest.pausedLeft != null) return;
    const t = setInterval(() => setLeft(leftNow()), 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rest]);

  // Keep the screen on while resting, where the phone allows it.
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  useEffect(() => {
    let gone = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock?.request("screen").then(
        (l) => {
          if (gone) void l.release().catch(() => {});
          else lock.current = l;
        },
        () => {}
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", ask);
      void lock.current?.release().catch(() => {});
    };
  }, []);

  const paused = rest.pausedLeft != null;
  const up = left === 0;
  const change = (d: number) => {
    const l = Math.max(0, left + d);
    const len = Math.max(15, rest.len + d);
    setRest(paused ? { ...rest, len, pausedLeft: l } : { ...rest, len, end: Date.now() + l * 1000 });
  };
  const R = 129;
  const C = 2 * Math.PI * R;
  return (
    <>
      <div className="relative mx-auto aspect-square w-full max-w-[272px]">
        <svg viewBox="0 0 272 272" className="h-full w-full" aria-hidden="true">
          <g fill="none" strokeWidth="12" transform="rotate(-90 136 136)">
            <circle cx="136" cy="136" r={R} stroke="var(--track)" />
            <circle
              cx="136"
              cy="136"
              r={R}
              stroke="var(--green)"
              strokeLinecap="round"
              strokeDasharray={`${(Math.min(1, up ? 1 : left / rest.len) * C).toFixed(1)} ${C.toFixed(1)}`}
            />
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <p className="text-sm text-muted">{paused ? "Paused" : "Rest"}</p>
          <p role="timer" aria-live="off" className="tnum font-display text-hero font-bold tracking-[-0.02em] text-ink">
            {mmss(left)}
          </p>
          <p className="tnum text-sm text-muted">{up ? "Rest is up" : `of ${mmss(rest.len)}`}</p>
        </div>
        <p className="sr-only" aria-live="polite">
          {up ? "Rest is up." : ""}
        </p>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => change(-15)} aria-label="15 seconds less" className="btn-secondary flex-1 !px-1">
          −15 s
        </button>
        <button
          type="button"
          disabled={up}
          onClick={() => setRest(paused ? { ...rest, end: Date.now() + left * 1000, pausedLeft: null } : { ...rest, pausedLeft: left })}
          className="btn-secondary flex-1 !px-1"
        >
          {paused ? "Resume" : "Pause"}
        </button>
        <button type="button" onClick={() => change(15)} aria-label="15 seconds more" className="btn-secondary flex-1 !px-1">
          +15 s
        </button>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
        <div className="min-w-0">
          <p className="text-xs text-muted">{nextLabel}</p>
          <p className="tnum font-display text-xl font-bold tracking-[-0.01em] text-ink">{nextLine || "Same again"}</p>
        </div>
        <button type="button" onClick={onUndo} className="btn-secondary shrink-0">
          {undoLabel}
        </button>
      </div>
      <button type="button" onClick={onReady} className="btn-primary btn-lg w-full">
        {readyLabel}
      </button>
      <div className="flex min-h-[56px] items-center justify-between gap-3 border-t border-hairline pt-2">
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink">Start after every set</p>
          <p className="tnum text-xs text-muted">
            Default rest {mmss(defaultSeconds)} ·{" "}
            <Link href="/profile/rest" className="inline-flex min-h-[44px] items-center font-semibold text-green">
              Change
            </Link>
          </p>
        </div>
        <Switch on={auto} label="Start the rest timer after every set" onChange={onAuto} />
      </div>
    </>
  );
}
