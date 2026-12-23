"use client";

// Follow along (v3.22): do the set WITH the 3D figure. It moves at the coach's
// tempo, says what to do now, counts reps (or time), beeps/vibrates on each
// phase so you can look away, then logs the set and runs the rest timer.
// Nothing is saved until you tap Save set — the numbers are yours to change.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { isQuick, type Move3D, type Phase } from "@/lib/motion3d/solve";
import { Exercise3D, PhaseSteps } from "@/components/app/exercise-3d";

export type FollowTarget = {
  name: string;
  setIndex: number; // 0-based set this follow-along fills (the next empty one)
  sets: number;
  repScheme: string | null;
  plannedLoad: number | null;
  unit: string; // "kg", "kg/side", "min"…
  timedLoad: boolean; // the load is minutes (walks, runs)
};
export type FollowResult = { reps: string; load: string; rpe: string };

// What one set is: a rep count, or seconds. "8-10" → 10, "3x8-10" → 10,
// "10-12 each side" → 12 (per side), "30s" / "30-45s" → 30, "1 min" → 60, "40 m" → no count.
export function parseTarget(
  scheme: string | null,
  timedLoad: boolean,
  planned: number | null,
  move: Move3D
): { reps: number | null; secs: number | null; perSide: boolean } {
  const raw = (scheme ?? "").toLowerCase().trim();
  const perSide = !!move.oneSided && /(each|per|\/)\s*(side|leg|arm)/.test(raw);
  if (timedLoad) return { reps: null, secs: planned != null && planned > 0 ? Math.round(planned * 60) : null, perSide: false };
  const s = raw.replace(/^\d+\s*[x×]\s*/, ""); // "3x8-10" → "8-10"
  const sec =
    s.match(/^(\d+)\s*(?:s|sec|secs|seconds)?\s*(?:[-–]|to)\s*\d+\s*(?:s|sec|secs|seconds)\b/) ?? s.match(/^(\d+)\s*(?:s|sec|secs|seconds)\b/);
  const min = s.match(/^(\d+)\s*(?:min|mins|minutes)?\s*(?:(?:[-–]|to)\s*\d+\s*)?(?:min|mins|minutes)\b/);
  if (sec) return { reps: null, secs: Number(sec[1]), perSide };
  if (min) return { reps: null, secs: Number(min[1]) * 60, perSide };
  // Walking, running, carries: distance or time, never a rep count ("40 m").
  if (move.loop || /\d\s*(?:m|meters?|metres?|km|steps?|ft|feet)\b/.test(s)) return { reps: null, secs: null, perSide };
  const nums = (s.match(/\d+/g) ?? []).map(Number).filter((n) => n > 0 && n <= 100);
  if (nums.length) return { reps: Math.max(...nums.slice(0, 2)), secs: null, perSide };
  return { reps: null, secs: null, perSide }; // "AMRAP" / holds with no time: count until Done set
}

// One AudioContext, started from a tap (iPhone only allows sound that way).
let audioCtx: AudioContext | null = null;
export function primeAudio() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    void audioCtx.resume();
  } catch {
    /* no sound on this device */
  }
}

const FEEL: { label: string; rpe: string }[] = [
  { label: "Easy", rpe: "6" },
  { label: "Good", rpe: "7" },
  { label: "Hard", rpe: "8" },
  { label: "Max", rpe: "10" },
];
const PREF_KEY = "xclr-follow-sound";
const REST_KEY = "xclr-follow-rest";
const readPref = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const writePref = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
};
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, "0")}`;

type Stage = "ready" | "go" | "done" | "rest";

export function FollowAlong({
  move,
  target,
  onSave,
  onClose,
  onUnavailable,
}: {
  move: Move3D;
  target: FollowTarget;
  onSave: (r: FollowResult, setIndex: number) => void; // fills that set in the logger
  onClose: () => void;
  onUnavailable?: () => void; // the 3D figure can't run here → close and fall back
}) {
  const titleId = useId();
  const repsId = useId();
  const feelId = useId();
  const [stage, setStage] = useState<Stage>("ready");
  const [count, setCount] = useState(3);
  const [paused, setPaused] = useState(false);
  const [clockKey, setClockKey] = useState(0);
  const [reps, setReps] = useState(0); // completed animation cycles
  const [secs, setSecs] = useState(0);
  const [sound, setSound] = useState(() => readPref(PREF_KEY, "on") === "on");
  const [phase, setPhase] = useState<Phase | null>(null);
  const phaseIdx = phase ? move.tempo.indexOf(phase) : -1;
  const [form, setForm] = useState<FollowResult>({ reps: "", load: "", rpe: "" });
  const [restLeft, setRestLeft] = useState(90);
  const [restLen, setRestLen] = useState(90);
  const [confirmClose, setConfirmClose] = useState(false);
  const [say, setSay] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageHead = useRef<HTMLHeadingElement>(null);
  const soundRef = useRef(sound);
  const switched = useRef(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  soundRef.current = sound;
  // Wall clock (keeps time even if the phone sleeps): start, paused time.
  const clock = useRef({ start: 0, pausedAt: 0, pausedMs: 0, restEnd: 0 });

  const goal = parseTarget(target.repScheme, target.timedLoad, target.plannedLoad, move);
  const timed = goal.reps == null && (goal.secs != null || !!move.timed || target.timedLoad);
  const sides = goal.perSide ? 2 : 1;
  const totalReps = goal.reps != null ? goal.reps * sides : null;
  const totalSecs = goal.secs != null ? goal.secs * sides : null;
  const setNo = target.setIndex + 1;

  useEffect(() => {
    const r = Number(readPref(REST_KEY, "90"));
    if (Number.isFinite(r) && r >= 15 && r <= 600) {
      setRestLen(r);
      setRestLeft(r);
    }
  }, []);

  const beep = useCallback((hi: boolean) => {
    if (!soundRef.current) return;
    try {
      const ctx = audioCtx;
      if (ctx && ctx.state === "running") {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = hi ? 880 : 520;
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
        o.connect(g).connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + 0.18);
      }
    } catch {
      /* no sound */
    }
    try {
      navigator.vibrate?.(hi ? 40 : 20);
    } catch {
      /* no vibration */
    }
  }, []);

  // Escape / tapping outside closes — but a finished set asks first.
  const askClose = useCallback(() => {
    if (confirmClose) setConfirmClose(false);
    else if (stage === "done" || (stage === "go" && (reps > 0 || secs > 0))) {
      if (stage === "go") setPaused(true); // hold the set while you decide
      setConfirmClose(true);
    }
    else onClose();
  }, [stage, reps, secs, confirmClose, onClose]);
  useEffect(() => {
    if (confirmClose) keepRef.current?.focus();
  }, [confirmClose]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") askClose();
      if (e.key === "Tab" && dialogRef.current) {
        const f = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])")
        ).filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        const inside = dialogRef.current.contains(document.activeElement);
        if (e.shiftKey && (document.activeElement === first || !inside || document.activeElement === stageHead.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [askClose]);

  // Each stage puts focus on its own heading.
  useEffect(() => {
    stageHead.current?.focus();
  }, [stage]);

  // 3-2-1, then go.
  useEffect(() => {
    if (stage !== "ready") return;
    let n = 3;
    setCount(3);
    beep(false);
    const t = setInterval(() => {
      n -= 1;
      if (n > 0) {
        setCount(n);
        beep(false);
        return;
      }
      clearInterval(t);
      setReps(0);
      setSecs(0);
      setPhase(null);
      switched.current = false;
      clock.current = { start: Date.now(), pausedAt: 0, pausedMs: 0, restEnd: 0 };
      setClockKey((k) => k + 1);
      setPaused(false);
      setStage("go"); // the figure's first phase beeps "go"
    }, 1000);
    return () => clearInterval(t);
  }, [stage, beep]);

  // Pause bookkeeping for the wall clock.
  useEffect(() => {
    const c = clock.current;
    if (paused && !c.pausedAt) c.pausedAt = Date.now();
    if (!paused && c.pausedAt) {
      c.pausedMs += Date.now() - c.pausedAt;
      c.pausedAt = 0;
    }
  }, [paused]);

  const finishSet = useCallback(
    (repsDone: number, secsDone: number) => {
      setPaused(true);
      const perSideReps = goal.perSide ? Math.ceil(repsDone / 2) : repsDone;
      const perSideSecs = goal.perSide ? Math.round(secsDone / 2) : secsDone;
      setForm({
        // Holds: the seconds held go in the reps box (you can change them).
        reps: target.timedLoad ? "" : timed ? (perSideSecs > 0 ? String(perSideSecs) : "") : perSideReps > 0 ? String(perSideReps) : "",
        load: target.timedLoad && secsDone >= 30 ? String(Math.round(secsDone / 60)) : "",
        rpe: "",
      });
      setConfirmClose(false);
      setStage("done");
    },
    [goal.perSide, target.timedLoad, timed]
  );

  // Timed sets: seconds from the wall clock.
  useEffect(() => {
    if (stage !== "go") return;
    const t = setInterval(() => {
      const c = clock.current;
      if (c.pausedAt) return;
      setSecs(Math.floor((Date.now() - c.start - c.pausedMs) / 1000));
    }, 250);
    return () => clearInterval(t);
  }, [stage]);
  useEffect(() => {
    if (stage !== "go" || !timed) return;
    if (goal.perSide && goal.secs != null && secs >= goal.secs && !switched.current) {
      switched.current = true;
      beep(true);
      setSay("Switch sides.");
    }
    if (totalSecs != null && secs >= totalSecs) {
      beep(true);
      finishSet(0, secs);
      return;
    }
    if (secs > 0 && (secs % 10 === 0 || (totalSecs != null && totalSecs - secs <= 3)))
      setSay(totalSecs != null ? `${totalSecs - secs} seconds left` : `${secs} seconds`);
  }, [stage, timed, secs, totalSecs, goal.perSide, goal.secs, beep, finishSet]);

  const onPhase = useCallback(
    (p: Phase, rep: number) => {
      if (stage !== "go") return;
      setPhase(p);
      if (move.loop) return; // walking/running: no beep every stride
      if (!timed) {
        if (rep !== reps) {
          setReps(rep);
          setSay(
            totalReps != null && rep >= totalReps ? "Set done." : goal.perSide && goal.reps != null && rep === goal.reps ? "Switch sides." : `Rep ${rep + 1}`
          );
        }
        if (totalReps != null && rep >= totalReps) {
          beep(true);
          finishSet(rep, 0);
          return;
        }
      }
      if (isQuick(move)) return; // high knees, rowing…: a beep each half-second would hide "switch" and "done"
      beep(p === move.tempo[0]);
    },
    [stage, timed, reps, goal.perSide, goal.reps, totalReps, beep, finishSet, move]
  );

  // Rest countdown (wall clock).
  useEffect(() => {
    if (stage !== "rest") return;
    const t = setInterval(() => setRestLeft(Math.max(0, Math.ceil((clock.current.restEnd - Date.now()) / 1000))), 250);
    return () => clearInterval(t);
  }, [stage]);
  const restDone = stage === "rest" && restLeft === 0;
  useEffect(() => {
    if (restDone) {
      beep(true);
      setSay("Rest's up.");
    }
  }, [restDone, beep]);

  const save = () => {
    primeAudio(); // iPhone: wake the sound back up after a locked screen
    onSave(form, target.setIndex);
    // The logger moves on to the next empty set; if none is left it closes this.
    clock.current.restEnd = Date.now() + restLen * 1000;
    setRestLeft(restLen);
    setStage("rest");
  };

  const sideNow = goal.perSide ? (timed ? (goal.secs != null && secs >= goal.secs ? 2 : 1) : goal.reps != null && reps >= goal.reps ? 2 : 1) : 0;
  const repShown = goal.perSide && goal.reps != null ? (reps % goal.reps) + 1 : reps + 1;
  const loadHint = target.plannedLoad != null ? `${target.plannedLoad} ${target.unit}` : null;
  const goalText = goal.reps != null ? `${goal.reps} reps` : goal.secs != null ? mmss(goal.secs) : null;
  const switching =
    goal.perSide && ((timed && goal.secs != null && secs >= goal.secs && secs < goal.secs + 3) || (!timed && goal.reps != null && reps === goal.reps));
  const clockShown = goal.secs != null ? (sideNow === 2 && totalSecs != null ? totalSecs - secs : goal.secs - secs) : secs;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim backdrop-blur-[4px] sm:items-center" onClick={askClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[100dvh] w-full max-w-[480px] flex-col gap-3 overflow-y-auto rounded-t-[28px] bg-card px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-4 shadow-card sm:rounded-[28px]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p id={titleId} className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
              {target.name}
            </p>
            <p className="tnum text-xs text-muted">
              Set {setNo} of {target.sets}
              {loadHint ? ` · planned ${loadHint}` : ""}
              {goalText ? ` · ${goalText}${goal.perSide ? " each side" : ""}` : ""}
            </p>
          </div>
          <button type="button" onClick={askClose} className="btn-secondary shrink-0 px-3 text-[13px]">
            Close
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          {say}
        </p>

        {confirmClose ? (
          <div role="alertdialog" aria-label="Discard this set?" className="flex flex-col gap-2 rounded-tile bg-segment px-3 py-3">
            <p className="text-sm font-bold text-ink">Discard this set? It isn&apos;t saved yet.</p>
            <p className="text-xs text-muted">Keep it to finish and save it.</p>
            <div className="grid grid-cols-2 gap-2">
              <button ref={keepRef} type="button" className="btn-secondary text-sm" onClick={() => setConfirmClose(false)}>
                Keep it
              </button>
              <button type="button" className="btn-primary text-sm" onClick={onClose}>
                Discard
              </button>
            </div>
          </div>
        ) : null}

        {/* The figure stays mounted between sets (one 3D context for the whole exercise). */}
        <section aria-label="Follow along" className={stage === "ready" || stage === "go" ? "flex flex-col gap-2" : "hidden"}>
          {stage === "ready" || stage === "go" ? (
            <h2 ref={stageHead} tabIndex={-1} className="sr-only">
              {stage === "ready" ? `Set ${setNo}: get ready` : `Set ${setNo}: go`}
            </h2>
          ) : null}
          <div className="relative">
            <Exercise3D
              move={move}
              paused={stage !== "go" || paused}
              clockKey={clockKey}
              onPhase={onPhase}
              showHud={false}
              keepClock
              onUnavailable={() => {
                onUnavailable?.();
                onClose();
              }}
            />
            <div className="pointer-events-none absolute left-3 right-3 top-2.5 flex items-start justify-between" aria-hidden="true">
              <span className="font-display text-2xl font-extrabold tracking-[-0.01em] text-ink">
                {stage === "ready" ? count : (phase?.label ?? "GO")}
                {sideNow ? <span className="block text-xs font-bold text-muted">SIDE {sideNow}</span> : null}
              </span>
              <span className="tnum text-right font-display text-3xl font-extrabold leading-none text-ink">
                {timed ? mmss(clockShown) : repShown}
                {!timed && goal.reps != null ? <span className="text-base text-muted">/{goal.reps}</span> : null}
              </span>
            </div>
          </div>
          {stage === "ready" ? (
            <p className="min-h-[44px] text-sm font-semibold text-ink">{move.setup[0] ?? "Get ready."}</p>
          ) : switching ? (
            <p className="min-h-[44px] text-sm font-bold text-ink">Switch sides.</p>
          ) : move.loop ? (
            <p className="min-h-[44px] text-sm font-semibold text-ink">{move.tempo[0]?.cue}</p>
          ) : (
            <PhaseSteps move={move} current={phaseIdx} compact />
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={stage !== "go"} className="btn-secondary text-sm disabled:opacity-55" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
              Pause
            </button>
            <button
              type="button"
              className={`text-sm ${sound ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={sound}
              onClick={() => {
                const next = !sound;
                writePref(PREF_KEY, next ? "on" : "off");
                setSound(next);
                if (next) primeAudio();
              }}
            >
              Beeps
            </button>
          </div>
          <button type="button" disabled={stage !== "go"} className="btn-primary w-full text-sm disabled:opacity-55" onClick={() => finishSet(reps, secs)}>
            Done set
          </button>
          <p className="text-[11px] text-muted">Your coach&apos;s tempo. Go at your own pace if you need to — tap Done set when you finish.</p>
        </section>

        {stage === "done" ? (
          <section aria-label="Save this set" className="flex flex-col gap-3">
            <h2 ref={stageHead} tabIndex={-1} className="font-display text-xl font-bold text-ink outline-none">
              Set {setNo} done
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {!target.timedLoad ? (
                <div className="flex flex-col gap-1">
                  <label htmlFor={repsId} className="text-xs font-semibold text-muted">
                    {timed ? "Seconds held" : "Reps done"}
                    {goal.perSide ? " (each side)" : ""}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={timed ? "One second less" : "One less rep"}
                      className="btn-secondary min-w-[44px] px-0 text-base"
                      onClick={() => setForm((f) => ({ ...f, reps: String(Math.max(0, (Number(f.reps) || 0) - 1)) }))}
                    >
                      −
                    </button>
                    <input
                      id={repsId}
                      inputMode="numeric"
                      value={form.reps}
                      placeholder="0"
                      onChange={(e) => setForm((f) => ({ ...f, reps: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) }))}
                      className="field tnum w-full px-2 text-center text-base font-bold"
                    />
                    <button
                      type="button"
                      aria-label={timed ? "One second more" : "One more rep"}
                      className="btn-secondary min-w-[44px] px-0 text-base"
                      onClick={() => setForm((f) => ({ ...f, reps: String((Number(f.reps) || 0) + 1) }))}
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : null}
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
                {target.timedLoad ? "Minutes" : `Weight (${target.unit})`}
                <input
                  inputMode="decimal"
                  value={form.load}
                  placeholder={loadHint ?? "—"}
                  onChange={(e) => setForm((f) => ({ ...f, load: e.target.value.replace(/[^0-9.]/g, "").slice(0, 6) }))}
                  className="field tnum w-full px-2 text-center text-base font-bold"
                />
              </label>
            </div>
            {!form.load && target.plannedLoad != null ? (
              <button type="button" className="btn-secondary w-full text-[13px]" onClick={() => setForm((f) => ({ ...f, load: String(target.plannedLoad) }))}>
                Use planned {loadHint}
              </button>
            ) : null}
            <div>
              <p id={feelId} className="mb-1.5 text-xs font-semibold text-muted">
                How did it feel? (optional)
              </p>
              <div role="group" aria-labelledby={feelId} className="grid grid-cols-4 gap-1.5">
                {FEEL.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    aria-pressed={form.rpe === f.rpe}
                    onClick={() => setForm((x) => ({ ...x, rpe: x.rpe === f.rpe ? "" : f.rpe }))}
                    className={`min-h-[44px] rounded-control text-[13px] font-bold ${form.rpe === f.rpe ? "bg-ink text-paper" : "bg-segment text-ink"}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              {form.rpe ? <p className="mt-1 text-[11px] text-muted">Effort RPE {form.rpe}.</p> : null}
            </div>
            <button
              type="button"
              disabled={target.timedLoad ? !form.load : !form.reps && !form.load}
              className="btn-primary btn-primary-green w-full text-sm disabled:opacity-55"
              onClick={save}
            >
              Save set {setNo}
            </button>
            <button
              type="button"
              className="btn-secondary w-full text-sm"
              onClick={() => {
                primeAudio();
                setStage("ready");
              }}
            >
              Redo this set
            </button>
          </section>
        ) : null}

        {stage === "rest" ? (
          <section aria-label="Rest" className="flex flex-col items-center gap-3 py-2">
            <h2 ref={stageHead} tabIndex={-1} className="text-xs font-bold tracking-[0.08em] text-muted outline-none">
              REST
            </h2>
            <p className="tnum font-display text-6xl font-extrabold text-ink" role="timer" aria-live="off">
              {mmss(restLeft)}
            </p>
            <p className="text-[13px] text-muted">
              {restLeft === 0 ? "Rest's up." : `of ${mmss(restLen)}`} · Next: set {setNo} of {target.sets}
            </p>
            <div className="flex gap-2">
              {[-15, 15].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-label={d < 0 ? "15 seconds less rest" : "15 seconds more rest"}
                  className="btn-secondary px-4 text-sm"
                  onClick={() => {
                    const len = Math.min(600, Math.max(15, restLen + d));
                    setRestLen(len);
                    writePref(REST_KEY, String(len));
                    clock.current.restEnd = Math.max(Date.now(), clock.current.restEnd + d * 1000);
                    setRestLeft(Math.max(0, Math.ceil((clock.current.restEnd - Date.now()) / 1000)));
                  }}
                >
                  {d < 0 ? "−15s" : "+15s"}
                </button>
              ))}
            </div>
            {move.mistakes[0] ? (
              <p className="w-full rounded-tile bg-segment px-3 py-2.5 text-[13px] text-ink">
                <b>Next set, watch for:</b> {move.mistakes[0]}
              </p>
            ) : null}
            <button
              type="button"
              className="btn-primary w-full text-sm"
              onClick={() => {
                primeAudio();
                setStage("ready");
              }}
            >
              Start set {setNo} now
            </button>
          </section>
        ) : null}
      </div>
    </div>
  );
}
