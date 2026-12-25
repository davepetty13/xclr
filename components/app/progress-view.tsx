"use client";

import { useRef, useState } from "react";
import { LineChart } from "./line-chart";
import type { LoadType } from "@/lib/program-schema";

export type ProgressExercise = {
  id: string;
  name: string;
  inverted: boolean;
  loadType: LoadType;
  unitLabel: string;
  values: number[];
};

type Badge = "New" | "New best" | "Progressing" | "Holding";
function badgeOf(values: number[]): Badge {
  if (values.length < 2) return "New";
  const last = values[values.length - 1];
  if (last > Math.max(...values.slice(0, -1))) return "New best";
  return last > values[values.length - 2] ? "Progressing" : "Holding";
}
const r1 = (n: number) => String(Math.round(n * 10) / 10);
const side = (t: LoadType) => (t === "per_side_kg" ? "kg/side" : "kg");

export function ProgressView({ exercises }: { exercises: ProgressExercise[] }) {
  const [sel, setSel] = useState(exercises[0]?.id ?? "");
  const topRef = useRef<HTMLSelectElement>(null);

  if (!exercises.length)
    return <p className="text-sm text-muted">No logged exercises yet. Finish a workout and your progress shows up here.</p>;

  const ex = exercises.find((e) => e.id === sel) ?? exercises[0];
  const last = ex.values[ex.values.length - 1];
  const badge = badgeOf(ex.values);

  return (
    <div className="flex flex-col gap-4">
      <label>
        <span className="sr-only">Exercise</span>
        <select ref={topRef} value={ex.id} onChange={(e) => setSel(e.target.value)} className="field w-full font-semibold">
          {exercises.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>

      <section aria-label={`${ex.name} progress`} className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-hero font-bold tracking-[-0.03em] text-ink">{r1(last)}</p>
            {/* Assisted lifts are turned around (highest assist − assist), so up is always stronger. */}
            <p className="text-base text-muted">
              {ex.inverted ? "kg less help than your highest" : `${side(ex.loadType)}, estimated best single lift`}
            </p>
          </div>
          <span
            className={`mb-1 shrink-0 whitespace-nowrap rounded-control border px-3 py-1.5 text-sm font-semibold ${
              badge === "New best" || badge === "Progressing" ? "border-green text-green" : "border-control-border text-muted"
            }`}
          >
            {badge}
          </span>
        </div>
        <LineChart values={ex.values} />
        {ex.values.length > 1 ? (
          <p className="tnum -mt-2 flex justify-between text-xs text-muted">
            <span>First {r1(ex.values[0])}</span>
            <span>Highest {r1(Math.max(...ex.values))}</span>
          </p>
        ) : null}
      </section>

      <section aria-labelledby="all-h">
        <h2 id="all-h" className="pt-2 text-xs font-semibold text-muted">
          All exercises
        </h2>
        <ul className="rows">
          {exercises.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                aria-pressed={e.id === ex.id}
                onClick={() => {
                  setSel(e.id);
                  window.scrollTo({ top: 0 });
                  topRef.current?.focus({ preventScroll: true });
                }}
                className="row"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-ink">{e.name}</span>
                  <span className="block text-xs text-muted">
                    {badgeOf(e.values)}
                    {e.inverted ? " · less help is stronger" : ""}
                  </span>
                </span>
                <span className="tnum shrink-0 font-display text-lg font-bold text-ink">
                  {r1(e.values[e.values.length - 1])}
                  <span className="font-sans text-xs font-normal text-muted"> {e.inverted ? "kg less" : side(e.loadType)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
