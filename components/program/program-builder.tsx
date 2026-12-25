"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  generateProgram,
  approveProgram,
  saveTrainingNotes,
} from "@/app/program/actions";
import { formatLoad, loadUnitLabel, type GeneratedProgram } from "@/lib/program-schema";
import { AutoGrowTextarea, TextField } from "@/components/onboarding/controls";

type Phase = "building" | "preview" | "error";

const DAY_BADGE: Record<string, string> = {
  strength: "mark-green",
  cardio: "mark-neutral",
  recovery: "mark-neutral",
  rest: "mark-neutral",
};

export function ProgramBuilder({
  displayName,
  goalLabel,
  initialNotes = "",
}: {
  displayName: string;
  goalLabel: string;
  initialNotes?: string;
}) {
  const router = useRouter();
  const started = useRef(false);
  const [phase, setPhase] = useState<Phase>("building");
  const [program, setProgram] = useState<GeneratedProgram | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [notes, setNotes] = useState(initialNotes);

  async function saveAndRegenerate() {
    let r: Awaited<ReturnType<typeof saveTrainingNotes>>;
    try {
      r = await saveTrainingNotes(notes);
    } catch (err) {
      console.error("[program] saveTrainingNotes failed", err);
      setError("Couldn't save your note — the connection dropped. Try again.");
      return;
    }
    if (!r.ok) {
      setError(r.error);
      return;
    }
    void build();
  }

  async function build() {
    setPhase("building");
    setError(null);
    let result: Awaited<ReturnType<typeof generateProgram>>;
    try {
      result = await generateProgram();
    } catch (err) {
      // Server action failed outright (function timeout / 5xx / dropped
      // connection) — show it instead of spinning forever.
      console.error("[program] generateProgram failed", err);
      setError(
        "Building your program took too long or the connection dropped. Tap Try again."
      );
      setPhase("error");
      return;
    }
    if (result.ok) {
      setProgram(result.program);
      setPhase("preview");
    } else {
      setError(result.error);
      setPhase("error");
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void build();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setProgramName(name: string) {
    setProgram((p) => (p ? { ...p, program: { ...p.program, name } } : p));
  }
  function editExercise(
    dayIdx: number,
    exIdx: number,
    patch: Partial<GeneratedProgram["days"][number]["exercises"][number]>
  ) {
    setProgram((p) => {
      if (!p) return p;
      const days = p.days.map((d, di) =>
        di !== dayIdx
          ? d
          : {
              ...d,
              exercises: d.exercises.map((e, ei) =>
                ei !== exIdx ? e : { ...e, ...patch }
              ),
            }
      );
      return { ...p, days };
    });
  }

  async function approve() {
    if (!program) return;
    setApproving(true);
    setError(null);
    let result: Awaited<ReturnType<typeof approveProgram>>;
    try {
      result = await approveProgram(program);
    } catch (err) {
      console.error("[program] approveProgram failed", err);
      setError("That took too long or the connection dropped. Try again.");
      setApproving(false);
      return;
    }
    if (result.ok) {
      router.replace("/");
      router.refresh();
    } else {
      setError(result.error);
      setApproving(false);
    }
  }

  // ---- building moment ----
  if (phase === "building") {
    return (
      <main className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <span
          aria-hidden="true"
          className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-green-soft"
        >
          <span className="h-4 w-4 animate-ping rounded-full bg-green" />
        </span>
        <h1 className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink">
          Xclr is building your program…
        </h1>
        <p className="mt-3 text-sm font-medium text-muted">
          Shaping a {goalLabel.toLowerCase()} plan around your availability. This
          can take a minute or two.
        </p>
      </main>
    );
  }

  // ---- error ----
  if (phase === "error" || !program) {
    return (
      <main className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
          That didn&apos;t work
        </h1>
        <p className="mt-3 text-sm font-medium text-muted">
          {error ?? "Something went wrong building your program."}
        </p>
        <button
          type="button"
          onClick={() => void build()}
          className="btn-primary mt-6 px-6 text-sm"
        >
          Try again
        </button>

        {/* A way forward that isn't just the same button: change the note
            (or clear it) and rebuild, or leave for now. */}
        <div className="mt-8 w-full text-left">
          <p className="mb-1.5 text-xs font-bold text-muted">Your note to Xclr (optional)</p>
          <AutoGrowTextarea
            ariaLabel="Your note to Xclr"
            value={notes}
            onChange={setNotes}
            placeholder="e.g. I only have a kettlebell at home"
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void saveAndRegenerate()} className="btn-secondary text-sm">
              Save and retry
            </button>
            <button
              type="button"
              onClick={() => {
                setNotes("");
                void (async () => {
                  const r = await saveTrainingNotes("").catch(() => null);
                  if (r && r.ok) void build();
                  else setError("Couldn't clear the note — check your connection and try again.");
                })();
              }}
              className="btn-secondary text-sm"
            >
              Clear and retry
            </button>
          </div>
        </div>
        <form action="/auth/signout" method="post" className="mt-6">
          <button type="submit" className="min-h-[44px] text-sm font-semibold text-ink underline">
            Leave for now — sign out
          </button>
        </form>
        <p className="mt-1 text-xs text-muted">Your answers are saved. Sign in again any time to finish.</p>
      </main>
    );
  }

  // ---- preview ----
  return (
    <main className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-md flex-col px-[22px] pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6">
      <p className="px-1 font-display text-xl font-bold tracking-[-0.02em] text-ink">
        Your program — review &amp; approve
      </p>
      <div className="mt-2">
        <TextField
          value={program.program.name}
          onChange={setProgramName}
          ariaLabel="Program name"
        />
        <p className="mt-1 px-1 text-xs font-semibold text-muted">
          <span className="tnum font-display text-sm font-bold text-ink">
            {program.program.days_per_week}
          </span>{" "}
          days / week
        </p>
      </div>

      {program.summary_for_user ? (
        <p className="mt-4 px-1 text-sm font-medium text-muted">
          {program.summary_for_user}
        </p>
      ) : null}

      <div className="mt-5 space-y-3">
        {program.days.map((day, di) => (
          <section key={di} className="glass px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
                Day {day.day_index} · {day.label}
              </h2>
              <span
                className={`mark capitalize ${DAY_BADGE[day.type] ?? "mark-neutral"}`}
              >
                {day.type}
              </span>
            </div>

            <div className="mt-1">
              {day.exercises.map((ex, ei) => {
                const load = formatLoad(ex.suggested_load_value, ex.suggested_load_type);
                const rpe =
                  ex.target_rpe_low != null && ex.target_rpe_high != null
                    ? `RPE ${ex.target_rpe_low}–${ex.target_rpe_high}`
                    : null;
                return (
                  <div
                    key={ei}
                    className="border-b border-hairline py-3 last:border-b-0"
                  >
                    <p className="text-sm font-semibold text-ink">{ex.exercise}</p>
                    <p className="tnum mt-0.5 text-xs text-muted">
                      {(
                        [
                          ex.prescribed_sets != null && ex.rep_scheme
                            ? `${ex.prescribed_sets} × ${ex.rep_scheme}`
                            : ex.rep_scheme,
                          load ? (
                            <strong key="load" className="font-bold text-ink">
                              {load}
                            </strong>
                          ) : null,
                          rpe,
                        ] as React.ReactNode[]
                      )
                        .filter(Boolean)
                        .map((part, pi) => (
                          <span key={pi}>
                            {pi > 0 ? " · " : ""}
                            {part}
                          </span>
                        ))}
                    </p>
                    {ex.suggested_load_type &&
                    ex.suggested_load_type !== "bodyweight" &&
                    ex.suggested_load_type !== "none" &&
                    ex.suggested_load_type !== "time_min" ? (
                      <div className="mt-2">
                        <TextField
                          value={
                            ex.suggested_load_value != null
                              ? String(ex.suggested_load_value)
                              : ""
                          }
                          onChange={(v) =>
                            editExercise(di, ei, {
                              suggested_load_value:
                                v.trim() === "" ? null : Number(v) || null,
                            })
                          }
                          inputMode="decimal"
                          suffix={loadUnitLabel(ex.suggested_load_type)}
                          ariaLabel={`${ex.exercise} load`}
                        />
                      </div>
                    ) : null}
                    {ex.coach_note != null ? (
                      <div className="mt-2">
                        <AutoGrowTextarea
                          value={ex.coach_note}
                          onChange={(v) => editExercise(di, ei, { coach_note: v })}
                          placeholder="Coach note"
                          ariaLabel={`${ex.exercise} coach note`}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {day.exercises.length === 0 ? (
                <p className="pt-2 text-sm font-medium text-muted">Rest day.</p>
              ) : null}
            </div>
          </section>
        ))}
      </div>

      {program.flags.length ? (
        <ul className="mt-4 space-y-1 px-1">
          {program.flags.map((f, i) => (
            <li key={i} className="text-xs font-medium text-muted">
              · {f}
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 pop !rounded-tile px-4 py-3 text-sm font-medium text-ink"
        >
          {error}
        </p>
      ) : null}

      <div className="glass mt-5 px-4 py-3.5">
        <label
          htmlFor="training-notes"
          className="mb-1.5 block text-sm font-bold text-ink"
        >
          Want a different style? Tell Xclr, then regenerate
        </label>
        <AutoGrowTextarea
          value={notes}
          onChange={setNotes}
          placeholder="e.g. Push/Pull/Legs split, big-muscle days early in the week"
          ariaLabel="Training style preference"
        />
        <button
          type="button"
          onClick={() => void saveAndRegenerate()}
          disabled={approving}
          className="btn-secondary mt-2 w-full text-sm"
        >
          Save note &amp; regenerate
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => void build()}
          disabled={approving}
          className="btn-secondary px-5 text-sm"
        >
          Regenerate
        </button>
        <button
          type="button"
          onClick={() => void approve()}
          disabled={approving}
          className="btn-primary btn-lg flex-1"
        >
          {approving ? "Activating…" : "Approve & activate"}
        </button>
      </div>
      <p className="mt-3 text-center text-xs font-medium text-muted">
        {displayName ? `${displayName}, you` : "You"} can tweak loads and notes,
        or change your plan anytime from Goals.
      </p>
    </main>
  );
}
