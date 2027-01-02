"use client";

// Train → Progress → Muscles: what was trained in the last 7 days, on your 3D body.

import { useEffect, useRef, useState } from "react";
import { Body3D, type BodySide } from "@/components/app/body-3d";
import { TurnSwitch, useFigure, type Turn } from "@/components/app/figure-form";
import { FIGURES, FIGURE_LABEL, type Figure } from "@/lib/figure";
import { dayWord, setsWord, type MuscleWeek, type Part } from "@/lib/muscle-parts";

function Sets({ n }: { n: number }) {
  return (
    <span className="tnum shrink-0 font-display text-lg font-bold text-ink">
      {n}
      <span className="font-sans text-xs font-normal text-muted"> {n === 1 ? "set" : "sets"}</span>
    </span>
  );
}

export function MuscleMap({ week, figure: initial }: { week: MuscleWeek; figure: Figure | null }) {
  const fig = useFigure(initial);
  const [part, setPart] = useState<Part | null>(null);
  const [facing, setFacing] = useState<BodySide>("front");
  const [turn, setTurn] = useState<Turn | undefined>();
  const [broken, setBroken] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const goTo = useRef<"title" | Part | null>(null);

  const today = week.work.filter((w) => w.last === week.today).map((w) => w.part);
  const earlier = week.work.filter((w) => w.last && w.last !== week.today).map((w) => w.part);
  const open = week.work.find((w) => w.part === part);
  const nothing = !today.length && !earlier.length;
  const showBody = fig.figure && !broken;

  // From the list: the heading takes over (the tapped row is gone), and going back returns to that row.
  useEffect(() => {
    const g = goTo.current;
    goTo.current = null;
    if (g === "title") {
      title.current?.focus({ preventScroll: true });
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      title.current?.closest("section")?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    } else if (g) {
      const row = list.current?.querySelector<HTMLElement>(`[data-part="${g}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center" });
    }
  }, [part]);

  return (
    <section aria-label="Muscles" className="flex scroll-mt-4 flex-col">
      <div className="flex min-h-[52px] items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 ref={title} tabIndex={-1} className="font-display text-2xl font-bold tracking-[-0.02em] text-ink outline-none max-[359px]:text-xl">
            {part ?? "Last 7 days"}
          </h2>
          <p role="status" className="text-sm text-muted">
            {open
              ? open.last
                ? `${setsWord(open.sets)} · ${dayWord(open.last, week.today)}`
                : "Not trained"
              : nothing
                ? "No sets logged yet"
                : "Tap a muscle"}
          </p>
        </div>
        {showBody ? (
          <TurnSwitch facing={facing} onTurn={setTurn} />
        ) : null}
      </div>

      {showBody ? (
        <ul className="my-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Colors">
          {(
            [
              ["bg-muscle-today", "Today"],
              ["bg-muscle-earlier", "Earlier"],
              ["bg-muscle-none", "Not trained"],
            ] as const
          ).map(([c, t]) => (
            <li key={t} className="flex items-center gap-1.5">
              <i aria-hidden="true" className={`h-[11px] w-[11px] rounded-[3px] border border-muted ${c}`} />
              {t}
            </li>
          ))}
        </ul>
      ) : null}

      {fig.figure ? (
        <Body3D
          figure={fig.figure}
          // Zoomed in, only that muscle stays lit.
          today={part ? today.filter((p) => p === part) : today}
          earlier={part ? earlier.filter((p) => p === part) : earlier}
          part={part}
          side={turn}
          onSide={setFacing}
          onState={(s) => setBroken(s === "failed")}
          onPick={(p) => setPart((was) => (was ? null : p))}
          label={`3D body, ${FIGURE_LABEL[fig.figure].toLowerCase()}, with the muscles you trained lit up. The same information is in the list below.`}
        />
      ) : (
        <div className="flex flex-col gap-3 py-4">
          <p className="text-base text-ink">Which body should your map show? It only changes the figure.</p>
          <div className="grid grid-cols-2 gap-2.5">
            {FIGURES.map((f) => (
              <button
                key={f}
                type="button"
                className="btn-secondary"
                onClick={() => {
                  fig.pick(f);
                  title.current?.focus({ preventScroll: true });
                }}
              >
                {FIGURE_LABEL[f]}
              </button>
            ))}
          </div>
        </div>
      )}

      {fig.error ? (
        <p role="alert" className="pt-3 text-sm font-semibold text-ember-text">
          {fig.error}
        </p>
      ) : null}

      <div ref={list} className="rows mt-4">
        {open ? (
          <>
            {open.exercises.map((e) => (
              <div key={e.name} className="row">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">{e.name}</span>
                  <span className="block text-xs text-muted">{dayWord(e.last, week.today)}</span>
                </span>
                <Sets n={e.sets} />
              </div>
            ))}
            <button
              type="button"
              className="row"
              onClick={() => {
                goTo.current = open.part;
                setPart(null);
              }}
            >
              <span className="text-base font-semibold text-ink">Show all muscles</span>
            </button>
          </>
        ) : (
          week.work.map((w) => (
            <button
              key={w.part}
              type="button"
              data-part={w.part}
              className="row"
              onClick={() => {
                goTo.current = "title";
                setPart(w.part);
              }}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink">{w.part}</span>
                <span className="block text-xs text-muted">{w.last ? dayWord(w.last, week.today) : "Not trained"}</span>
              </span>
              <Sets n={w.sets} />
            </button>
          ))
        )}
      </div>

      {!open ? (
        <div className="flex flex-col gap-1 pt-3 text-xs text-muted">
          <p>One set can count for more than one muscle.{week.timed ? " Cardio and stretching aren't counted." : ""}</p>
          {week.unknown.length ? <p className="break-words">Logged, but not on the map: {week.unknown.join(", ")}.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
