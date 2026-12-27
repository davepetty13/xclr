"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "@/components/app/a11y";
import { LINES, RepCounter, compare, fit, stillness, type CountMove, type Fit, type Pose, type Rep } from "@/lib/rep-count";

// The camera screen. Pictures are read on the phone and dropped straight away:
// nothing is recorded, uploaded or saved.

// skipped = rep-sized moves that weren't the move picked. said = you against you.
export type CameraSet = { reps: Rep[]; skipped: number; said: string | null; fps: number; slow: boolean };
type Stage = "opening" | "find" | "still" | "count" | "go" | "error";
const WASM = "/pose/wasm-0.10.35";
const MODEL = "/pose/pose-lite-1.task";
const STILL_MS = 1200;
const EVERY_MS = 45; // at most ~22 pictures a second: enough for reps, kind to the battery

const FIT_LINE: Record<Fit, string> = {
  none: "Looking for you",
  far: "Come a little closer",
  out: "Step back until you fit",
  ok: "Got you. Hold still",
};

// Orange lines always come with the reason. Green only means "counted".
const WHY = {
  other: "Not counted: different move",
  short: "Counted, but shorter than your first ones",
  gone: "Step back until you fit",
} as const;
type Why = keyof typeof WHY;
const WHY_MS = 2200;
const GONE_MS = 900; // a hand leaving the picture for a moment is fine

function say(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel(); // fast reps: the newest number wins
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 1.15;
  window.speechSynthesis.speak(u);
}

export function RepCamera({ move, title, goal, eachSide = false, aloud, onAloud, onDone, onClose }: { move: CountMove; title?: string; goal?: string | null; eachSide?: boolean; aloud: boolean; onAloud: (on: boolean) => void; onDone: (s: CameraSet) => void; onClose: () => void }) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage>("opening");
  const [line, setLine] = useState("Opening the camera");
  const [three, setThree] = useState(3);
  const [count, setCount] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [why, setWhy] = useState<Why | null>(null);
  const [error, setError] = useState("");
  const finishRef = useRef<() => void>(() => {});
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const aloudRef = useRef(aloud);
  aloudRef.current = aloud;
  useFocusTrap(dialogRef, true);

  useEffect(() => {
    let dead = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let tracker: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: Pose["img"][]; worldLandmarks: Pose["world"][] }; close: () => void } | null = null;
    let slow = false;
    let other: (() => Promise<void>) | null = null;
    let took: number[] = [];
    let counter: RepCounter | null = null;
    let frames = 0;
    let goAt = 0;
    let lastRead = 0;
    let done = false;

    const stop = () => {
      dead = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      tracker?.close();
      tracker = null;
    };
    const finish = () => {
      if (done || dead) return;
      done = true;
      const secs = (lastRead - goAt) / 1000;
      const fps = goAt && secs > 0.5 ? Math.round(frames / secs) : 0;
      const out = { reps: counter?.reps ?? [], skipped: counter?.skipped ?? 0, said: counter ? compare(counter.reps, fps) : null, fps, slow };
      if (aloudRef.current) say("Done");
      stop();
      onDoneRef.current(out);
    };
    finishRef.current = finish;
    const fail = (m: string) => {
      if (dead) return;
      stop();
      setError(m);
      setStage("error");
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        return fail(name === "NotAllowedError" ? "Camera is blocked for Xclr. Allow it in your phone's settings, then try again." : "Couldn't open the camera. Close other apps that use it, then try again.");
      }
      const video = videoRef.current;
      if (dead || !video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getVideoTracks()[0]?.addEventListener("ended", () => (goAt ? finish() : fail("The camera was closed. Try again.")));
      video.srcObject = stream;
      setLine("Getting ready. The first time takes a moment");
      try {
        await video.play();
        const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
        const files = await FilesetResolver.forVisionTasks(WASM);
        const make = (delegate: "GPU" | "CPU") => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numPoses: 1 });
        let t = await make("GPU").catch(() => null);
        if (!t) {
          slow = true;
          t = await make("CPU");
        }
        if (dead) return t.close();
        tracker = t as unknown as typeof tracker;
        // Some phones are quicker without the graphics chip. Tried once, while you get in place.
        other = slow ? null : async () => {
          const c = await make("CPU").catch(() => null);
          if (!c) return;
          if (dead || goAt) return c.close();
          tracker?.close();
          tracker = c as unknown as typeof tracker;
          slow = true;
        };
      } catch {
        return fail("Couldn't load the counter. Check your internet, then try again.");
      }

      setStage("find");
      setLine(FIT_LINE.none);
      const css = getComputedStyle(document.documentElement);
      const good = css.getPropertyValue("--mark-green").trim();
      const dark = css.getPropertyValue("--mark-bg").trim();
      const bad = css.getPropertyValue("--mark-ember").trim();
      let phase: "find" | "count" | "go" = "find";
      let before: Pose | null = null;
      let stillFrom = 0;
      let countFrom = 0;
      let shown = 3;
      let goneFrom = 0;
      let lastTime = -1;
      let errors = 0;
      let was: Fit | "" = "";
      let orange: Why | null = null;
      let orangeTill = 0;
      let outFrom = 0;
      const warn = (w: Why | null, till = Infinity) => {
        orangeTill = till;
        if (orange === w) return;
        orange = w;
        setWhy(w);
      };

      const draw = (p: Pose | null, ok: boolean) => {
        const c = canvasRef.current;
        if (!c) return;
        if (c.width !== video.videoWidth || c.height !== video.videoHeight) {
          c.width = video.videoWidth;
          c.height = video.videoHeight;
        }
        const g = c.getContext("2d");
        if (!g) return;
        g.clearRect(0, 0, c.width, c.height);
        if (!p) return;
        g.lineCap = "round";
        const wide = Math.max(3, c.width / 110);
        // A dark edge first, so the colour shows against any room.
        for (const edge of [true, false]) for (const [a, b] of LINES) {
          g.strokeStyle = edge ? dark : ok ? good : bad;
          g.lineWidth = edge ? wide * 1.9 : wide;
          const A = p.img[a];
          const B = p.img[b];
          if (Math.min(A.visibility ?? 0, B.visibility ?? 0) < 0.4) continue;
          g.beginPath();
          g.moveTo(A.x * c.width, A.y * c.height);
          g.lineTo(B.x * c.width, B.y * c.height);
          g.stroke();
        }
      };

      const tick = (now: number) => {
        if (dead) return;
        raf = requestAnimationFrame(tick);
        if (now - lastRead < EVERY_MS || video.readyState < 2 || video.currentTime === lastTime || !video.videoWidth) return;
        lastTime = video.currentTime;
        lastRead = now;
        let p: Pose | null = null;
        try {
          const from = performance.now();
          const r = tracker?.detectForVideo(video, now);
          if (other && !goAt) {
            took.push(performance.now() - from);
            if (took.length === 8) {
              const typical = took.sort((a, b) => a - b)[4];
              const swap = other;
              other = null;
              took = [];
              if (typical > 110) void swap();
            }
          }
          if (r?.landmarks[0] && r.worldLandmarks[0]) p = { img: r.landmarks[0], world: r.worldLandmarks[0], aspect: video.videoWidth / video.videoHeight };
          errors = 0;
        } catch {
          if (++errors > 20) return fail("The counter stopped working. Close it and try again.");
          return;
        }
        const f = fit(p, move);
        if (phase !== "go") draw(p, f === "ok");

        if (phase === "go") {
          frames++;
          if (p) {
            goneFrom = 0;
            const missed = counter?.skipped ?? 0;
            const counted = counter?.push(p, now);
            if (counter && counter.skipped > missed) {
              setSkipped(counter.skipped);
              warn("other", now + WHY_MS);
              if (aloudRef.current) say("Not counted");
            }
            if (counter && counted) {
              const n = counter.reps.length;
              setCount(n);
              if (counter.short) warn("short", now + WHY_MS);
              else warn(null);
              if (aloudRef.current) say(String(n));
            }
          } else goneFrom ||= now;
          if (orange !== "gone" && now > orangeTill) warn(null);
          if (f === "none" || f === "out") {
            outFrom ||= now;
            if (now - outFrom > GONE_MS && (!orange || orange === "gone")) warn("gone");
          } else {
            outFrom = 0;
            if (orange === "gone") warn(null);
          }
          draw(p, !orange);
          // Over by itself: you left, or nothing happened for a while.
          if (counter?.reps.length && ((goneFrom && now - goneFrom > 4000) || now - counter.lastMove > 12000)) finish();
          return;
        }
        if (phase === "find" && f !== was) {
          was = f;
          setLine(FIT_LINE[f]);
          setStage(f === "ok" ? "still" : "find");
        }
        const moved = p && before ? stillness(p, before) : 1;
        before = p;
        if (phase === "find") {
          if (f !== "ok" || moved > 0.05) stillFrom = 0;
          else stillFrom ||= now;
          if (stillFrom && now - stillFrom > STILL_MS) {
            phase = "count";
            countFrom = now;
            shown = 3;
            setThree(3);
            setStage("count");
            if (aloudRef.current) say("3");
          }
          return;
        }
        // 3, 2, 1. Small wobbles are fine; leaving the picture starts over.
        if (f === "none" || f === "out") {
          goneFrom ||= now;
          if (now - goneFrom > 700) {
            phase = "find";
            stillFrom = goneFrom = 0;
            was = "";
          }
          return;
        }
        goneFrom = 0;
        const n = 3 - Math.floor((now - countFrom) / 1000);
        if (n > 0) {
          if (n !== shown) {
            shown = n;
            setThree(n);
            if (aloudRef.current) say(String(n));
          }
          return;
        }
        phase = "go";
        goAt = now;
        counter = new RepCounter(move, p);
        counter.lastMove = now;
        setStage("go");
        if (aloudRef.current) say("Go");
      };
      raf = requestAnimationFrame(tick);
    })();

    // Keep the screen on, and stop the camera when the app is left.
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const ask = () => {
      if (document.visibilityState !== "visible") {
        if (goAt) finish();
        else fail("The camera closed because you left. Try again.");
        return;
      }
      nav.wakeLock?.request("screen").then(
        (l) => {
          if (dead) void l.release().catch(() => {});
          else lock = l;
        },
        () => {}
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
      stop();
    };
  }, [move]);

  // Stops the page behind from scrolling; Escape closes.
  useEffect(() => {
    dialogRef.current?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className="fixed inset-0 z-40 flex flex-col bg-night pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-night-text outline-none landscape:flex-row"
    >
      {/* The whole picture shows, uncropped: what you see is what it can count. */}
      <div className="relative min-h-0 min-w-0 flex-1 pt-[env(safe-area-inset-top)]">
        <div className="relative h-full w-full -scale-x-100">
          <video ref={videoRef} muted playsInline aria-hidden="true" className="absolute inset-0 h-full w-full object-contain" />
          <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full object-contain" />
        </div>
        <button type="button" onClick={onClose} aria-label="Close the camera" className="btn-camera absolute left-4 top-[calc(14px+env(safe-area-inset-top))] w-12 !px-0">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <button type="button" aria-pressed={aloud} onClick={() => onAloud(!aloud)} className="btn-camera absolute right-4 top-[calc(14px+env(safe-area-inset-top))] text-sm">
          {aloud ? "Sound on" : "Sound off"}
        </button>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-2 overflow-y-auto px-5 pb-4 pt-2 text-center [justify-content:safe_center] portrait:min-h-[39%] landscape:w-[38%]">
        <h2 id={headingId} className="text-sm text-night-muted">
          {title ?? move.name}
          {goal ? <span className="tnum"> · aim for {goal}</span> : null}
        </h2>
        <p role="status" className="sr-only">
          {/* With sound on, the numbers and reasons are already spoken. */}
          {stage === "error" ? error : stage === "go" ? (aloud ? "" : (why ? WHY[why] : String(count || "Go"))) : stage === "count" ? (aloud ? "" : `Starting in ${three}`) : line}
        </p>
        {stage === "go" || stage === "count" ? (
          <p aria-hidden="true" className="tnum font-display text-[clamp(96px,22vh,190px)] font-bold leading-[0.9] tracking-[-0.04em] landscape:text-[clamp(72px,32vh,200px)]">
            {stage === "go" ? count : three}
          </p>
        ) : (
          <p aria-hidden="true" className={stage === "error" ? "py-3 text-base font-semibold" : "py-4 font-display text-2xl font-bold leading-tight"}>
            {stage === "error" ? error : line}
          </p>
        )}
        {stage === "go" ? (
          <p aria-hidden="true" className="grid min-h-[52px] place-items-center text-sm font-semibold">
            {why ? <span className="rounded-chip bg-mark-ember px-3 py-1 text-mark-bg">{WHY[why]}</span> : skipped ? <span className="font-normal text-night-muted">{skipped} skipped, different move</span> : null}
          </p>
        ) : null}
        {stage === "opening" || stage === "find" || stage === "still" ? (
          <p className="text-sm text-night-muted">
            {move.stand}
            {eachSide && !move.pairs ? " Do one side, then finish. Log that number: it's reps for each side." : ""}
            {move.floor ? " Your phone on its side fits more of you." : ""}
          </p>
        ) : null}
        {stage === "go" ? (
          <button type="button" onClick={() => finishRef.current()} className="btn-camera w-full">
            Finish set
          </button>
        ) : stage === "error" ? (
          <button type="button" onClick={onClose} className="btn-camera w-full">
            Back
          </button>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
