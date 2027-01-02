"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveFocus } from "@/app/(app)/profile/focus/actions";
import { Body3D, type BodySide } from "@/components/app/body-3d";
import { TurnSwitch, type Turn } from "@/components/app/figure-form";
import { FIGURE_LABEL, type Figure } from "@/lib/figure";
import { MAX_FOCUS, focusNames, restLine, sameFocus, savedLine, type Resting } from "@/lib/focus";
import type { FocusData } from "@/lib/focus-data";
import { PARTS, type Part } from "@/lib/muscle-parts";

const BEHIND: readonly Part[] = ["Back", "Triceps", "Glutes", "Hamstrings", "Calves"];

// An injury resting a picked muscle.
export function RestNote({ resting }: { resting: Resting[] }) {
  return (
    <div role="status" className={resting.length ? "panel flex flex-col gap-1 p-4" : "-mt-4"}>
      {resting.map((r) => (
        <p key={r.part} className="text-sm text-ink">
          {restLine(r)}
        </p>
      ))}
    </div>
  );
}

export function FocusForm({ data, figure }: { data: FocusData; figure: Figure | null }) {
  const router = useRouter();
  const [stored, setStored] = useState(data.picked);
  const [pick, setPick] = useState(data.picked);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<BodySide>("front");
  const [turn, setTurn] = useState<Turn | undefined>();
  const [broken, setBroken] = useState(false);

  const same = sameFocus(pick, stored);
  const toggle = (p: Part) => {
    if (busy) return;
    setDone(null);
    setError(null);
    const on = pick.includes(p);
    if (!on && pick.length >= MAX_FOCUS) {
      setFull(true);
      return;
    }
    setFull(false);
    setPick(PARTS.filter((x) => (x === p ? !on : pick.includes(x))));
    if (!on) setTurn((t) => ({ to: BEHIND.includes(p) ? "back" : "front", n: (t?.n ?? 0) + 1 }));
  };
  async function save() {
    if (busy || same) return;
    setFull(false);
    setBusy(true);
    setError(null);
    try {
      const r = await saveFocus(pick);
      if (r.ok) {
        setStored(r.parts);
        setDone(savedLine(r.parts, data.waiting));
        router.refresh();
      } else setError(r.error);
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    }
    setBusy(false);
  }
  const body = figure && !broken;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-[52px] items-start justify-between gap-3">
        <div role="status" className="min-w-0">
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">{pick.length ? focusNames(pick) : "Pick one or two"}</h2>
          <p className="text-sm text-muted">
            {full ? "Two at most. Take one off first." : body ? "Tap the body or a name" : "Tap a name"}
          </p>
        </div>
        {body ? <TurnSwitch facing={facing} onTurn={setTurn} /> : null}
      </div>
      {figure ? (
        <Body3D
          figure={figure}
          today={pick}
          side={turn}
          onSide={setFacing}
          onState={(s) => setBroken(s === "failed")}
          onPick={(p) => p && toggle(p)}
          label={`3D body, ${FIGURE_LABEL[figure].toLowerCase()}, with the muscles you picked lit up. You can pick them with the buttons below.`}
        />
      ) : null}
      <div role="group" aria-label="Muscles" className="grid grid-cols-2 gap-2">
        {PARTS.map((p) => {
          const on = pick.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p)}
              className={`flex min-h-[48px] items-center justify-between rounded-control border px-3.5 text-left text-sm font-semibold text-ink ${on ? "border-green bg-green-soft" : "border-control-border"}`}
            >
              {p}
              {on ? (
                <span aria-hidden="true" className="text-green">
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <RestNote resting={data.resting.filter((r) => pick.includes(r.part))} />
      <div className="flex flex-col gap-2">
        <button type="button" aria-disabled={busy || same} onClick={() => void save()} className={`btn-primary btn-lg w-full ${same ? "opacity-50" : ""}`}>
          {busy ? "Saving…" : same && done ? "Saved" : "Save"}
        </button>
        <p role="status" className="text-sm text-ink">
          {done}
        </p>
        {done && data.waiting ? (
          <Link href="/workout/review" className="btn-text self-start text-sm">
            Open Review
          </Link>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm font-semibold text-ember-text">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
