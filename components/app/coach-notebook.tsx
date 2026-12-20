"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Notebook, NotebookInjury } from "@/lib/coach-notebook";
import { AVOID_TEXT } from "@/lib/coach-notebook";
import { addNote, answerInjuryCheck, editNote, removeHealthItem, removeNote } from "@/app/(app)/profile/notebook/actions";
import { askCoachAgain, updateInjury } from "@/app/(app)/workout/plan-actions";
import { InjuryPrompt } from "@/components/app/injury-prompt";
import { guessInjury } from "@/lib/injury";
import { addDays } from "@/lib/time";

// Coach notebook (v3.20): what the coach always reads before planning.
// Token classes only.

const pretty = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function useRun(refreshDelayMs = 0) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      try {
        const r = await fn();
        if (r.ok) {
          after?.();
          // A confirmation message shows first when the card will leave the page.
          if (refreshDelayMs) setTimeout(() => router.refresh(), refreshDelayMs);
          else router.refresh();
        } else setError(r.error ?? "That didn't work. Try again.");
      } catch {
        setError("That didn't go through. Check your connection and try again.");
      }
    });
  return { pending, error, run };
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-xs font-semibold text-ember-text">
      {error}
    </p>
  ) : null;
}

function SectionHead({ id, title, hint }: { id: string; title: string; hint?: string }) {
  return (
    <div className="px-1 pt-2">
      <h2 id={id} className="text-xs font-bold text-muted">
        {title}
      </h2>
      {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}

// Two taps to remove (health data): "Remove" → "Tap to confirm".
function ConfirmRemove({ pending, onRemove }: { pending: boolean; onRemove: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      disabled={pending}
      className="btn-secondary shrink-0 text-sm"
      onClick={() => (armed ? onRemove() : setArmed(true))}
    >
      {armed ? "Tap to confirm" : "Remove"}
    </button>
  );
}

// ---------- Injuries ----------
function InjuryRow({ inj, today }: { inj: NotebookInjury; today: string }) {
  const { pending, error, run } = useRun();
  const [changing, setChanging] = useState(false);
  const [until, setUntil] = useState(inj.until);
  return (
    <li className="flex flex-col gap-2 border-b border-hairline py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">{inj.title}</p>
          <p className="text-[13px] text-muted">
            {inj.since ? `Since ${pretty(inj.since)} · until ` : "Until "}
            {pretty(inj.until)}
            {inj.checkAnswer === "extend" ? " (extended)" : ""}
          </p>
          {inj.avoid.length ? (
            <p className="text-[13px] font-semibold text-ink">
              {inj.avoid.map((a) => AVOID_TEXT[a] ?? a).join(" · ").replace(/^./, (c) => c.toUpperCase())}
            </p>
          ) : null}
          {inj.notes ? <p className="text-xs italic text-muted">“{inj.notes}”</p> : null}
        </div>
        <span className="mark mark-neutral shrink-0">Injury</span>
      </div>
      {changing ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
            New end date
            <input
              type="date"
              value={until}
              min={addDays(today, 1)}
              max={addDays(today, 365)}
              onChange={(e) => setUntil(e.target.value)}
              className="field text-sm font-normal"
            />
          </label>
          <button
            type="button"
            disabled={pending || !until || until <= today}
            className="btn-primary text-sm"
            onClick={() => run(() => updateInjury(inj.id, { until }), () => setChanging(false))}
          >
            Save
          </button>
          <button type="button" disabled={pending} className="btn-secondary text-sm" onClick={() => setChanging(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} className="btn-secondary text-sm" onClick={() => run(() => updateInjury(inj.id, { healed: true }))}>
            It&apos;s healed
          </button>
          <button type="button" disabled={pending} className="btn-secondary text-sm" onClick={() => setChanging(true)}>
            Change date
          </button>
          <ConfirmRemove pending={pending} onRemove={() => run(() => removeHealthItem(inj.id))} />
        </div>
      )}
      <ErrorLine error={error} />
    </li>
  );
}

function HealthRow({ item }: { item: { id: string; title: string; notes: string | null } }) {
  const { pending, error, run } = useRun();
  return (
    <li className="flex flex-col gap-1.5 border-b border-hairline py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">{item.title}</p>
          {item.notes ? <p className="text-[13px] text-muted">{item.notes}</p> : null}
        </div>
        <ConfirmRemove pending={pending} onRemove={() => run(() => removeHealthItem(item.id))} />
      </div>
      <ErrorLine error={error} />
    </li>
  );
}

// ---------- Preferences / life ----------
type NoteRow = { id: string; title: string; detail: string | null; until: string | null; since?: string | null };

function NoteForm({
  kind,
  today,
  initial,
  onDone,
}: {
  kind: "preference" | "life";
  today: string;
  initial?: NoteRow;
  onDone: () => void;
}) {
  const { pending, error, run } = useRun();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [detail, setDetail] = useState(initial?.detail ?? "");
  const [hasEnd, setHasEnd] = useState(!!initial?.until);
  const [until, setUntil] = useState(initial?.until ?? addDays(today, 28));
  const save = () => {
    const input = { kind, title, detail, until: hasEnd ? until : null, since: initial?.since ?? null };
    run(() => (initial ? editNote(initial.id, input) : addNote(input)), onDone);
  };
  return (
    <div className="flex flex-col gap-2 py-3">
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
        {kind === "preference" ? "What your coach should do (or not do)" : "What's going on"}
        <input
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === "preference" ? "e.g. No burpees" : "e.g. Travelling for work"}
          className="field text-sm font-normal"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
        More detail (optional)
        <input value={detail} maxLength={300} onChange={(e) => setDetail(e.target.value)} className="field text-sm font-normal" />
      </label>
      <p className="text-[11px] text-muted">Injuries and health go under Injuries &amp; limits, they need health info turned on.</p>
      <label className="flex min-h-[44px] items-center gap-2 text-[13px] text-ink">
        <input type="checkbox" checked={hasEnd} onChange={(e) => setHasEnd(e.target.checked)} className="h-5 w-5 accent-green" />
        Only until a date
      </label>
      {hasEnd ? (
        <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
          Until
          <input
            type="date"
            value={until}
            min={today}
            max={addDays(today, 730)}
            onChange={(e) => setUntil(e.target.value)}
            className="field text-sm font-normal"
          />
        </label>
      ) : null}
      <div className="flex gap-2">
        <button type="button" disabled={pending || !title.trim() || (hasEnd && !(until >= today))} className="btn-primary text-sm" onClick={save}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" disabled={pending} className="btn-secondary text-sm" onClick={onDone}>
          Cancel
        </button>
      </div>
      <ErrorLine error={error} />
    </div>
  );
}

function NoteItem({ kind, note, today }: { kind: "preference" | "life"; note: NoteRow; today: string }) {
  const { pending, error, run } = useRun();
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <li className="border-b border-hairline last:border-b-0">
        <NoteForm kind={kind} today={today} initial={note} onDone={() => setEditing(false)} />
      </li>
    );
  return (
    <li className="flex flex-col gap-1.5 border-b border-hairline py-3 last:border-b-0">
      <p className="text-sm font-bold text-ink">{note.title}</p>
      {note.detail ? <p className="text-[13px] text-muted">{note.detail}</p> : null}
      {note.until ? <p className="text-[13px] text-muted">Until {pretty(note.until)}</p> : null}
      <div className="flex gap-2">
        <button type="button" disabled={pending} className="btn-secondary text-sm" onClick={() => setEditing(true)}>
          Edit
        </button>
        <ConfirmRemove pending={pending} onRemove={() => run(() => removeNote(note.id))} />
      </div>
      <ErrorLine error={error} />
    </li>
  );
}

function NoteSection({
  id,
  title,
  hint,
  kind,
  notes,
  today,
  empty,
}: {
  id: string;
  title: string;
  hint: string;
  kind: "preference" | "life";
  notes: NoteRow[];
  today: string;
  empty: string;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <SectionHead id={id} title={title} hint={hint} />
      <div className="glass px-4 py-1">
        {notes.length ? (
          <ul>
            {notes.map((n) => (
              <NoteItem key={n.id} kind={kind} note={n} today={today} />
            ))}
          </ul>
        ) : !adding ? (
          <p className="py-3 text-[13px] text-muted">{empty}</p>
        ) : null}
        {adding ? (
          <NoteForm kind={kind} today={today} onDone={() => setAdding(false)} />
        ) : (
          <button type="button" className="my-1 min-h-[44px] text-left text-sm font-bold text-ink" onClick={() => setAdding(true)}>
            + Add
          </button>
        )}
      </div>
    </section>
  );
}

export function NotebookView({
  nb,
  today,
  suggestion,
}: {
  nb: Notebook;
  today: string;
  suggestion: { note: string; date: string } | null;
}) {
  const [addingInjury, setAddingInjury] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      {suggestion ? <InjuryNoteSuggestion suggestion={suggestion} today={today} hasConsent={nb.consent} /> : null}

      <section aria-labelledby="nb-inj" className="flex flex-col gap-2">
        <SectionHead id="nb-inj" title="Injuries & limits" hint="Hard limits. Every plan leaves these out until the date." />
        <div className="glass px-4 py-1">
          {!nb.consent ? (
            <p className="py-3 text-[13px] text-muted">
              Health info is off. Saving an injury asks first; you can also turn it on in{" "}
              <Link href="/profile" className="font-semibold text-ink underline">
                Profile
              </Link>
              .
            </p>
          ) : nb.injuries.length ? (
            <ul>
              {nb.injuries.map((i) => (
                <InjuryRow key={i.id} inj={i} today={today} />
              ))}
            </ul>
          ) : !addingInjury ? (
            <p className="py-3 text-[13px] text-muted">Nothing right now.</p>
          ) : null}
          {nb.ended.length && nb.consent ? (
            <p className="border-t border-hairline py-2 text-xs text-muted">
              Recently ended: {nb.ended.map((e) => `${e.title} (${pretty(e.until)})`).join(", ")}. Your coach brings that work back slowly.
            </p>
          ) : null}
          {addingInjury ? (
            <div className="py-2">
              <InjuryPrompt
                note={null}
                today={today}
                initial={{ label: "", avoid: [], until: addDays(today, 28) }}
                hasConsent={nb.consent}
                onDone={() => setAddingInjury(false)}
              />
            </div>
          ) : (
            <button type="button" className="my-1 min-h-[44px] text-left text-sm font-bold text-ink" onClick={() => setAddingInjury(true)}>
              + Add an injury
            </button>
          )}
        </div>
      </section>

      {nb.consent ? (
        <section aria-labelledby="nb-health" className="flex flex-col gap-2">
          <SectionHead id="nb-health" title="Health" hint="Ongoing. Add or edit these in Profile → Health." />
          <div className="glass px-4 py-1">
            {nb.health.length ? (
              <ul>
                {nb.health.map((h) => (
                  <HealthRow key={h.id} item={h} />
                ))}
              </ul>
            ) : (
              <p className="py-3 text-[13px] text-muted">Nothing saved.</p>
            )}
          </div>
        </section>
      ) : null}

      <NoteSection
        id="nb-pref"
        title="Preferences"
        hint="How you like to train. Your coach follows these."
        kind="preference"
        notes={nb.preferences}
        today={today}
        empty="e.g. “No burpees”, “Runs outdoors only”, “Big lifts early in the week”."
      />
      <NoteSection
        id="nb-life"
        title="Life & schedule"
        hint="What's going on that changes training."
        kind="life"
        notes={nb.life}
        today={today}
        empty="e.g. “Travelling Jan 5–12, hotel gym only”, “New baby, short sessions”."
      />
      <p className="px-1 text-[11px] text-muted">
        Only you and your coach see this. Nothing is added without your tap. Your coach plans around injuries and doesn&apos;t diagnose — if it gets worse, see a doctor or physio.
      </p>
    </div>
  );
}

// ---------- "Your note from Dec 5 … save it?" ----------
export function InjuryNoteSuggestion({
  suggestion,
  today,
  hasConsent,
}: {
  suggestion: { note: string; date: string };
  today: string;
  hasConsent: boolean;
}) {
  const key = `xclr-nb-dismiss:${suggestion.date}:${suggestion.note.slice(0, 40)}`;
  // null until the saved "Not an injury" is checked (no flash).
  const [hidden, setHidden] = useState<boolean | null>(null);
  useEffect(() => {
    let h = false;
    try {
      h = window.localStorage.getItem(key) === "1";
    } catch {
      /* storage blocked: keep showing */
    }
    setHidden(h);
  }, [key]);
  const [open, setOpen] = useState(false);
  if (hidden !== false) return null;
  const dismiss = () => {
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      /* private mode: just hide for now */
    }
    setHidden(true);
  };
  if (open) {
    const g = guessInjury(suggestion.note, suggestion.date);
    return (
      <InjuryPrompt
        note={suggestion.note}
        today={today}
        initial={{ label: g.label, avoid: g.avoid, until: g.until > today ? g.until : addDays(today, 14), since: suggestion.date }}
        hasConsent={hasConsent}
        onDone={(saved) => (saved ? setHidden(true) : setOpen(false))}
      />
    );
  }
  return (
    <section aria-label="Save an old note to your coach notebook" className="glass flex flex-col gap-2 px-4 py-3">
      <p className="text-[13px] text-ink">
        <span className="font-bold">Your note from {pretty(suggestion.date)}:</span> <span className="italic text-muted">“{suggestion.note}”</span>
      </p>
      <p className="text-[13px] text-muted">Save it to your coach notebook so every plan works around it?</p>
      <div className="flex gap-2">
        <button type="button" className="btn-primary text-sm" onClick={() => setOpen(true)}>
          Save to notebook
        </button>
        <button type="button" className="btn-secondary text-sm" onClick={dismiss}>
          Not an injury
        </button>
      </div>
    </section>
  );
}

// ---------- "How does it feel?" when an injury's date arrives ----------
export function InjuryCheckCard({ inj }: { inj: { id: string; title: string; until: string } }) {
  const { pending, error, run } = useRun(2500);
  const [done, setDone] = useState<string | null>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);
  if (done)
    return (
      <p role="status" tabIndex={-1} ref={doneRef} className="rounded-card bg-green-soft px-4 py-3 text-[13px] font-semibold text-ink">
        {done}
      </p>
    );
  return (
    <section aria-label={`How does it feel: ${inj.title}?`} className="glass flex flex-col gap-2 px-4 py-3">
      <p className="text-sm font-bold text-ink">How does it feel: {inj.title}?</p>
      <p className="text-[13px] text-muted">
        It was in your notebook until {pretty(inj.until)}. Your answer shapes next week&apos;s plan.
      </p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={pending}
          className="btn-primary w-full text-sm"
          onClick={() => run(() => answerInjuryCheck(inj.id, "healed"), () => setDone("Nice. Your coach brings it back slowly."))}
        >
          Healed — bring it back slowly
        </button>
        <button
          type="button"
          disabled={pending}
          className="btn-secondary w-full text-sm"
          onClick={() => run(() => answerInjuryCheck(inj.id, "extend"), () => setDone("Okay. Two more weeks without it."))}
        >
          Still sore — 2 more weeks
        </button>
        <button
          type="button"
          disabled={pending}
          className="btn-secondary w-full text-sm"
          onClick={() => run(() => answerInjuryCheck(inj.id, "unsure"), () => setDone("Got it. Your coach eases you back in."))}
        >
          Not sure — ease me in
        </button>
      </div>
      <ErrorLine error={error} />
    </section>
  );
}

// ---------- Train: notebook link + "Ask the coach again" ----------
export function CoachNotebookRow({
  week,
  canAsk,
  saved,
  lastDay,
  thisRange,
  nextRange,
  doneCount,
}: {
  week: number;
  canAsk: boolean;
  saved: number;
  lastDay: boolean; // today is the week's last day → the redo plans next week
  thisRange: string; // "Dec 14–20"
  nextRange: string; // "Dec 21–27"
  doneCount: number; // sessions logged this week
}) {
  const { pending, error, run } = useRun();
  const [asked, setAsked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const showDone = asked && !pending && !error;
  useEffect(() => {
    if (showDone) doneRef.current?.focus();
  }, [showDone]);
  useEffect(() => {
    if (confirming) titleRef.current?.focus();
  }, [confirming]);
  const sessions = `${doneCount} session${doneCount === 1 ? "" : "s"}`;
  return (
    <section aria-label="Your coach notebook" className="glass flex flex-col gap-2 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">Coach notebook</p>
          <p className="text-xs text-muted">
            {saved ? `${saved} thing${saved === 1 ? "" : "s"} your coach always plans around.` : "Injuries, preferences and life stuff your coach always plans around."}
          </p>
        </div>
        <Link href="/profile/notebook" className="btn-secondary shrink-0 px-3 text-[13px]">
          Open
        </Link>
      </div>
      {showDone ? (
        <p role="status" tabIndex={-1} ref={doneRef} className="text-xs font-semibold text-ink">
          Done — check the plan card above to see what changed.
        </p>
      ) : canAsk ? (
        confirming || pending ? (
          <div className="flex flex-col gap-2 border-t border-hairline pt-2">
            <p tabIndex={-1} ref={titleRef} className="text-sm font-bold text-ink">
              Ask the coach again
            </p>
            <p className="text-[13px] leading-snug text-muted">
              {lastDay ? (
                <>
                  This week ({thisRange}) ends <b className="text-ink">today</b>, so your coach plans{" "}
                  <b className="text-ink">next week, {nextRange}</b>, from this week&apos;s {sessions} and your notebook.
                </>
              ) : (
                <>
                  Your coach redoes <b className="text-ink">the days left this week</b>, reading last week, this week&apos;s {sessions} so far and
                  your notebook. Days you&apos;ve done or skipped stay as they are.
                </>
              )}
              {lastDay ? null : " Weights can only stay or come down on a redo."}
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(askCoachAgain, () => setAsked(true))}
              className="btn-primary w-full text-sm"
            >
              {pending ? "Your coach is planning… (about a minute)" : lastDay ? `Plan ${nextRange} now` : "Redo the rest of this week"}
            </button>
            {!pending ? (
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  setTimeout(() => triggerRef.current?.focus(), 0);
                }}
                className="btn-secondary w-full text-sm"
              >
                Not now
              </button>
            ) : null}
          </div>
        ) : (
          <button ref={triggerRef} type="button" onClick={() => setConfirming(true)} className="btn-secondary w-full text-sm">
            {lastDay ? `Plan next week (${nextRange}) now` : `Ask the coach again for Week ${week}`}
          </button>
        )
      ) : null}
      <ErrorLine error={error} />
    </section>
  );
}
