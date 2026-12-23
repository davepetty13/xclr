"use client";

// The 3D exercise figure (v3.22). three.js loads only when a demo opens (its
// own chunk, ~150 KB gzipped, cached after). The figure is posed every frame
// from lib/motion3d — no video, no images, no network beyond that one script.

import { useEffect, useRef, useState } from "react";
import { frameAt, framing, isQuick, solveKey, type Move3D, type Phase } from "@/lib/motion3d/solve";
import { buildRig, type Rig } from "@/lib/motion3d/scene";

export type CamView = "front" | "angle" | "side" | "back";
const YAW: Record<CamView, number> = { front: 0, angle: 0.7, side: Math.PI / 2, back: Math.PI };

// Can this phone draw 3D? Checked once, and the test context is released.
let glCache: boolean | null = null;
export function webglOk(): boolean {
  if (glCache != null) return glCache;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    glCache = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    glCache = false;
  }
  return glCache;
}

// The figure for one move. `paused` freezes it; `clockKey` restarts the clock
// (follow-along: a new set). onPhase fires when the phase or rep changes.
export function Exercise3D({
  move,
  paused = false,
  clockKey = 0,
  onPhase,
  onUnavailable,
  showHud = true,
  initialView,
  keepClock = false,
}: {
  move: Move3D;
  paused?: boolean;
  clockKey?: number;
  onPhase?: (phase: Phase, rep: number) => void;
  onUnavailable?: () => void;
  showHud?: boolean;
  initialView?: CamView;
  keepClock?: boolean; // follow-along: keep time (and count reps) even when motion is reduced
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<CamView | null>(initialView ?? move.view);
  const [ready, setReady] = useState(false);
  const [hud, setHud] = useState<{ label: string; cue: string; rep: number; idx: number } | null>(null);
  // "Slow": half speed, to study the move.
  const [slow, setSlow] = useState(false);
  const speedRef = useRef(1);
  speedRef.current = slow ? 0.5 : 1;
  const [reduced, setReduced] = useState(false);
  const [playAnyway, setPlayAnyway] = useState(false);
  const state = useRef({ yaw: YAW[initialView ?? move.view], target: YAW[initialView ?? move.view], elapsed: 0, last: 0, visible: true });
  const pausedRef = useRef(paused);
  const reducedRef = useRef(false);
  reducedRef.current = reduced && !playAnyway;
  pausedRef.current = paused || (!keepClock && reduced && !playAnyway);
  const sigReset = useRef(false);
  const onPhaseRef = useRef(onPhase);
  onPhaseRef.current = onPhase;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  useEffect(() => {
    state.current.elapsed = 0;
    sigReset.current = true; // the first phase of a new set reports again
  }, [clockKey, move.key]);

  useEffect(() => {
    if (view) state.current.target = YAW[view];
  }, [view]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!canvas || !box) return;
    if (!webglOk()) {
      onUnavailable?.();
      return;
    }
    let disposed = false;
    let raf = 0;
    let rig: Rig | null = null;
    let lastSig = "";
    let io: IntersectionObserver | null = null;
    let ro: ResizeObserver | null = null;
    let dragging = false;
    let lastX = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      setView(null); // a dragged angle isn't one of the presets
      lastX = e.clientX;
      canvas.setPointerCapture?.(e.pointerId);
    };
    const moveP = (e: PointerEvent) => {
      if (!dragging) return;
      state.current.target -= (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const up = () => (dragging = false);

    import("three")
      .then((T) => {
        if (disposed) return;
        try {
          rig = buildRig(T, canvas, move);
        } catch {
          onUnavailable?.();
          return;
        }
        const r = rig;
        const size = () => {
          const w = canvas.clientWidth || 320;
          const h = canvas.clientHeight || 240;
          r.renderer.setSize(w, h, false);
          r.camera.aspect = w / h;
          r.camera.updateProjectionMatrix();
        };
        size();
        ro = new ResizeObserver(size);
        ro.observe(canvas);
        if (typeof IntersectionObserver !== "undefined") {
          io = new IntersectionObserver((es) => (state.current.visible = es.some((x) => x.isIntersecting)), { threshold: 0.05 });
          io.observe(box);
        }
        canvas.addEventListener("pointerdown", down);
        canvas.addEventListener("pointermove", moveP);
        canvas.addEventListener("pointerup", up);
        canvas.addEventListener("pointercancel", up);
        const { look, dist } = framing(move);
        state.current.last = performance.now();
        // A still frame for reduced motion: the middle of the first phase's move.
        const firstMove = move.tempo.findIndex((p, i) => p.to !== (i === 0 ? move.tempo[move.tempo.length - 1]?.to : move.tempo[i - 1].to));
        const stillMs = move.tempo.slice(0, Math.max(0, firstMove)).reduce((s, p) => s + p.ms, 0) + (move.tempo[Math.max(0, firstMove)]?.ms ?? 0) * 0.99;
        const tick = (now: number) => {
          raf = requestAnimationFrame(tick);
          const st = state.current;
          const dt = Math.min(100, now - st.last);
          st.last = now;
          if (!st.visible) return;
          if (!pausedRef.current) st.elapsed += dt * speedRef.current;
          // Reduced motion (until Play): a still from the middle of the move.
          // The clock drives phases/reps; reduced motion only freezes what's drawn.
          const f = frameAt(move, st.elapsed);
          r.pose(solveKey(reducedRef.current ? frameAt(move, stillMs).key : f.key));
          st.yaw += (st.target - st.yaw) * 0.12;
          r.camera.position.set(look[0] + Math.sin(st.yaw) * dist, look[1] + 0.4, look[2] + Math.cos(st.yaw) * dist);
          r.camera.lookAt(look[0], look[1], look[2]);
          r.renderer.render(r.scene, r.camera);
          if (sigReset.current) {
            sigReset.current = false;
            lastSig = "";
          }
          const sig = `${f.phaseIdx}:${f.rep}`;
          if (sig !== lastSig) {
            lastSig = sig;
            setHud({ label: f.phase.label, cue: f.phase.cue, rep: f.rep, idx: f.phaseIdx });
            onPhaseRef.current?.(f.phase, f.rep);
          }
        };
        raf = requestAnimationFrame(tick);
        setReady(true);
      })
      .catch(() => onUnavailable?.());

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", moveP);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      rig?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [move]);

  const stopped = paused || (reduced && !playAnyway);
  return (
    <div className="flex flex-col gap-2">
      <div
        ref={boxRef}
        className="relative overflow-hidden rounded-tile"
        style={{ background: "radial-gradient(70% 70% at 50% 35%, var(--card) 0, var(--figure-stage) 100%)" }}
      >
        <canvas
          key={move.key}
          ref={canvasRef}
          className="block aspect-[4/3] w-full touch-pan-y"
          role="img"
          aria-label={`${move.name}, 3D demo. Drag sideways to turn it.`}
        />
        {!ready ? <p className="absolute inset-0 grid place-items-center text-xs font-semibold text-muted">Loading the figure…</p> : null}
        {showHud && hud ? (
          <div className="pointer-events-none absolute left-3 top-2.5 font-display text-xl font-extrabold tracking-[-0.01em] text-ink" aria-hidden="true">
            {hud.label}
          </div>
        ) : null}
        {reduced && !playAnyway ? (
          <button
            type="button"
            onClick={() => setPlayAnyway(true)}
            className="absolute bottom-2 right-2 min-h-[44px] rounded-control bg-card px-3 text-xs font-bold text-ink shadow-card"
          >
            <span aria-hidden="true">▶ </span>Play move
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Turn the figure">
        {(["front", "angle", "side", "back"] as CamView[]).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            aria-label={v === "angle" ? "Three-quarter view" : undefined}
            onClick={() => setView(v)}
            className={`min-h-[44px] rounded-control px-3 text-[13px] font-bold ${view === v ? "bg-ink text-paper" : "bg-segment text-ink"}`}
          >
            {v === "front" ? "Front" : v === "angle" ? "¾" : v === "side" ? "Side" : "Back"}
          </button>
        ))}
        {showHud ? (
          <button
            type="button"
            aria-pressed={slow}
            onClick={() => setSlow((x) => !x)}
            className={`ml-auto min-h-[44px] rounded-control px-3 text-[13px] font-bold ${slow ? "bg-ink text-paper" : "bg-segment text-ink"}`}
          >
            Slow
          </button>
        ) : null}
      </div>
      {showHud ? (
        <>
          {/* All the steps stay still; the one happening now is highlighted. */}
          <PhaseSteps move={move} current={stopped ? -1 : (hud?.idx ?? -1)} />
        </>
      ) : null}
    </div>
  );
}

// One rep as a fixed list of steps. The step happening now is highlighted, so
// nothing jumps around while you read. Repeated cues (holds that say the same
// thing) are listed once.
export function PhaseSteps({ move, current, compact = false }: { move: Move3D; current: number; compact?: boolean }) {
  const steps = move.tempo
    .map((p, i) => ({ p, i }))
    .filter(({ p }, k, a) => a.findIndex((x) => x.p.cue === p.cue) === k);
  // Quick moves (high knees, flutter kicks) change step twice a second: keep the list still.
  const curCue = current >= 0 && !isQuick(move) ? move.tempo[current]?.cue : null;
  return (
    <ol className={`flex flex-col ${compact ? "gap-1" : "gap-1.5"}`} aria-label="One rep, step by step">
      {steps.map(({ p, i }) => {
        const on = curCue === p.cue;
        return (
          <li
            key={i}
            aria-current={on ? "step" : undefined}
            className={`grid grid-cols-[76px_1fr] gap-2 rounded-[10px] px-2.5 ${compact ? "py-1.5" : "py-2"} text-[13px] leading-snug transition-colors duration-200 ${
              on ? "bg-green-soft text-ink" : "text-muted"
            }`}
          >
            <span className={`font-display text-xs font-extrabold tracking-[0.02em] ${on ? "text-green" : "text-muted"}`}>{p.label}</span>
            <span className={on ? "font-semibold" : ""}>{p.cue}</span>
          </li>
        );
      })}
    </ol>
  );
}
