"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  generateWeeklyReview,
  applyProposal,
} from "@/app/(app)/workout/actions";
import { askCoachAgain, buildMyWeekPlan, updateInjury } from "@/app/(app)/workout/plan-actions";
import { AVOID_OPTIONS, untilOptions } from "@/lib/injury";
import type { PlanRecap } from "@/lib/weekly-plan";
import { Orb } from "@/components/app/ui";
import { StatRow } from "@/components/app/sub-page";
import { dateRange } from "@/lib/time";

export type ReviewItem = {
  id: string;
  exercise: string;
  field: string;
  old_value: string;
  new_value: string;
  old_display: string; // with unit, e.g. "62.5 kg" / "20 kg assist"
  new_display: string;
  progress: boolean; // load goes up (or assist goes down)
  rationale: string;
};
export type ReviewDay = {
  id: string;
  dayIndex: number;
  label: string | null; // the new day's title
  was: string | null; // the program's own day name ("Run Day — Easy Aerobic")
  what: string;
  rationale: string;
  exercises: string[]; // "Easy walk (1×30 · 30 min)"; [] = rest
};
export type ReviewInjury = { id: string; label: string; until: string; avoid: string[] };
// The focus this plan was made for. `by`: what each set change adds to that muscle.
export type ReviewFocus = { changed: boolean; parts: { part: string; now: number; by: Record<string, number> }[] };
export type PendingProposal = {
  focus?: ReviewFocus | null;
  id: string;
  summary: string;
  items: ReviewItem[];
  days: ReviewDay[];
  recap: PlanRecap | null;
  planWeek: string | null; // the week this plan is for (null = an older-style review)
  nextWeek?: boolean; // planned early for next week (last-day "Ask the coach again")
  currentWeek: boolean; // reviewed week is still the one in progress
  preparedOn: string | null;
} | null;
export type ReviewSummary = {
  sessions: number;
  prs: number;
  avgRpe: number | null;
};

// Sessions / Bests / Avg effort for the week being reviewed.
function SummaryBand({ summary }: { summary: ReviewSummary | null }) {
  if (!summary) return null;
  return (
    <StatRow
      label="Week summary"
      items={[
        { k: "Sessions", v: summary.sessions },
        { k: "Bests", v: summary.prs },
        { k: "Avg effort (RPE)", v: summary.avgRpe ?? "—" },
      ]}
    />
  );
}

// "Shoulders 10 → 14 sets a week", following the boxes you tick.
function FocusPanel({ focus, off }: { focus: ReviewFocus; off: Record<string, boolean> }) {
  return (
    <section aria-label="Your focus" className="panel flex flex-col gap-1 p-4">
      <p className="text-sm font-bold text-green">Your focus</p>
      {focus.parts.map((p) => {
        const to = p.now + Object.entries(p.by).reduce((s, [id, n]) => s + (off[id] ? 0 : n), 0);
        return (
          <div key={p.part} className="flex items-baseline justify-between gap-3">
            <p className="font-display text-lg font-bold tracking-[-0.01em] text-ink">{p.part}</p>
            <p className="tnum shrink-0 font-display text-lg font-bold text-ink">
              {to === p.now ? to : <>{p.now} <span aria-hidden="true">→</span><span className="sr-only">to</span> {to}</>}
              <span className="font-sans text-xs font-normal text-muted"> sets a week</span>
            </p>
          </div>
        );
      })}
      {focus.changed ? <p className="text-sm text-ink">You changed your focus after this plan was made. Tap Ask again to use it.</p> : null}
      <Link href="/profile/focus" className="btn-text self-start text-sm">
        Change focus
      </Link>
    </section>
  );
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

const errorCls = "text-sm font-semibold text-ember-text";

const FIELD_LABEL: Record<string, string> = {
  suggested_load_value: "Load",
  prescribed_sets: "Sets",
  rep_scheme: "Reps",
  coach_note: "Coach note",
};

const pretty = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function InjuryBanner({ inj, today }: { inj: ReviewInjury; today: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [newUntil, setNewUntil] = useState(inj.until);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (change: { healed?: boolean; until?: string }) => {
    setBusy(true);
    setError(null);
    try {
      const r = await updateInjury(inj.id, change);
      if (r.ok) {
        setEditing(false);
        router.refresh();
      } else setError(r.error);
    } catch {
      setError("That didn't go through. Try again.");
    }
    setBusy(false);
  };
  const avoid = inj.avoid.map((a) => AVOID_OPTIONS.find((o) => o.value === a)?.label ?? a);
  return (
    <section aria-label={`Injury: ${inj.label}`} className="panel flex flex-col gap-1 p-4">
      <p className="text-sm font-bold text-ember-text">
        {inj.label}
        {avoid.length ? ` · ${avoid.join(", ").toLowerCase()}` : ""}
      </p>
      <p className="text-sm text-ink">
        Until <strong>{pretty(inj.until)}</strong>. Every plan follows this until then, then your coach eases things back in.
      </p>
      {editing ? (
        <div className="mt-1 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            New end date
            <select value={newUntil} disabled={busy} onChange={(e) => setNewUntil(e.target.value)} className="field bg-card font-normal">
              {untilOptions(today, inj.until).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className="btn-secondary px-3 text-sm">
              Cancel
            </button>
            <button type="button" disabled={busy} onClick={() => void go({ until: newUntil })} className="btn-primary px-3 text-sm">
              {busy ? "Saving…" : "Save date"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-6">
          <button type="button" aria-expanded={editing} disabled={busy} onClick={() => setEditing(true)} className="btn-text text-sm">
            Change date
          </button>
          <button type="button" disabled={busy} onClick={() => void go({ healed: true })} className="btn-text text-sm">
            {busy ? "Saving…" : "It's healed"}
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-xs font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
    </section>
  );
}

// "Lower B + Easy Run → Seated upper accessories" → "Seated upper accessories".
function newPart(what: string): string {
  const i = what.lastIndexOf("→");
  return (i >= 0 ? what.slice(i + 1) : what).trim() || what;
}

function Recap({ recap }: { recap: PlanRecap }) {
  const lines: string[] = [];
  lines.push(
    `${recap.sessions} session${recap.sessions === 1 ? "" : "s"}${recap.done && recap.done.length ? `: ${recap.done.join(", ")}` : ""}`
  );
  if (recap.avg_rpe != null) lines.push(`Avg effort RPE ${recap.avg_rpe}`);
  if (recap.skipped) lines.push(`${recap.skipped} day${recap.skipped === 1 ? "" : "s"} skipped`);
  if (recap.watch) lines.push(`${recap.watch} Watch workout${recap.watch === 1 ? "" : "s"}`);
  return (
    <section aria-label="What your coach looked at" className="border-t border-hairline pt-4">
      <h3 className="pb-1.5 text-xs font-semibold text-muted">
        What your coach read{recap.from && recap.to ? ` · ${dateRange(recap.from, recap.to)}` : ""}
      </h3>
      <ul className="flex flex-col gap-1 text-sm text-ink">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
        {recap.notes.length ? (
          <li>
            Your notes:{" "}
            {recap.notes.map((n, i) => (
              <span key={i} className="text-muted">
                {i ? ", " : ""}“{n}”
              </span>
            ))}
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function UseBox({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="relative -mr-2 grid h-11 w-11 shrink-0 cursor-pointer place-items-center">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`grid h-7 w-7 place-items-center rounded-mark peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green ${
          on ? "bg-green text-paper" : "shadow-[inset_0_0_0_1.5px_var(--switch-off)]"
        }`}
      >
        {on ? <CheckIcon /> : null}
      </span>
    </label>
  );
}

export function WeekReview({
  proposal,
  week,
  summary,
  loadError = false,
  injuries = [],
  today,
}: {
  proposal: PendingProposal;
  week: number;
  weekComplete?: boolean;
  summary: ReviewSummary | null;
  loadError?: boolean;
  injuries?: ReviewInjury[];
  today: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "save" | "keep" | "rebuild" | "review">(null);
  const [error, setError] = useState<string | null>(null);
  // Every change starts ticked; untick any you don't want.
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<number | null>(null);

  async function run(which: "save" | "keep" | "rebuild" | "review", fn: () => Promise<{ ok: boolean; error?: string }>, onOk?: () => void) {
    setBusy(which);
    setError(null);
    let r: { ok: boolean; error?: string };
    try {
      r = await fn();
    } catch (err) {
      console.error("[week review] action failed", err);
      r = { ok: false, error: "That took too long or the connection dropped. Try again." };
    }
    setBusy(null);
    if (r.ok) onOk?.();
    else setError(r.error ?? "Something went wrong.");
    router.refresh(); // also after an error: the plan may have been decided anyway
  }

  const banners = injuries.map((i) => <InjuryBanner key={i.id} inj={i} today={today} />);

  if (saved !== null) {
    return (
      <div className="flex flex-col gap-4">
        <section aria-live="polite" className="flex flex-col gap-1 rounded-tile bg-green-soft p-4">
          <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
            <span className="text-green">
              <CheckIcon />
            </span>
            {saved > 0 ? "Plan approved" : "Kept as is"}
          </p>
          <p className="text-xs text-ink">
            {saved > 0
              ? `${saved} change${saved === 1 ? "" : "s"} in your plan now. Day changes are for ${proposal?.nextWeek ? "next" : "this"} week only.`
              : "Nothing changes. Your plan stays as it is."}
          </p>
        </section>
        <Link href="/workout" className="btn-primary btn-lg w-full">
          Go to Train
        </Link>
      </div>
    );
  }

  if (!proposal) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-ink">Week {week} plan</h2>
        <SummaryBand summary={summary} />
        {banners}
        {loadError ? (
          <p role="alert" className="text-sm text-muted">
            Couldn&apos;t load your plan. Try again in a moment.
          </p>
        ) : (
          <section className="flex flex-col gap-3 border-t border-hairline pt-4">
            <p className="text-sm font-medium text-ink">
              No changes waiting. Each week your coach builds the next week&apos;s plan by itself when the week ends, and you
              approve it. You can also ask for a look at this week so far.
            </p>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void run("review", () => generateWeeklyReview())}
              className="btn-secondary w-full text-sm"
            >
              {busy === "review" ? "Reviewing your week…" : "Review this week so far"}
            </button>
            {error ? (
              <p role="alert" className={errorCls}>
                {error}
              </p>
            ) : null}
          </section>
        )}
      </div>
    );
  }

  const dayIds = proposal.days.filter((d) => !off[d.id]).map((d) => d.id);
  const itemIds = proposal.items.filter((it) => !off[it.id]).map((it) => it.id);
  const total = proposal.days.length + proposal.items.length;
  const chosen = dayIds.length + itemIds.length;
  const save = (items: string[], days: string[], which: "save" | "keep" = "save") =>
    void run(which, () => applyProposal(proposal.id, items, false, days), () => setSaved(items.length + days.length));
  const askAgain = () => void run("rebuild", () => (proposal.nextWeek ? askCoachAgain() : buildMyWeekPlan()));
  const set = (id: string, on: boolean) => setOff((o) => ({ ...o, [id]: !on }));

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-ink">
          {proposal.planWeek ? `Week ${week} plan` : proposal.currentWeek ? `Week ${week} review` : "Last week's review"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          Nothing changes until you approve{proposal.preparedOn ? ` · made ${proposal.preparedOn}` : ""}
        </p>
      </header>
      {proposal.summary ? (
        <div className="flex items-start gap-3">
          <Orb />
          <p className="min-w-0 pt-0.5 text-sm text-ink">
            <span className="sr-only">Your coach: </span>
            {proposal.summary}
          </p>
        </div>
      ) : null}
      <div className="border-t border-hairline pt-4">
        <SummaryBand summary={summary} />
      </div>
      {proposal.focus ? <FocusPanel focus={proposal.focus} off={off} /> : null}
      {banners}

      {total === 0 ? (
        <section className="flex flex-col gap-3 border-t border-hairline pt-4">
          <p className="text-sm font-medium text-ink">Nothing to change this week. Keep doing what you&apos;re doing.</p>
          <button type="button" disabled={!!busy} onClick={() => save([], [])} className="btn-primary w-full text-sm">
            {busy === "save" ? "Saving…" : "Got it"}
          </button>
          {proposal.planWeek ? (
            <button type="button" disabled={!!busy} onClick={askAgain} className="btn-secondary w-full text-sm">
              {busy === "rebuild" ? "Planning… about a minute" : "Ask again"}
            </button>
          ) : null}
        </section>
      ) : (
        <section aria-label="Changes" className="flex flex-col">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-ink">
              {total} change{total === 1 ? "" : "s"}
            </h3>
            <button
              type="button"
              onClick={() =>
                setOff(chosen ? Object.fromEntries([...proposal.days, ...proposal.items].map((x) => [x.id, true])) : {})
              }
              className="btn-text text-sm"
            >
              {chosen ? "Untick all" : "Tick all"}
            </button>
          </div>
          {proposal.days.map((d) => (
            <div key={d.id} className="flex flex-col gap-1 border-t border-hairline py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    Day {d.dayIndex} · {proposal.nextWeek ? "next week only" : "this week only"}
                  </p>
                  {/* What you'll DO, big; the day it replaces small and crossed out. */}
                  <p className="mt-0.5 font-display text-lg font-bold leading-snug tracking-[-0.01em] text-ink">
                    {d.label ?? newPart(d.what)}
                  </p>
                  {d.was && d.was !== (d.label ?? newPart(d.what)) ? (
                    <p className="text-xs text-muted">
                      Instead of {d.was}
                    </p>
                  ) : null}
                  {d.rationale ? <p className="mt-1 text-sm text-ink">{d.rationale}</p> : null}
                </div>
                <UseBox on={!off[d.id]} onChange={(v) => set(d.id, v)} label={`Use the Day ${d.dayIndex} change`} />
              </div>
              {d.exercises.length ? (
                <>
                  <button
                    type="button"
                    aria-expanded={!!open[d.id]}
                    onClick={() => setOpen((o) => ({ ...o, [d.id]: !o[d.id] }))}
                    className="btn-text self-start text-sm"
                  >
                    {open[d.id] ? "Hide the day" : `See the day (${d.exercises.length} exercise${d.exercises.length === 1 ? "" : "s"})`}
                  </button>
                  {open[d.id] ? (
                    <ul className="flex flex-col gap-0.5 pb-1 text-sm text-muted">
                      {d.exercises.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : (
                <p className="text-xs font-semibold text-muted">Rest day {proposal.nextWeek ? "next" : "this"} week.</p>
              )}
            </div>
          ))}
          {proposal.items.map((it) => {
            const label = FIELD_LABEL[it.field] ?? it.field;
            const hold = it.old_value.trim() !== "" && it.old_value.trim() === it.new_value.trim();
            return (
              <div key={it.id} className="flex items-start justify-between gap-3 border-t border-hairline py-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    {it.exercise} · {label.toLowerCase()} · every week
                  </p>
                  <p className={`tnum font-bold text-ink ${it.field === "coach_note" ? "text-sm" : "font-display text-lg tracking-[-0.01em]"}`}>
                    {hold ? `Stay at ${it.new_display}` : `${it.old_value ? `${it.old_display} → ` : ""}${it.new_display}`}
                    {it.progress ? <span className="sr-only"> (progress)</span> : null}
                  </p>
                  {it.rationale ? <p className="mt-1 text-sm text-ink">{it.rationale}</p> : null}
                </div>
                <UseBox on={!off[it.id]} onChange={(v) => set(it.id, v)} label={`Use the ${it.exercise} change`} />
              </div>
            );
          })}
        </section>
      )}

      {error ? (
        <p role="alert" className={errorCls}>
          {error}
        </p>
      ) : null}

      {total > 0 ? (
        <div className="flex flex-col gap-2">
          {chosen ? (
            <button type="button" disabled={!!busy} onClick={() => save(itemIds, dayIds)} className="btn-primary btn-lg tnum w-full">
              {busy === "save" ? "Saving…" : `Approve ${chosen} change${chosen === 1 ? "" : "s"}`}
            </button>
          ) : null}
          <div className="flex gap-2">
            <button type="button" disabled={!!busy} onClick={() => save([], [], "keep")} className={`${chosen ? "btn-secondary" : "btn-primary"} flex-1 !px-2`}>
              {busy === "keep" ? "Saving…" : "Keep my plan"}
            </button>
            {proposal.planWeek ? (
              <button type="button" disabled={!!busy} onClick={askAgain} className="btn-secondary flex-1 !px-2">
                {busy === "rebuild" ? "Planning…" : "Ask again"}
              </button>
            ) : null}
          </div>
          <p className="pt-1 text-xs text-muted" aria-live="polite">
            {busy === "rebuild"
              ? "Your coach is rebuilding the plan. About a minute."
              : `Day changes are for ${proposal.nextWeek ? "next" : "this"} week only.${
                  proposal.planWeek ? " New injury or a busy week? Ask again and your coach rebuilds it." : ""
                } Your coach doesn't diagnose, so if pain gets worse, see a doctor or physio.`}
          </p>
        </div>
      ) : null}
      {proposal.recap ? <Recap recap={proposal.recap} /> : null}
    </div>
  );
}
