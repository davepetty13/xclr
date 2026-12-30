"use client";

// Train's day and everything inside a workout (v4.0). Four views, one at a
// time: the day's list, one exercise, the rest timer, and the finish screen.
// The order of the exercises never changes. Rules that stay: the planned weight
// is only shown; a set is saved only by the button that names its weight and
// reps, and reps start empty on a first set. Nothing reaches the database until
// Finish session; until then it lives in a draft on this phone.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { logSession, type SetInput } from "@/app/(app)/workout/actions";
import { saveRest } from "@/app/(app)/profile/look-actions";
import { formatLoad, type LoadType } from "@/lib/program-schema";
import { getSessionShare } from "@/app/(app)/workout/share-actions";
import { ShareSheet } from "@/components/app/share-sheet";
import type { ShareBundle } from "@/lib/share-cards";
import { ExerciseHelp } from "@/components/app/exercise-demo";
import { RestTimer, type Rest } from "@/components/app/rest-timer";
import { Check, Chevron, Orb, Ring, RowText } from "@/components/app/ui";
import { useEndBeep } from "@/components/app/clock-hooks";
import { TimerRow, WorkTimer, minutesDone, type Work } from "@/components/app/work-timer";
import { workoutLine, type LineMode } from "@/lib/coach-lines";
import { primeAudio } from "@/lib/beep";
import type { RestPrefs } from "@/lib/look";
import { saveCheck } from "@/lib/rep-checks";
import type { CameraSet } from "@/components/app/rep-camera";

// Loaded on the first tap: most sets are typed.
const CountReps = dynamic(() => import("@/components/app/count-reps").then((m) => m.CountReps), { ssr: false });

export type LogExercise = {
  // Row key for this day's list: the program_exercise id, a "This week only"
  // row id, or "home:<id>" for a home swap — so gym and home sets typed for
  // the same slot stay apart in the draft.
  rowKey: string;
  exerciseId: string; // "" = found / added by name when the session is saved
  name: string;
  category: string | null;
  activity?: boolean; // extra activity (minutes only)
  homeFor?: string | null; // gym exercise this home version stands in for
  homeTip?: string | null;
  subline?: string | null; // short muted line ("Same as gym", "Added this week")
  lastTime?: string | null; // "30 kg × 9, 9, 8, 8" from the last session
  prescribed_sets: number | null;
  rep_scheme: string | null;
  suggested_load_value: number | null;
  suggested_load_type: LoadType | null;
  target_rpe_low: number | null;
  target_rpe_high: number | null;
  coach_note: string | null;
  countKey?: string | null; // the camera can count this move (lib/rep-count.ts)
};

type Cell = { load: string; reps: string; rpe: string };
const EMPTY: Cell = { load: "", reps: "", rpe: "" };

const isTimed = (ex: LogExercise) => ex.suggested_load_type === "time_min";
const setCount = (ex: LogExercise) => Math.max(1, ex.prescribed_sets ?? 1);
const unitOf = (ex: LogExercise) =>
  ex.suggested_load_type === "time_min"
    ? "min"
    : ex.suggested_load_type === "per_side_kg"
      ? "kg/side"
      : ex.suggested_load_type === "assist_kg"
        ? "kg assist"
        : ex.suggested_load_type === "bodyweight"
          ? "kg added"
          : "kg";
// Holds: the reps box means seconds.
const isHold = (ex: LogExercise) => /\d\s*(s|secs?|seconds?)\b/i.test(ex.rep_scheme ?? "");
const firstNumber = (s: string | null) => Number((s ?? "").replace(/^\d+\s*[x×]\s*/i, "").match(/\d+/)?.[0] ?? 0);
const num = (v: string) => (v.trim() === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
// What reaches the database for one typed set; null = nothing to save. The
// screens use this same check, so a set shown as logged is always saved.
function toSaved(ex: LogExercise, c: Cell | undefined): { load: number | null; reps: number | null; rpe: number | null } | null {
  if (!c) return null;
  const load = num(c.load) || null;
  const reps = Math.round(num(c.reps) ?? 0) || null;
  if (isTimed(ex) ? load == null : load == null && reps == null) return null;
  return { load, reps, rpe: num(c.rpe) || null };
}
const tidy = (n: number) => String(Math.round(n * 100) / 100);

// "30 kg × 10", "12 reps", "20 min", "45 s"
function setWords(ex: LogExercise, c: Cell): string {
  const load = c.load.trim() !== "" ? `${c.load.trim()} ${unitOf(ex)}` : "";
  const r = c.reps.trim();
  if (isTimed(ex)) return [load, r && `× ${r}`].filter(Boolean).join(" ");
  const reps = r ? (isHold(ex) ? `${r} s` : load ? r : `${r} rep${r === "1" ? "" : "s"}`) : "";
  return [load, reps].filter(Boolean).join(" × ");
}
const scheme = (ex: LogExercise) =>
  ex.prescribed_sets && ex.rep_scheme ? `${ex.prescribed_sets} × ${ex.rep_scheme}` : ex.rep_scheme;

export function LogSession({
  userId,
  dayId,
  dayTitle,
  daySub,
  type,
  exercises,
  rest: restPrefs,
  home = false,
  isDone = false,
  lines,
}: {
  userId: string;
  dayId: string;
  dayTitle: string; // "Upper A"
  daySub: string | null; // "Push"
  type: string | null;
  exercises: LogExercise[];
  rest: RestPrefs;
  home?: boolean; // "Train at home" is on (saved in the draft too)
  isDone?: boolean; // this day is already logged this week
  lines: { mode: LineMode; name: string | null }; // coach comments
}) {
  const router = useRouter();
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Share card for the session just logged (numbers re-read from the saved rows).
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [shareBundle, setShareBundle] = useState<ShareBundle | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const shareBtnRef = useRef<HTMLButtonElement>(null);
  const closeShare = useCallback(() => {
    setShareOpen(false);
    shareBtnRef.current?.focus();
  }, []);
  // Values being typed for the next set (or a set being fixed). Not logged yet.
  const [entries, setEntries] = useState<Record<string, Cell>>({});
  const [editing, setEditing] = useState<{ row: string; set: number } | null>(null);
  // "This set / 2 sets / All 3 left": how many sets the button logs.
  const [multi, setMulti] = useState(1);
  const [rest, setRest] = useState<Rest | null>(null);
  // Countdown for a set in minutes (a walk). Saved in the draft like the rest.
  const [work, setWork] = useState<Work | null>(null);
  const [praise, setPraise] = useState<string | null>(null);
  // Camera rep counter: open for this set, and what it counted (this phone only).
  const [counting, setCounting] = useState<string | null>(null); // the set it is open for
  const [counted, setCounted] = useState<Record<string, CameraSet>>({});
  const countBtnRef = useRef<HTMLButtonElement>(null);
  const [restAuto, setRestAuto] = useState(restPrefs.auto);
  const [loaded, setLoaded] = useState(false);
  // The exercise as it was when its first set was logged. Turning Train at home
  // on, or swapping an exercise, changes the list; sets already done stay.
  const [done0, setDone0] = useState<Record<string, { ex: LogExercise; home: boolean }>>({});

  // Which view: ?ex=2 (third exercise), ?ex=finish, or the list. Kept in the
  // address so the phone's back gesture goes back to the list.
  const params = useSearchParams();
  const exParam = params.get("ex");
  const finishing = exParam === "finish";
  const exIdx =
    exParam != null && /^\d{1,2}$/.test(exParam) && Number(exParam) < exercises.length ? Number(exParam) : null;
  const headRef = useRef<HTMLHeadingElement>(null);
  const listScroll = useRef(0);
  const fromList = useRef(false);

  const go = (to: number | "finish" | null) => {
    setEditing(null);
    setMulti(1);
    if (to === null) {
      if (fromList.current) {
        fromList.current = false;
        window.history.back();
      } else window.history.replaceState(null, "", `/workout?day=${dayId}`);
      return;
    }
    const url = `/workout?day=${dayId}&ex=${to}`;
    if (exParam == null) {
      listScroll.current = window.scrollY;
      fromList.current = true;
      window.history.pushState(null, "", url);
    } else window.history.replaceState(null, "", url);
  };
  // New screen → top of the page, heading focused. Back to the list → where you were.
  const lastView = useRef(exParam);
  useEffect(() => {
    if (lastView.current === exParam) return;
    lastView.current = exParam;
    setCounting(null); // leaving the exercise closes the camera for good
    if (exParam == null) {
      fromList.current = false;
      window.scrollTo(0, listScroll.current);
    } else {
      window.scrollTo(0, 0);
      headRef.current?.focus({ preventScroll: true });
    }
  }, [exParam]);

  // Draft survives a mobile reload / tab switch until the session is submitted.
  const draftKey = `xclr-draft-workout-${userId}-${dayId}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw) as {
          cells?: Record<string, Cell>;
          entries?: Record<string, Cell>;
          note?: string;
          rest?: Rest | null;
          work?: Work | null;
          done0?: Record<string, { ex: LogExercise; home: boolean }>;
        };
        if (d.cells) setCells(d.cells);
        if (d.entries) setEntries(d.entries);
        if (d.done0) setDone0(d.done0);
        if (typeof d.note === "string") {
          setNote(d.note);
          if (d.note.trim()) setNoteOpen(true);
        }
        // A rest that ran out long ago isn't a rest any more.
        if (d.rest && (d.rest.pausedLeft != null || d.rest.end > Date.now() - 10 * 60_000)) setRest(d.rest);
        // A walk you came back to late still counts; one from another day does not.
        if (d.work?.ex && d.work.at > Date.now() - 12 * 60 * 60_000) setWork(d.work);
      }
    } catch {
      // ignore a malformed draft
    }
    setLoaded(true);
  }, [draftKey]);

  useEffect(() => {
    // Not before the saved draft was read, or the empty start would erase it.
    if (!loaded || done) return;
    try {
      // Cells are keyed by row (home rows are "home:…"), so switching Train at
      // home on/off or editing the day keeps every set; `home` records the mode.
      localStorage.setItem(draftKey, JSON.stringify({ cells, entries, note, rest, work, home, done0 }));
    } catch {
      // storage unavailable/full — non-fatal
    }
  }, [loaded, done, draftKey, cells, entries, note, rest, work, home, done0]);

  // Both timers beep when they run out, on any of these views.
  useEndBeep(rest && rest.pausedLeft == null ? rest.end : null);
  useEndBeep(work && work.pausedLeft == null ? work.end : null);

  const key = (peId: string, i: number) => `${peId}:${i}`;

  // Every logged set, in the order of the list; then sets of exercises that are
  // no longer on it (swapped, removed, or done before switching to home).
  function allLogged() {
    const out: { row: string; ex: LogExercise; i: number; v: NonNullable<ReturnType<typeof toSaved>> }[] = [];
    for (const [k, c] of Object.entries(cells)) {
      const at = k.lastIndexOf(":");
      const row = k.slice(0, at);
      const ex = exercises.find((e) => e.rowKey === row) ?? done0[row]?.ex;
      const v = ex ? toSaved(ex, c) : null;
      if (ex && v) out.push({ row, ex, i: Number(k.slice(at + 1)), v });
    }
    const pos = (row: string) => {
      const p = exercises.findIndex((e) => e.rowKey === row);
      return p === -1 ? exercises.length : p;
    };
    return out.sort((a, b) => pos(a.row) - pos(b.row) || a.row.localeCompare(b.row) || a.i - b.i);
  }
  const remember = (ex: LogExercise) => setDone0((d) => (d[ex.rowKey] ? d : { ...d, [ex.rowKey]: { ex, home } }));

  async function finish() {
    // Never finish over a timed set that isn't logged.
    if (work && minutesDone(work) > 0) {
      setError(`Your ${work.ex.name} timer isn't logged yet. Log it or cancel it first.`);
      return;
    }
    setBusy(true);
    setError(null);
    const sets: SetInput[] = allLogged().map(({ ex, i, v }) => ({
      exercise_id: ex.exerciseId,
      // Home swaps are recorded as the exercise actually performed.
      exercise_name: ex.exerciseId ? null : ex.name,
      category: ex.exerciseId ? null : ex.category,
      set_index: i + 1,
      load_value: v.load,
      load_type: ex.suggested_load_type,
      reps: v.reps,
      rpe: v.rpe,
    }));
    // A session counts as "at home" (kept out of gym trends) only when every
    // set was done with Train at home on.
    const atHome = home && allLogged().every(({ row }) => !done0[row] || done0[row].home);
    let r: Awaited<ReturnType<typeof logSession>>;
    try {
      r = await logSession(dayId, type, sets, note, atHome);
    } catch {
      // Dropped connection / server error: nothing is confirmed, keep the draft.
      r = { ok: false, error: "Couldn't reach the server. Your sets are still here — try again." };
    }
    setBusy(false);
    if (r.ok === true) {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // non-fatal
      }
      setRest(null);
      setWork(null);
      setPraise(workoutLine({ ...lines, sets: sets.length, planned: totalSets, turn: new Date().getDate() }));
      setSavedCount(sets.length);
      setSessionId(r.sessionId);
      setDone(true);
      router.refresh();
    } else {
      setError(r.error);
    }
  }

  async function openShare() {
    if (shareBundle) {
      setShareOpen(true);
      return;
    }
    if (!sessionId) return;
    setShareBusy(true);
    setShareError(null);
    try {
      const r = await getSessionShare(sessionId);
      if (r.ok) {
        setShareBundle(r.bundle);
        setShareOpen(true);
      } else setShareError(r.error);
    } catch {
      setShareError("Couldn't reach the server. Try again.");
    }
    setShareBusy(false);
  }

  const isLogged = (ex: LogExercise, i: number) => toSaved(ex, cells[key(ex.rowKey, i)]) != null;
  const loggedSets = (ex: LogExercise) => Array.from({ length: setCount(ex) }, (_, i) => i).filter((i) => isLogged(ex, i));
  const nextOpen = (ex: LogExercise) => Array.from({ length: setCount(ex) }, (_, i) => i).find((i) => !isLogged(ex, i)) ?? null;
  const complete = (ex: LogExercise) => nextOpen(ex) == null;
  // The exercise a minutes timer is on, so the list can lead back to it.
  const timerAt = work ? exercises.findIndex((e) => e.rowKey === work.row && isTimed(e) && nextOpen(e) === work.set) : -1;
  const timerRow = work ? (
    <TimerRow
      work={work}
      onOpen={timerAt >= 0 ? () => go(timerAt) : null}
      onLog={(m) => {
        setDone0((d) => (d[work.row] ? d : { ...d, [work.row]: { ex: work.ex, home: work.home } }));
        setCells((all) => ({ ...all, [key(work.row, work.set)]: { load: String(m), reps: "", rpe: "" } }));
        setWork(null);
        setError(null);
      }}
      onCancel={() => {
        setWork(null);
        setError(null);
      }}
    />
  ) : null;
  const focusTop = () => setTimeout(() => headRef.current?.focus({ preventScroll: true }), 0);
  const totalSets = exercises.reduce((n, e) => n + setCount(e), 0);
  const totalLogged = exercises.reduce((n, e) => n + loggedSets(e).length, 0);
  const everySet = allLogged();
  const extras = everySet.filter(({ row }) => !exercises.some((e) => e.rowKey === row));
  const exDone = exercises.filter(complete).length;
  const started = everySet.length > 0 || note.trim() !== "";
  // After exercise i: the next one with sets left, in order, then from the top.
  const nextExercise = (i: number): number | null => {
    for (let k = 1; k < exercises.length; k++) {
      const j = (i + k) % exercises.length;
      if (!complete(exercises[j])) return j;
    }
    return null;
  };

  const restPrefToggle = (on: boolean) => {
    setRestAuto(on);
    void saveRest({ auto: on, seconds: restPrefs.seconds }).then(
      (r) => {
        if (!r.ok) setError(r.error);
      },
      () => setError("That didn't save. Check your connection and try again.")
    );
  };

  const noteField = (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-semibold text-ink" htmlFor="session-note">
        Session note <span className="font-normal text-muted">optional</span>
      </label>
      <textarea
        id="session-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        maxLength={1000}
        placeholder="Felt strong, or wrist a bit sore"
        className="field w-full resize-none py-3 placeholder:text-muted"
      />
      <p className="text-xs text-muted">Your coach reads this in the weekly review.</p>
    </div>
  );
  const errorLine = error ? (
    <p role="alert" className="text-sm font-semibold text-ember-text">
      {error}
    </p>
  ) : null;

  const backBar = (title: string, sub: string, right: string) => (
    <header className="flex min-h-[44px] items-center gap-1">
      <button type="button" onClick={() => go(null)} aria-label={`Back to ${dayTitle}`} className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-ink">
        <Chevron dir="left" />
      </button>
      <div className="min-w-0 flex-1">
        <h1 ref={headRef} tabIndex={-1} className="font-sans text-base font-bold leading-tight text-ink outline-none">
          {title}
        </h1>
        <p className="tnum text-xs text-muted">{sub}</p>
      </div>
      <span className="tnum shrink-0 text-xs text-muted">{right}</span>
    </header>
  );

  // ── Saved ────────────────────────────────────────────────────────────────
  if (done) {
    return (
      <div data-view="focus" className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 pt-6">
          <div role="status">
            <p className="tnum font-display text-hero font-bold tracking-[-0.02em] text-ink">{savedCount}</p>
            <p className="text-base text-muted">set{savedCount === 1 ? "" : "s"} saved</p>
          </div>
          <Ring arcs={[{ pct: 1, color: "green" }]} label="Session saved">
            <span className="text-green">
              <Check />
            </span>
          </Ring>
        </div>
        <div>
          <p className="font-display text-xl font-bold text-ink">Session logged</p>
          <p className="mt-1 text-sm text-muted">It&apos;s in your history and feeds next week&apos;s review.</p>
        </div>
        {praise ? (
          <div className="flex items-start gap-3">
            <Orb />
            <p className="min-w-0 pt-0.5 text-base text-ink">
              <span className="sr-only">Your coach: </span>
              {praise}
            </p>
          </div>
        ) : null}
        {sessionId ? (
          <button ref={shareBtnRef} type="button" aria-haspopup="dialog" onClick={() => void openShare()} disabled={shareBusy} className="btn-primary btn-lg w-full">
            {shareBusy ? "Getting your numbers…" : "Share this session"}
          </button>
        ) : null}
        <Link
          href="/workout"
          onClick={() => {
            setDone(false);
            setCells({});
            setEntries({});
            setDone0({});
            setSessionId(null);
            setShareBundle(null);
            setNote("");
            setNoteOpen(false);
          }}
          className="btn-secondary w-full"
        >
          Back to Train
        </Link>
        {shareError ? (
          <p role="alert" className="text-sm font-semibold text-ember-text">
            {shareError}
          </p>
        ) : null}
        {shareOpen && shareBundle ? <ShareSheet bundle={shareBundle} initialTab="session" onClose={closeShare} /> : null}
      </div>
    );
  }

  // ── Finish ───────────────────────────────────────────────────────────────
  if (finishing) {
    const withSets = exercises.map((e, i) => ({ e, i, sets: everySet.filter((x) => x.row === e.rowKey).map((x) => x.i) }));
    const left = totalSets - totalLogged;
    return (
      <div data-view="focus" className="flex flex-col gap-4">
        {backBar([dayTitle, daySub].filter(Boolean).join(" · "), left ? `${left} set${left === 1 ? "" : "s"} not logged` : "All sets logged", `${exDone} of ${exercises.length}`)}
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="tnum font-display text-hero font-bold tracking-[-0.02em] text-ink">{everySet.length}</p>
            <p className="text-base text-muted">set{everySet.length === 1 ? "" : "s"} done</p>
          </div>
          <Ring arcs={[{ pct: exDone / exercises.length, color: "green" }]} label={`${exDone} of ${exercises.length} exercises done`}>
            {exDone}/{exercises.length}
          </Ring>
        </div>
        <ul className="border-t border-hairline">
          {withSets.map(({ e, i, sets }) => (
            <li key={e.rowKey} className="border-b border-hairline">
              <button type="button" onClick={() => go(i)} className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left">
                <span className="min-w-0 text-base text-ink">{e.name}</span>
                <span className="tnum shrink-0 text-right text-xs text-muted">{sets.length ? summary(e, sets.map((k) => cells[key(e.rowKey, k)])) : "Not logged"}</span>
              </button>
            </li>
          ))}
          {Array.from(new Set(extras.map((x) => x.row))).map((row) => {
            const mine = extras.filter((x) => x.row === row);
            return (
              <li key={row} className="flex min-h-[48px] items-center justify-between gap-3 border-b border-hairline py-2">
                <span className="min-w-0 text-base text-ink">
                  {mine[0].ex.name}
                  <span className="block text-xs text-muted">Done before you changed the list. Still saved.</span>
                </span>
                <span className="tnum shrink-0 text-right text-xs text-muted">{summary(mine[0].ex, mine.map((x) => cells[key(row, x.i)]))}</span>
              </li>
            );
          })}
        </ul>
        {timerRow}
        {noteField}
        {errorLine}
        <button type="button" onClick={() => void finish()} disabled={busy || !started} className="btn-primary btn-lg w-full">
          {busy ? "Saving…" : "Finish session"}
        </button>
        <p className="text-center text-xs text-muted">{started ? "You can share it after you finish." : "Log at least one set first."}</p>
      </div>
    );
  }

  // ── One exercise ─────────────────────────────────────────────────────────
  if (exIdx != null) {
    const ex = exercises[exIdx];
    const count = setCount(ex);
    const open = nextOpen(ex);
    const next = nextExercise(exIdx);
    const nextEx = next != null ? exercises[next] : null;
    const pos = `${exIdx + 1} of ${exercises.length}`;
    const logged = loggedSets(ex);

    // Rest: takes over the exercise screen until you're ready.
    if (rest && rest.row === ex.rowKey && !editing && (open != null || nextEx)) {
      const target = open != null ? ex : nextEx;
      const idx = target ? (nextOpen(target) ?? 0) : 0;
      const d = target ? startValues(target, idx) : EMPTY;
      const nextLine = target
        ? [target.suggested_load_type === "none" || d.load === "" ? "" : `${d.load} ${unitOf(target)}`, isTimed(target) ? "" : (target.rep_scheme ?? "")].filter(Boolean).join(" × ")
        : "";
      return (
        <div data-view="focus" className="flex flex-col gap-4">
          {backBar(ex.name, `Set ${rest.set + 1} of ${count} done`, pos)}
          <RestTimer
            rest={rest}
            setRest={setRest}
            nextLabel={open != null ? `Next · set ${open + 1} of ${count}` : `Next · ${nextEx?.name ?? ""}`}
            nextLine={nextLine}
            readyLabel={open != null ? `I'm ready, start set ${open + 1}` : "I'm ready, next exercise"}
            onReady={() => {
              primeAudio();
              setRest(null);
              if (open == null && next != null) go(next);
              else window.scrollTo(0, 0);
            }}
            undoLabel={`Undo set ${rest.set + 1}`}
            onUndo={() => {
              const k = key(ex.rowKey, rest.set);
              const was = cells[k];
              setCells((c) => {
                const n = { ...c };
                delete n[k];
                return n;
              });
              if (was) setEntries((e) => ({ ...e, [k]: was }));
              setRest(null);
            }}
            auto={restAuto}
            onAuto={restPrefToggle}
            defaultSeconds={restPrefs.seconds}
          />
          {errorLine}
        </div>
      );
    }

    const editingSet = editing?.row === ex.rowKey ? editing.set : null;
    const cur = editingSet ?? open;
    const k = cur != null ? key(ex.rowKey, cur) : "";
    const c: Cell = cur == null ? (cells[key(ex.rowKey, count - 1)] ?? EMPTY) : (entries[k] ?? (editingSet != null ? (cells[k] ?? EMPTY) : startValues(ex, cur)));
    const patch = (p: Partial<Cell>) => setEntries((e) => ({ ...e, [k]: { ...c, ...p } }));
    const timed = isTimed(ex);
    const hold = isHold(ex);
    const showLoad = ex.suggested_load_type !== "none";
    const ready = timed ? (num(c.load) ?? 0) > 0 : (num(c.reps) ?? 0) > 0;
    const openSets = Array.from({ length: count }, (_, i) => i).filter((i) => !isLogged(ex, i));
    const n = editingSet != null ? 1 : Math.min(multi, openSets.length);
    const fill = openSets.slice(0, n);
    const words = setWords(ex, c) + (c.rpe.trim() ? ` · RPE ${c.rpe.trim()}` : "");
    const buttonLabel =
      cur == null
        ? ""
        : !ready
          ? timed
            ? "Add your minutes to log"
            : hold
              ? "Add your seconds to log"
              : "Add your reps to log"
          : editingSet != null
            ? `Save set ${cur + 1} · ${words}`
            : n > 1
              ? `Log ${n} sets · ${words}`
              : `Log set ${cur + 1} · ${words}`;

    // minutes: from the timer, instead of what is in the box.
    const log = (minutes?: number) => {
      if (cur == null || (!ready && minutes == null)) return;
      primeAudio(); // iPhone: sound only starts from a tap
      const clean: Cell = { load: minutes != null ? String(minutes) : num(c.load) != null ? c.load.trim() : "", reps: c.reps.trim(), rpe: num(c.rpe) != null ? c.rpe.trim() : "" };
      const targets = editingSet != null ? [editingSet] : minutes != null ? [cur] : fill;
      if (work?.row === ex.rowKey) setWork(null);
      remember(ex);
      const cam = counted[k];
      setCounted({}); // used up: undoing or redoing this set starts clean
      if (cam && editingSet == null) saveCheck({ move: ex.name, camera: cam.reps.length, real: Math.round(num(c.reps) ?? 0), skipped: cam.skipped, fps: cam.fps, slow: cam.slow });
      setCells((all) => {
        const out = { ...all };
        for (const i of targets) out[key(ex.rowKey, i)] = { ...clean };
        return out;
      });
      setEntries((e) => {
        const out = { ...e };
        for (const i of targets) delete out[key(ex.rowKey, i)];
        return out;
      });
      setMulti(1);
      setError(null);
      if (editingSet != null) {
        setEditing(null);
        return;
      }
      const moreHere = openSets.length > targets.length;
      // One set done and more to come → rest. Several at once were already done.
      if (restAuto && targets.length === 1 && !timed && (moreHere || next != null)) {
        setRest({ row: ex.rowKey, set: cur, len: restPrefs.seconds, end: Date.now() + restPrefs.seconds * 1000, pausedLeft: null });
        window.scrollTo(0, 0);
      }
    };

    const reps = ex.rep_scheme;
    const showNumber = showLoad && (c.load.trim() !== "" || timed);
    const big = showNumber ? c.load.trim() || "0" : (reps ?? (c.reps || "—")).replace(/\s*(each|per)\s*(side|leg|arm).*$/i, "");
    const bigSub = timed
      ? ["minutes", reps].filter(Boolean).join(" · ")
      : showNumber
        ? [unitOf(ex), reps ? `aim for ${reps}${hold || /[a-z]/i.test(reps) ? "" : " reps"}` : ""].filter(Boolean).join(" · ")
        : hold || /[a-z]/i.test(reps ?? "")
          ? /side|leg|arm/i.test(reps ?? "")
            ? "each side"
            : "to aim for"
          : "reps to aim for";
    const rpeHint = ex.target_rpe_low != null && ex.target_rpe_high != null ? `RPE ${ex.target_rpe_low}–${ex.target_rpe_high}` : "RPE";

    // Timer running for this set: it takes over until you log or cancel.
    if (work && timed && cur != null && editingSet == null && work.row === ex.rowKey && work.set === cur) {
      return (
        <div data-view="focus" className="flex flex-col gap-4">
          {backBar(ex.name, `Set ${cur + 1} of ${count}`, pos)}
          <WorkTimer
            work={work}
            setWork={setWork}
            onLog={(m) => {
              log(m);
              focusTop();
            }}
            onCancel={() => {
              setWork(null);
              setError(null);
              focusTop();
            }}
            focusTop={focusTop}
          />
          {ex.coach_note ? (
            <div className="flex items-start gap-3 border-t border-hairline pt-4">
              <Orb />
              <p className="min-w-0 pt-0.5 text-sm text-ink">
                <span className="sr-only">Your coach: </span>
                {ex.coach_note}
              </p>
            </div>
          ) : null}
          {errorLine}
        </div>
      );
    }

    return (
      <div data-view="focus" className="flex flex-col gap-4">
        {backBar(ex.name, cur != null ? `Set ${cur + 1} of ${count}${editingSet != null ? " · fixing" : ""}` : `All ${count} set${count === 1 ? "" : "s"} done`, pos)}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`tnum font-display font-bold tracking-[-0.02em] text-ink ${big.length > 5 || /[–-]/.test(big) ? "text-3xl" : "text-hero"}`}>{big}</p>
            <p className="text-base text-muted">{bigSub}</p>
          </div>
          <Ring arcs={[{ pct: logged.length / count, color: "green" }]} label={`${logged.length} of ${count} sets logged`}>
            {logged.length}/{count}
          </Ring>
        </div>

        {ex.homeFor ? (
          <p className="text-xs text-muted">
            Home swap for <strong className="font-semibold text-ink">{ex.homeFor}</strong>
            {ex.homeTip ? ` · ${ex.homeTip}` : ""}
          </p>
        ) : ex.subline ? (
          <p className="text-xs text-muted">{ex.subline}</p>
        ) : null}

        {cur != null ? (
          <>
            <div className="border-t border-hairline">
              {showLoad ? (
                <Stepper
                  label={timed ? "Minutes" : "Weight"}
                  hint={timed ? null : unitOf(ex)}
                  value={c.load}
                  decimal
                  max={1000}
                  step={timed || ex.suggested_load_type === "per_side_kg" ? 1 : 2.5}
                  startAt={ex.suggested_load_value ?? (timed ? 10 : 2.5)}
                  ariaLabel={`${ex.name} set ${cur + 1} ${timed ? "minutes" : `weight, ${unitOf(ex)}`}`}
                  onChange={(v) => patch({ load: v })}
                />
              ) : null}
              {!timed ? (
                <Stepper
                  label={hold ? "Seconds" : "Reps"}
                  hint={null}
                  value={c.reps}
                  max={1000}
                  step={hold ? 5 : 1}
                  startAt={firstNumber(reps) || (hold ? 30 : 8)}
                  ariaLabel={`${ex.name} set ${cur + 1} ${hold ? "seconds" : "reps"}`}
                  onChange={(v) => patch({ reps: v })}
                />
              ) : null}
              <Stepper
                label="Effort"
                hint={rpeHint}
                value={c.rpe}
                decimal
                min={1}
                max={10}
                step={1}
                startAt={ex.target_rpe_low ?? 7}
                ariaLabel={`${ex.name} set ${cur + 1} effort, RPE 1 to 10, optional`}
                onChange={(v) => patch({ rpe: v })}
              />
            </div>
            {ex.countKey && !timed && !hold && editingSet == null ? (
              <div className="flex flex-col gap-1">
                <button
                  ref={countBtnRef}
                  type="button"
                  onClick={() => {
                    primeAudio();
                    // The tap is what lets an iPhone speak later on.
                    if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
                    setCounting(k);
                  }}
                  className="btn-secondary w-full gap-2"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-green">
                    <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7.5 12.5h9M12 12.5v3l-2 3M12 15.5l2 3" />
                    <circle cx="12" cy="8.5" r="1.8" />
                  </svg>
                  {counted[k] ? "Count again" : "Count my reps"}
                </button>
                <p role="status" className="text-center text-xs text-muted">
                  {counted[k]
                    ? `Camera counted ${counted[k].reps.length}${counted[k].skipped ? `, skipped ${counted[k].skipped}` : ""}. Fix the reps if it's wrong. ${counted[k].said ?? ""}`
                    : null}
                </p>
                {counting === k ? (
                  <CountReps
                    moveKey={ex.countKey}
                    title={ex.name}
                    goal={reps}
                    eachSide={/\b(each|per)\b/i.test(reps ?? "")}
                    onClose={() => {
                      setCounting(null);
                      setTimeout(() => countBtnRef.current?.focus(), 0);
                    }}
                    onDone={(s) => {
                      setCounting(null);
                      setCounted((all) => ({ ...all, [k]: s }));
                      // Only fills the box. The set is saved by the Log button, like always.
                      if (s.reps.length) patch({ reps: String(s.reps.length) });
                      setTimeout(() => countBtnRef.current?.focus(), 0);
                    }}
                  />
                ) : null}
              </div>
            ) : null}
            {editingSet == null && openSets.length > 1 ? (
              <div role="group" aria-label="How many sets to log like this" className="seg">
                {openSets.map((_, i) => {
                  const v = i + 1;
                  const all = v === openSets.length;
                  const label = openSets.length <= 3 ? (v === 1 ? "This set" : all ? (v === 2 ? "Both left" : `All ${v} left`) : `${v} sets`) : all ? `All ${v}` : v === 1 ? "1 set" : `${v}`;
                  return (
                    <button key={v} type="button" aria-pressed={n === v} aria-label={v === 1 ? "This set" : `${v} sets the same`} onClick={() => setMulti(v)} className="tnum whitespace-nowrap">
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {timed && editingSet == null && work ? (
              <button type="button" className="btn-secondary w-full" onClick={() => go(timerAt >= 0 ? timerAt : null)}>
                Your {work.ex.name} timer is still on
              </button>
            ) : timed && editingSet == null && ready ? (
              <button
                type="button"
                className="btn-primary btn-lg w-full"
                onClick={() => {
                  primeAudio();
                  const len = Math.min(600, num(c.load) ?? 0) * 60;
                  setWork({ row: ex.rowKey, set: cur, len, end: Date.now() + len * 1000, pausedLeft: null, at: Date.now(), ex, home });
                  setMulti(1);
                  window.scrollTo(0, 0);
                  focusTop();
                }}
              >
                {openSets.length > 1 ? `Start timer for set ${cur + 1}` : "Start timer"}
              </button>
            ) : null}
            <button type="button" disabled={!ready} onClick={() => log()} className={`${timed && editingSet == null && ready ? "btn-secondary" : "btn-primary btn-lg"} tnum w-full`}>
              {timed && editingSet == null && ready ? `Already done · log ${n > 1 ? `${n} sets · ` : ""}${words}` : buttonLabel}
            </button>
            {editingSet != null ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEntries((e) => {
                      const o = { ...e };
                      delete o[k];
                      return o;
                    });
                    setEditing(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    const drop = (all: Record<string, Cell>) => {
                      const o = { ...all };
                      delete o[k];
                      return o;
                    };
                    setCells(drop);
                    setEntries(drop);
                    setEditing(null);
                  }}
                >
                  Remove set {editingSet + 1}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <button type="button" onClick={() => go(next ?? "finish")} className="btn-primary btn-lg w-full">
            {next != null ? "Next exercise" : "Review and finish"}
          </button>
        )}

        <ExerciseHelp
          key={ex.rowKey}
          name={ex.name}
          follow={
            ex.activity
              ? null
              : {
                  restSeconds: restPrefs.seconds,
                  // The next set not logged yet; null when every set is in.
                  target:
                    open == null
                      ? null
                      : {
                          name: ex.name,
                          setIndex: open,
                          sets: count,
                          repScheme: ex.rep_scheme,
                          plannedLoad: ex.suggested_load_value,
                          unit: unitOf(ex),
                          timedLoad: timed,
                        },
                  // Fills the set the follow-along showed ("Set 2 of 3").
                  onSave: (r, idx) => {
                    if (idx < 0 || idx >= count) return;
                    remember(ex);
                    setCells((all) => ({ ...all, [key(ex.rowKey, idx)]: { load: r.load, reps: r.reps, rpe: r.rpe } }));
                    setEntries((e) => {
                      const o = { ...e };
                      delete o[key(ex.rowKey, idx)];
                      return o;
                    });
                    setEditing(null);
                    setMulti(1);
                  },
                }
          }
        />

        {logged.length || ex.lastTime ? (
          <ul className="border-t border-hairline">
            {logged.map((i) => (
              <li key={i} className="border-b border-hairline">
                <button
                  type="button"
                  aria-label={`Fix set ${i + 1}: ${setWords(ex, cells[key(ex.rowKey, i)])}`}
                  onClick={() => {
                    const k0 = key(ex.rowKey, i);
                    setEntries((e) => ({ ...e, [k0]: cells[k0] })); // always start from what's saved
                    setEditing({ row: ex.rowKey, set: i });
                    setMulti(1);
                    window.scrollTo(0, 0);
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left"
                >
                  <span className="text-sm font-semibold text-ink">Set {i + 1}</span>
                  <span className="tnum flex items-center gap-1.5 text-sm text-muted">
                    {setWords(ex, cells[key(ex.rowKey, i)])}
                    {cells[key(ex.rowKey, i)].rpe ? ` · RPE ${cells[key(ex.rowKey, i)].rpe}` : ""}
                    <span className="text-green">
                      <Check />
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {ex.lastTime ? (
              <li className="flex min-h-[48px] items-center justify-between gap-3 py-2">
                <span className="shrink-0 text-sm font-semibold text-ink">Last time</span>
                <span className="tnum text-right text-sm text-muted">{ex.lastTime}</span>
              </li>
            ) : null}
          </ul>
        ) : null}

        {ex.coach_note ? (
          <div className="flex items-start gap-3 border-t border-hairline pt-4">
            <Orb />
            <p className="min-w-0 pt-0.5 text-sm text-ink">
              <span className="sr-only">Your coach: </span>
              {ex.coach_note}
            </p>
          </div>
        ) : null}

        <div>
          {exercises.length > 1 && exIdx + 1 < exercises.length ? (
            <button type="button" onClick={() => go(exIdx + 1)} className="row">
              <RowText title={`Next: ${exercises[exIdx + 1].name}`} hint={rx(exercises[exIdx + 1])} />
              <span className="text-muted">
                <Chevron />
              </span>
            </button>
          ) : (
            <button type="button" onClick={() => go("finish")} className="row">
              <RowText title="Review and finish" hint={`${totalLogged} of ${totalSets} sets logged`} />
              <span className="text-muted">
                <Chevron />
              </span>
            </button>
          )}
          {noteOpen ? (
            <div className="border-t border-hairline pt-4">{noteField}</div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNoteOpen(true);
                setTimeout(() => document.getElementById("session-note")?.focus(), 0);
              }}
              className="row"
            >
              <RowText title="Add a session note" />
              <span className="text-muted">
                <Chevron />
              </span>
            </button>
          )}
        </div>
        {errorLine}
      </div>
    );
  }

  // ── The day ──────────────────────────────────────────────────────────────
  const upNext = exercises.findIndex((e) => !complete(e));
  const allDone = upNext === -1;
  return (
    <div data-view="list" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className={`font-display font-bold tracking-[-0.02em] text-ink ${dayTitle.length > 11 ? "text-2xl" : "text-3xl"}`}>{dayTitle}</h2>
          <p className="mt-1 text-base text-muted">
            {[daySub, `${exercises.length} exercise${exercises.length === 1 ? "" : "s"}`, `${totalSets} set${totalSets === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {/* Today's exercises, like the words beside it. The week's count is under This week. */}
        {isDone && !totalLogged ? (
          <Ring size={84} arcs={[{ pct: 1, color: "green" }]} label="Done this week">
            <span className="text-green">
              <Check />
            </span>
          </Ring>
        ) : (
          <Ring size={84} arcs={[{ pct: exDone / exercises.length, color: "green" }]} label={`${exDone} of ${exercises.length} exercises done`}>
            {exDone}/{exercises.length}
          </Ring>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          primeAudio();
          go(allDone ? "finish" : upNext);
        }}
        className="btn-primary btn-lg w-full"
      >
        {allDone ? "Finish session" : totalLogged > 0 ? "Continue workout" : isDone ? "Train it again" : "Start workout"}
      </button>
      {started && !allDone ? (
        <button type="button" onClick={() => go("finish")} className="btn-secondary w-full">
          Finish session
        </button>
      ) : null}
      {errorLine}
      {timerRow}

      <ul className="rows">
        {exercises.map((e, i) => {
          const got = loggedSets(e).length;
          const full = got === setCount(e);
          return (
            <li key={e.rowKey}>
              <button type="button" onClick={() => go(i)} className="row">
                <RowText
                  title={e.name}
                  hint={
                    <span className="tnum">
                      {rx(e)}
                      {e.homeFor || e.subline ? <span className="block">{e.homeFor ? `Swap for ${e.homeFor}` : e.subline}</span> : null}
                    </span>
                  }
                />
                {got ? (
                  <span className="tnum flex shrink-0 items-center gap-1 text-sm font-semibold text-green">
                    {full ? <Check /> : null}
                    {got}/{setCount(e)}
                    <span className="sr-only"> sets logged</span>
                  </span>
                ) : null}
                <span className="text-muted">
                  <Chevron />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  // What the next set starts with: the set before it, or the planned weight
  // (shown, not saved) with reps left for you. Effort always starts empty.
  function startValues(ex: LogExercise, i: number): Cell {
    for (let j = i - 1; j >= 0; j--) {
      const p = cells[key(ex.rowKey, j)];
      if (p && isLogged(ex, j)) return { load: p.load, reps: p.reps, rpe: "" };
    }
    return { load: ex.suggested_load_value != null && ex.suggested_load_type !== "none" ? String(ex.suggested_load_value) : "", reps: "", rpe: "" };
  }
}

// "4 × 8–10 · 30 kg"
function rx(ex: LogExercise): React.ReactNode {
  const load = formatLoad(ex.suggested_load_value, ex.suggested_load_type);
  return (
    <>
      {scheme(ex)}
      {scheme(ex) && load ? " · " : ""}
      {load ? <strong className="font-semibold text-ink">{load}</strong> : null}
    </>
  );
}

// "4 × 10 · 30 kg" when every set was the same, else "30 kg × 10, 10, 9".
function summary(ex: LogExercise, sets: Cell[]): string {
  const loads = Array.from(new Set(sets.map((s) => s.load.trim())));
  const reps = sets.map((s) => s.reps.trim()).filter(Boolean);
  const load = loads.length === 1 ? (loads[0] ? `${loads[0]} ${unitOf(ex)}` : "") : `${loads.filter(Boolean).join(", ")} ${unitOf(ex)}`;
  const sameReps = new Set(reps).size === 1 && reps.length === sets.length;
  const r = !reps.length ? `${sets.length} set${sets.length === 1 ? "" : "s"}` : sameReps ? `${sets.length} × ${reps[0]}` : reps.join(", ");
  return [r, load].filter(Boolean).join(" · ");
}

// A row with − and +. Tap the number to type it.
function Stepper({
  label,
  hint,
  value,
  step,
  startAt,
  min = 0,
  max,
  decimal = false,
  ariaLabel,
  onChange,
}: {
  label: string;
  hint: string | null;
  value: string;
  step: number;
  startAt: number; // first tap on − or + when it's empty
  min?: number;
  max: number;
  decimal?: boolean;
  ariaLabel: string;
  onChange: (v: string) => void;
}) {
  const bump = (d: number) => {
    const n = num(value);
    onChange(n == null ? tidy(startAt) : tidy(Math.min(max, Math.max(min, n + d * step))));
  };
  const btn = "grid h-12 w-12 shrink-0 place-items-center rounded-control bg-segment font-display text-xl font-semibold text-ink";
  return (
    <div className="flex min-h-[64px] items-center justify-between gap-2 border-b border-hairline last:border-b-0">
      <span className="min-w-0 text-base font-semibold text-ink">
        {label} {hint ? <span className="whitespace-nowrap text-xs font-normal text-muted">{hint}</span> : null}
      </span>
      <span className="flex shrink-0 items-center">
        <button type="button" aria-label={`Less: ${label.toLowerCase()}`} onClick={() => bump(-1)} className={btn}>
          −
        </button>
        <input
          value={value}
          inputMode={decimal ? "decimal" : "numeric"}
          aria-label={ariaLabel}
          placeholder="–"
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = decimal
                ? e.target.value.replace(",", ".").replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 6)
                : e.target.value.replace(/\D/g, "").slice(0, 4);
            onChange((num(v) ?? 0) > max ? String(max) : v);
          }}
          className="tnum h-12 w-[62px] rounded-control bg-transparent text-center font-display text-xl font-bold text-ink outline-none placeholder:text-muted focus:bg-segment"
        />
        <button type="button" aria-label={`More: ${label.toLowerCase()}`} onClick={() => bump(1)} className={btn}>
          +
        </button>
      </span>
    </div>
  );
}
