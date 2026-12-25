"use client";

// "Video search" (YouTube in a new tab) + "Show move": a code-drawn
// animated figure for exercises the motion library knows. No video files, no
// AI, no network: lib/motion draws every frame from a few joint angles.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { matchMotion, watchHowUrl } from "@/lib/motion/match";
import { matchMove3D } from "@/lib/motion3d/moves";
import type { Move3D } from "@/lib/motion3d/solve";
import { Exercise3D, webglOk } from "@/components/app/exercise-3d";
import { primeAudio } from "@/lib/beep";
import { FollowAlong, type FollowResult, type FollowTarget } from "@/components/app/follow-along";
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
      style={{ background: "radial-gradient(70% 70% at 50% 35%, var(--figure-stage-top) 0, var(--figure-stage) 100%)" }}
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
          className="absolute bottom-2 right-2 min-h-[44px] min-w-[44px] rounded-control bg-card px-3 text-xs font-bold text-ink "
        >
          <span aria-hidden="true">▶ </span>Play move
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="absolute bottom-2 right-2 min-h-[44px] min-w-[44px] rounded-control bg-card px-3 text-xs font-bold text-ink "
        >
          {paused ? "Play" : "Pause"}
        </button>
      )}
    </div>
  );
}

// Three equal buttons under the set: Follow along (3D moves, this set), Show
// move (if known) and Video (always). The move opens below, one at a time. 3D
// when the move has one (and the phone can draw it); otherwise the flat figure.
export function ExerciseHelp({
  name,
  follow,
}: {
  name: string;
  follow?: { target: FollowTarget | null; restSeconds: number; onSave: (r: FollowResult, setIndex: number) => void } | null;
}) {
  const motion = useMemo(() => matchMotion(name), [name]);
  const match3d = useMemo(() => matchMove3D(name), [name]);
  const move3d = match3d?.move ?? null;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"watch" | "how">("watch");
  const [following, setFollowing] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const followBtn = useRef<HTMLButtonElement>(null);
  const showBtn = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const use3d = !!move3d && !no3d;
  // Follow along only for an exact match, on a phone that can draw 3D.
  const [gl, setGl] = useState(false);
  useEffect(() => setGl(webglOk()), []);
  const canFollow = use3d && gl && !!match3d?.exact && !!follow?.target;
  const canShow = use3d || !!motion;
  const shownName = use3d ? move3d!.name : motion?.name;
  const differs = !!shownName && shownName.toLowerCase() !== name.toLowerCase() && (use3d ? !move3d!.aliases.includes(name.toLowerCase().trim()) : motion!.key !== normalizeKey(name));
  // The move opens under the buttons, which can be low on the screen: bring it up.
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [open]);
  const closeFollow = useCallback(() => {
    setFollowing(false);
    setTimeout(() => (followBtn.current ?? showBtn.current)?.focus(), 0);
  }, []);
  // Every set logged (no target left) → the follow-along closes itself.
  useEffect(() => {
    if (following && !follow?.target) closeFollow();
  }, [following, follow?.target, closeFollow]);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {canFollow ? (
          <button
            ref={followBtn}
            type="button"
            onClick={() => {
              primeAudio();
              setOpen(false); // one 3D figure at a time
              setFollowing(true);
            }}
            className={HELP_BTN}
          >
            Follow along
          </button>
        ) : null}
        {canShow ? (
          <button ref={showBtn} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)} className={HELP_BTN}>
            {open ? "Hide move" : "Show move"}
          </button>
        ) : null}
        <a href={watchHowUrl(name)} target="_blank" rel="noopener noreferrer" className={HELP_BTN}>
          Video
          <span className="sr-only"> search for {name} (opens YouTube in a new tab)</span>
        </a>
      </div>
      {canShow && open ? (
        <div id={panelId} ref={panelRef} className="flex scroll-mt-[calc(12px+env(safe-area-inset-top))] flex-col gap-2">
          {use3d ? (
            <>
              <div role="group" aria-label="Move view" className="seg">
                {(["watch", "how"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {t === "watch" ? "Watch" : "How to"}
                  </button>
                ))}
              </div>
              {tab === "watch" ? (
                <Exercise3D move={move3d!} onUnavailable={() => setNo3d(true)} />
              ) : (
                <HowTo move={move3d!} />
              )}
            </>
          ) : motion ? (
            <>
              <ExerciseDemo motion={motion} />
              <ul className="flex flex-wrap gap-1.5" aria-label="Form cues">
                {motion.cues.map((c) => (
                  <li key={c} className="inline-flex min-h-[44px] items-center rounded-control bg-segment px-2.5 text-xs font-semibold text-ink">
                    {c}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {differs ? <p className="text-xs text-muted">Shown: {shownName}</p> : null}
        </div>
      ) : null}
      {following && canFollow && move3d && follow?.target ? (
        <FollowAlong move={move3d} target={follow.target} restSeconds={follow.restSeconds} onSave={follow.onSave} onClose={closeFollow} onUnavailable={() => setNo3d(true)} />
      ) : null}
    </div>
  );
}

const HELP_BTN = "btn-secondary min-w-0 flex-1 whitespace-nowrap !px-1 text-sm max-[350px]:text-xs";

// "How to": set up → one rep, phase by phase → stop and fix if → breathing.
function HowTo({ move }: { move: Move3D }) {
  const id = useId();
  const phases = move.loop ? move.tempo : move.tempo.filter((p, i, a) => a.findIndex((x) => x.cue === p.cue) === i);
  return (
    <div className="flex flex-col gap-3 rounded-tile bg-segment px-3.5 py-3">
      <section aria-labelledby={`${id}-ht-setup`}>
        <h4 id={`${id}-ht-setup`} className="text-xs font-bold text-muted">
          Set up
        </h4>
        <ol className="mt-1 flex list-decimal flex-col gap-1 pl-5 text-xs text-ink">
          {move.setup.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
      </section>
      <section aria-labelledby={`${id}-ht-rep`}>
        <h4 id={`${id}-ht-rep`} className="text-xs font-bold text-muted">
          {move.loop ? "How" : "One rep"}
        </h4>
        <ol className="mt-1 flex flex-col gap-1.5 text-xs text-ink">
          {phases.map((p, i) => (
            <li key={`${p.label}-${i}`} className="grid grid-cols-[84px_1fr] gap-2">
              <span className="font-display text-xs font-extrabold tracking-[0.02em] text-ink">
                {p.label}
                {!move.loop ? <span className="block text-xs font-semibold text-muted">{(p.ms / 1000).toFixed(p.ms % 1000 ? 1 : 0)} s</span> : null}
              </span>
              <span>{p.cue}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby={`${id}-ht-fix`}>
        <h4 id={`${id}-ht-fix`} className="text-xs font-bold text-muted">
          Stop and fix if
        </h4>
        <ul className="mt-1 flex flex-col gap-1 text-xs text-ink">
          {move.mistakes.map((x) => (
            <li key={x}>
              <span aria-hidden="true">✕ </span>
              {x}
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs text-ink">
        <span className="font-bold">Breathing: </span>
        {move.breathe}
      </p>
    </div>
  );
}

const normalizeKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
