"use client";

// The 3D body on screen. three.js and the body file load only when it shows.

import { useEffect, useRef, useState } from "react";
import { webglOk } from "@/components/app/exercise-3d";
import { buildBody, type BodyScene } from "@/lib/body3d/scene";
import type { Figure } from "@/lib/figure";
import type { Part } from "@/lib/muscle-parts";

export type BodySide = "front" | "back" | null;
const NONE: Part[] = [];

export function Body3D({
  figure,
  today = NONE,
  earlier = NONE,
  part = null,
  onPick,
  side,
  onSide,
  onState,
  label,
}: {
  figure: Figure;
  today?: Part[];
  earlier?: Part[];
  part?: Part | null; // zoomed in on this muscle
  onPick?: (p: Part | null) => void; // a tap: a muscle, or null beside the body
  side?: { to: "front" | "back"; n: number }; // a new n turns the body
  onSide?: (s: BodySide) => void;
  onState?: (s: "ready" | "failed") => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The live scene itself, so a retry (a new scene) always loads again.
  const [scene, setScene] = useState<BodyScene | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed" | "none">("loading");
  const note = useRef<HTMLParagraphElement>(null);
  const [tries, setTries] = useState(0);
  const cb = useRef({ onPick, onSide, onState });
  cb.current = { onPick, onSide, onState };
  const labelRef = useRef(label);
  labelRef.current = label;
  useEffect(() => box.current?.querySelector("canvas")?.setAttribute("aria-label", label), [label]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!webglOk() || typeof DecompressionStream === "undefined") {
      setState("none");
      cb.current.onState?.("failed");
      return;
    }
    let off = false;
    let s: BodyScene | null = null;
    let ro: ResizeObserver | null = null;
    // A fresh canvas each time: a released one can't draw again.
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full cursor-grab touch-pan-y";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", labelRef.current);
    el.prepend(canvas);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    let from: { x: number; y: number; far: boolean; id: number } | null = null;
    const down = (e: PointerEvent) => {
      if (from || !s) return;
      from = { x: e.clientX, y: e.clientY, far: false, id: e.pointerId };
      canvas.setPointerCapture?.(e.pointerId);
      s.drag(null);
    };
    const move = (e: PointerEvent) => {
      if (!from || !s || e.pointerId !== from.id) return;
      const dx = e.clientX - from.x;
      if (Math.abs(dx) > 7) from.far = true;
      if (from.far) s.drag(dx);
    };
    const up = (e: PointerEvent) => {
      const d = from;
      if (!d || e.pointerId !== d.id) return;
      from = null;
      if (d.far || Math.abs(e.clientY - d.y) > 10 || !s) return;
      const r = canvas.getBoundingClientRect();
      cb.current.onPick?.(s.partAt(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2));
    };
    const cancel = () => (from = null);
    const back = () => s?.redraw();

    import("three")
      .then((T) => {
        if (off) return;
        s = buildBody(T, canvas, { still: () => calm.matches, onYaw: (v) => cb.current.onSide?.(v) });
        s.resize();
        ro = new ResizeObserver(() => s?.resize());
        ro.observe(el);
        canvas.addEventListener("pointerdown", down);
        canvas.addEventListener("pointermove", move);
        canvas.addEventListener("pointerup", up);
        canvas.addEventListener("pointercancel", cancel);
        canvas.addEventListener("webglcontextrestored", back);
        document.addEventListener("visibilitychange", back);
        setScene(s);
      })
      .catch(() => {
        if (off) return;
        setState("failed");
        cb.current.onState?.("failed");
      });

    return () => {
      off = true;
      ro?.disconnect();
      document.removeEventListener("visibilitychange", back);
      s?.dispose();
      canvas.remove();
      setScene(null);
    };
  }, [tries]);

  const hot = today.join();
  const warm = earlier.join();
  useEffect(() => {
    scene?.heat(hot ? (hot.split(",") as Part[]) : [], warm ? (warm.split(",") as Part[]) : []);
  }, [scene, hot, warm]);

  useEffect(() => {
    if (!scene) return;
    let off = false;
    scene.load(figure).then(
      () => {
        if (off) return;
        setState("ready");
        cb.current.onState?.("ready");
      },
      () => {
        if (off) return;
        setState("failed");
        cb.current.onState?.("failed");
      }
    );
    return () => {
      off = true;
    };
  }, [scene, figure]);

  useEffect(() => scene?.focus(part), [scene, part]);

  // While it loads or after it failed, nothing is drawn: don't describe a body.
  useEffect(() => {
    const c = box.current?.querySelector("canvas");
    if (state === "ready") c?.removeAttribute("aria-hidden");
    else c?.setAttribute("aria-hidden", "true");
  }, [state, scene]);

  useEffect(() => {
    if (side) scene?.turnTo(side.to === "back" ? Math.PI : 0); // also if tapped while loading
  }, [scene, side]);

  if (state === "none") return <p className="text-sm text-muted">This phone can&apos;t show the 3D body.</p>;
  return (
    <div ref={box} className="body-stage">
      {state === "loading" ? <p ref={note} tabIndex={-1} role="status" className="absolute inset-0 grid place-items-center text-sm text-night-muted outline-none">Loading your body…</p> : null}
      {state === "failed" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
          <p role="alert" className="text-sm text-night-muted">The 3D body didn&apos;t load. Check your connection.</p>
          <button
            type="button"
            className="min-h-[44px] rounded-control bg-night-text px-5 text-sm font-bold text-night"
            onClick={() => {
              setState("loading");
              setTries((n) => n + 1);
              requestAnimationFrame(() => note.current?.focus({ preventScroll: true }));
            }}
          >
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
