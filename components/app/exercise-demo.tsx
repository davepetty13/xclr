"use client";

// "▶ Watch how" (a YouTube search in a new tab) + "Show move": a code-drawn
// animated figure for exercises the motion library knows. No video files, no
// AI, no network: lib/motion draws every frame from a few joint angles.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { matchMotion, watchHowUrl } from "@/lib/motion/match";
import { poseToSvg, stillTime, viewBoxOf, type MotionDef } from "@/lib/motion/rig";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

// The animated figure. Animates only while on screen, not paused, and when
// the viewer hasn't asked for reduced motion (then: a still mid-move frame).
export function ExerciseDemo({ motion }: { motion: MotionDef }) {
  const gRef = useRef<SVGGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const prefersReduced = usePrefersReducedMotion();
  // Phones with "Reduce Motion" on (or Low Power Mode on some) start on a
  // still frame; a tap on Play still plays it — the person asked for it.
  const [playAnyway, setPlayAnyway] = useState(false);
  const reduced = prefersReduced && !playAnyway;
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const still = useMemo(() => poseToSvg(motion, stillTime(motion)), [motion]);
  const viewBox = useMemo(() => viewBoxOf(motion), [motion]);
  const dur = motion.dur ?? 2800;
  const view = motion.view === "front" ? "front view" : "side view";

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const g = gRef.current;
    if (!g) return;
    if (reduced || paused || !visible) {
      if (reduced) g.innerHTML = still;
      return;
    }
    let raf = 0;
    let last = -1;
    const start = performance.now() - stillTime(motion) * dur;
    const tick = (now: number) => {
      // ~30 fps is plenty for a demo and halves the work
      const frame = Math.floor(now / 33);
      if (frame !== last) {
        last = frame;
        g.innerHTML = poseToSvg(motion, ((now - start) % dur) / dur);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [motion, dur, reduced, paused, visible, still]);

  return (
    <div
      ref={boxRef}
      className="relative overflow-hidden rounded-tile"
      style={{ background: "radial-gradient(70% 70% at 50% 35%, var(--card) 0, var(--figure-stage) 100%)" }}
    >
      <svg
        viewBox={viewBox}
        className="block aspect-[5/4] w-full"
        role="img"
        aria-label={`${motion.name}, animated demo, ${view}`}
      >
        <g ref={gRef} dangerouslySetInnerHTML={{ __html: still }} />
      </svg>
      <span className="mark mark-green absolute left-2.5 top-2.5">Drawn by the app · no video</span>
      {reduced ? (
        <button
          type="button"
          onClick={() => {
            setPlayAnyway(true);
            setPaused(false);
          }}
          className="absolute bottom-2 right-2 min-h-[40px] min-w-[40px] rounded-control bg-card px-3 text-xs font-bold text-ink shadow-card"
        >
          ▶ Play move
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="absolute bottom-2 right-2 min-h-[40px] min-w-[40px] rounded-control bg-card px-3 text-xs font-bold text-ink shadow-card"
        >
          {paused ? "Play" : "Pause"}
        </button>
      )}
    </div>
  );
}

// The row under an exercise name: Watch how (always) + Show move (if known).
// Collapsed by default so a list of cards never animates all at once.
export function ExerciseHelp({ name }: { name: string }) {
  const motion = useMemo(() => matchMotion(name), [name]);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        <a
          href={watchHowUrl(name)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-control-border bg-card px-3 text-[13px] font-semibold text-ink"
        >
          <span aria-hidden="true">▶</span> Watch how
          <span className="sr-only">(opens YouTube in a new tab)</span>
        </a>
        {motion ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex min-h-[40px] items-center rounded-control border border-control-border bg-card px-3 text-[13px] font-semibold text-ink"
          >
            {open ? "Hide move" : "Show move"}
          </button>
        ) : null}
      </div>
      {motion && open ? (
        <div id={panelId} className="flex flex-col gap-2">
          <ExerciseDemo motion={motion} />
          {motion.key !== normalizeKey(name) && motion.name.toLowerCase() !== name.toLowerCase() ? (
            <p className="text-[11px] text-muted">Shown: {motion.name}</p>
          ) : null}
          <ul className="flex flex-wrap gap-1.5" aria-label="Form cues">
            {motion.cues.map((c) => (
              <li key={c} className="inline-flex min-h-[34px] items-center rounded-[8px] bg-segment px-2.5 text-xs font-semibold text-ink">
                {c}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

const normalizeKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
