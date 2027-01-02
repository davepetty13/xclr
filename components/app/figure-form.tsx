"use client";

import { useRef, useState } from "react";
import { saveFigure } from "@/app/(app)/profile/figure/actions";
import { radioKeys } from "@/components/app/a11y";
import { Body3D, type BodySide } from "@/components/app/body-3d";
import { FIGURES, FIGURE_LABEL, type Figure } from "@/lib/figure";

// Changes at once, then saves. A failed save goes back to what's stored.
export function useFigure(initial: Figure | null) {
  const [figure, setFigure] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const stored = useRef(initial);
  const turn = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pick = (next: Figure) => {
    if (next === figure) return;
    const mine = ++turn.current;
    setFigure(next);
    setError(null);
    // One save at a time, so quick taps end on the last one.
    queue.current = queue.current.then(async () => {
      if (mine !== turn.current) return;
      let fail = "That didn't save. Check your connection and try again.";
      try {
        const r = await saveFigure(next);
        if (r.ok) {
          stored.current = next;
          return;
        }
        fail = r.error;
      } catch {}
      if (mine !== turn.current) return;
      setFigure(stored.current);
      setError(fail);
    });
  };
  return { figure, pick, error };
}

export type Turn = { to: "front" | "back"; n: number };
export function TurnSwitch({ facing, onTurn }: { facing: BodySide; onTurn: (next: (t?: Turn) => Turn) => void }) {
  return (
    <div className="seg w-[142px] shrink-0 max-[359px]:w-[120px]" role="group" aria-label="Turn the body">
      {(["front", "back"] as const).map((s) => (
        <button key={s} type="button" aria-pressed={facing === s} onClick={() => onTurn((t) => ({ to: s, n: (t?.n ?? 0) + 1 }))}>
          {s === "front" ? "Front" : "Back"}
        </button>
      ))}
    </div>
  );
}

export function FigureSwitch({ figure, pick, error }: ReturnType<typeof useFigure>) {
  return (
    <div>
      <div role="radiogroup" aria-label="Your 3D body" className="seg" onKeyDown={radioKeys(FIGURES, figure ?? "man", pick)}>
        {FIGURES.map((f, i) => (
          <button key={f} type="button" role="radio" aria-checked={figure === f} tabIndex={figure === f || (!figure && i === 0) ? 0 : -1} onClick={() => pick(f)}>
            {FIGURE_LABEL[f]}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="pt-2 text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FigureForm({ initial }: { initial: Figure | null }) {
  const f = useFigure(initial);
  const [facing, setFacing] = useState<BodySide>("front");
  const [turn, setTurn] = useState<Turn | undefined>();
  const [broken, setBroken] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {f.figure && !broken ? (
        <div className="flex justify-end">
          <TurnSwitch facing={facing} onTurn={setTurn} />
        </div>
      ) : null}
      {f.figure ? (
        <Body3D figure={f.figure} side={turn} onSide={setFacing} onState={(s) => setBroken(s === "failed")} label={`3D body, ${FIGURE_LABEL[f.figure].toLowerCase()}. Drag sideways to turn it.`} />
      ) : (
        <p className="text-base text-ink">Pick one to see it.</p>
      )}
      <FigureSwitch {...f} />
    </div>
  );
}
