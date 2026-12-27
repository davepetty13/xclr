"use client";

import { useEffect, useRef, useState } from "react";
import { Chevron, GroupTitle, RowText } from "@/components/app/ui";
import { Exercise3D } from "@/components/app/exercise-3d";
import { Switch } from "@/components/app/switch";
import { COUNT_MOVES, GROUPS, type CountMove } from "@/lib/rep-count";
import { MOVES_3D } from "@/lib/motion3d/moves";
import { RepCamera, type CameraSet } from "@/components/app/rep-camera";
import { readChecks, saveCheck, writeChecks, type RepCheck } from "@/lib/rep-checks";

export function RepTest({ resting }: { resting: Record<string, string> }) {
  const [move, setMove] = useState<CountMove | null>(null);
  const [camera, setCamera] = useState(false);
  const [aloud, setAloud] = useState(true);
  const [set, setSet] = useState<CameraSet | null>(null);
  const [real, setReal] = useState(0);
  const [find, setFind] = useState("");
  const [results, setResults] = useState<RepCheck[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const openRef = useRef<HTMLButtonElement>(null);
  useEffect(() => setResults(readChecks()), []);

  // Each step starts at its top, and screen readers land there.
  const step = set ? "done" : move ? "setup" : "pick";
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    topRef.current?.focus();
  }, [step]);

  const keep = (next: RepCheck[]) => {
    setResults(next);
    setCopied(null);
    writeChecks(next);
  };
  const save = () => {
    if (!move || !set) return;
    setResults(saveCheck({ move: move.name, camera: set.reps.length, real, skipped: set.skipped, fps: set.fps, slow: set.slow }));
    setCopied(null);
    setSet(null);
    setMove(null);
  };
  const copy = async () => {
    const text = ["Xclr rep counter test", ...results.map((r) => `${r.move}: camera ${r.camera}, real ${r.real}${r.skipped ? `, skipped ${r.skipped}` : ""} (${r.fps} pictures a second${r.slow ? ", slow mode" : ""})`)].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied. Paste it to Claude.");
    } catch {
      setCopied("Couldn't copy here. A screenshot works too.");
    }
  };

  if (step === "done" && move && set) {
    const n = set.reps.length;
    const said = set.said;
    const top = Math.max(...set.reps.map((r) => r.range), 1);
    return (
      <div ref={topRef} tabIndex={-1} className="flex flex-col gap-6 outline-none">
        <div className="text-center">
          <p className="text-sm text-muted">{move.name}: the camera counted</p>
          <p className="tnum font-display text-hero font-bold tracking-[-0.02em] text-ink">{n}</p>
          {set.skipped ? <p className="text-sm text-muted">{set.skipped} skipped, because {set.skipped === 1 ? "it" : "they"} didn&apos;t look like this move.</p> : null}
        </div>
        {n > 1 ? (
          <div>
            <div aria-hidden="true" className="flex h-16 items-end gap-1">
              {set.reps.map((r, i) => (
                <span key={i} className="min-w-0 flex-1 rounded-t-sm bg-green" style={{ height: `${Math.max(8, (r.range / top) * 100)}%` }} />
              ))}
            </div>
            <p className="pt-2 text-xs text-muted">How far each rep went, first to last.</p>
            {said ? <p className="pt-1 text-sm text-ink">{said}</p> : null}
          </div>
        ) : null}
        <section aria-labelledby="real-h">
          <GroupTitle id="real-h">How many did you really do?</GroupTitle>
          <div className="flex items-center justify-center gap-6 py-2">
            <button type="button" aria-label="One less" onClick={() => setReal((x) => Math.max(0, x - 1))} className="btn-secondary h-14 w-14 !px-0 !text-2xl">
              −
            </button>
            <p aria-live="polite" className="tnum min-w-[72px] text-center font-display text-3xl font-bold text-ink">
              {real}
            </p>
            <button type="button" aria-label="One more" onClick={() => setReal((x) => Math.min(200, x + 1))} className="btn-secondary h-14 w-14 !px-0 !text-2xl">
              +
            </button>
          </div>
        </section>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={save} className="btn-primary btn-lg w-full">
            {real === n ? `${n} is right` : `Save: I really did ${real}`}
          </button>
          <button type="button" onClick={() => setSet(null)} className="btn-secondary w-full">
            Throw away and try again
          </button>
        </div>
      </div>
    );
  }

  if (step === "setup" && move) {
    const fig = MOVES_3D.find((m) => m.key === move.key);
    return (
      <div ref={topRef} tabIndex={-1} className="flex flex-col gap-5 outline-none">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">{move.name}</h2>
          <p className="text-sm text-muted">Your phone should see you like this.</p>
        </div>
        {fig ? <Exercise3D key={move.key} move={fig} initialView={move.cam} showHud={false} /> : null}
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-ink marker:text-muted">
          <li>Prop your phone up, screen facing you.{move.floor ? " On its side fits more of you." : ""}</li>
          <li>{move.stand}</li>
          <li>Hold still. It counts 3, 2, 1 and starts by itself.</li>
        </ol>
        <div className="rows">
          <div className="row">
            <RowText title="Count out loud" hint="So you don't have to look" />
            <Switch on={aloud} label="Count out loud" onChange={setAloud} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button
            ref={openRef}
            type="button"
            onClick={() => {
              // The tap is what lets an iPhone speak later on.
              if (aloud && "speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
              setCamera(true);
            }}
            className="btn-primary btn-lg w-full"
          >
            Open the camera
          </button>
          <button type="button" onClick={() => setMove(null)} className="btn-secondary w-full">
            Pick another move
          </button>
          <p className="pt-1 text-center text-xs text-muted">Your video stays on this phone and is never saved. The first time downloads about 10 MB.</p>
        </div>
        {camera ? (
          <RepCamera
            move={move}
            aloud={aloud}
            onAloud={setAloud}
            onClose={() => {
              setCamera(false);
              setTimeout(() => openRef.current?.focus(), 0);
            }}
            onDone={(s) => {
              setCamera(false);
              setSet(s);
              setReal(s.reps.length);
            }}
          />
        ) : null}
      </div>
    );
  }

  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const off = COUNT_MOVES.filter((m) => resting[m.key]);
  const untils = Array.from(new Set(off.map((m) => resting[m.key])));
  return (
    <div ref={topRef} tabIndex={-1} className="flex flex-col gap-6 outline-none">
      <p className="text-sm text-muted">Do a set, count in your head, then tell it the real number. Nothing goes in your training log.</p>
      {results.length ? (
        <section aria-labelledby="checks-h">
          <GroupTitle id="checks-h">Your checks</GroupTitle>
          <div className="rows">
            {results.slice(0, 12).map((r) => (
              <div key={r.at} className="row">
                <RowText title={r.move} hint={`${r.fps} pictures a second${r.slow ? ", slow mode" : ""}`} />
                <span className="tnum shrink-0 text-right text-sm text-ink">
                  <span className={`block font-bold ${r.camera === r.real ? "text-green" : "text-ember-text"}`}>{r.camera === r.real ? "Exact" : `Off by ${Math.abs(r.camera - r.real)}`}</span>
                  <span className="block text-xs text-muted">
                    camera {r.camera}, real {r.real}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-3">
            <button type="button" onClick={copy} className="btn-secondary flex-1">
              Copy results
            </button>
            <button type="button" onClick={() => keep(results.slice(1))} className="btn-secondary flex-1">
              Remove last
            </button>
          </div>
          <p aria-live="polite" className="pt-1 text-xs text-muted">
            {copied}
          </p>
        </section>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold text-ink">
          Find a move <span className="tnum font-normal text-muted">({COUNT_MOVES.length - off.length} to pick from)</span>
        </span>
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Curl, squat, band…" autoComplete="off" className="field" />
      </label>
      {GROUPS.map((g) => {
        const list = COUNT_MOVES.filter((m) => m.group === g && !resting[m.key] && words.every((w) => `${m.name} ${m.gear} ${m.group}`.toLowerCase().includes(w)));
        if (!list.length) return null;
        const id = `g-${g.toLowerCase()}`;
        return (
          <section key={g} aria-labelledby={id}>
            <GroupTitle id={id}>{g}</GroupTitle>
            <div className="rows">
              {list.map((m) => (
                <button key={m.key} type="button" onClick={() => setMove(m)} className="row w-full text-left">
                  <RowText title={m.name} hint={m.gear} />
                  <span className="text-muted">
                    <Chevron />
                  </span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {words.length && !COUNT_MOVES.some((m) => !resting[m.key] && words.every((w) => `${m.name} ${m.gear} ${m.group}`.toLowerCase().includes(w))) ? (
        <p className="text-sm text-muted">The camera can&apos;t count that one yet.</p>
      ) : null}
      {off.length ? (
        <section aria-labelledby="g-rest">
          <GroupTitle id="g-rest">Resting {untils.length === 1 ? untils[0] : "for now"}</GroupTitle>
          <p className="text-sm text-muted">
            {off.slice(0, 6).map((m) => m.name).join(", ")}
            {off.length > 6 ? ` and ${off.length - 6} more` : ""}. Your coach notebook says to leave these alone.
          </p>
        </section>
      ) : null}
    </div>
  );
}
