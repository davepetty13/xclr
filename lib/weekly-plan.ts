// Weekly coach plan (v3.17). One engine for the weekly review / plan, used by:
//   - the "Get my coach's review" button (user session),
//   - Train / Today when a week has ended (user session), and
//   - the weekly-plan cron (service role, every query scoped by user_id).
// The coach PROPOSES; nothing applies until the user approves (applyProposal).
//
// ⚠ The cron passes the SERVICE ROLE client here (RLS does not apply). Every
// query in this file MUST stay filtered by user_id — keep it that way.

import { withoutLeftOut } from "@/lib/day-name";
import { loadWeekLabels } from "@/lib/day-labels";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateJson } from "@/lib/ai-json";
import { getActiveProgram, getWeekStatus, weekEndFor } from "@/lib/programs";
import { getUserTz, goalsLine } from "@/lib/goal-change";
import { EVERYDAY_ACTIVITY, EVERYDAY_VALUES } from "@/lib/onboarding-options";
import { addDays, localDate, localDayStartISO, todayLocal, zoneOf, type TzLike } from "@/lib/time";
import { resolveExerciseIds } from "@/lib/exercises";
import { cleanItem, describeDayEdit, parseDayEdits } from "@/lib/day-edits";
import { guessCategory } from "@/lib/home-swaps";
import type { LoadType } from "@/lib/program-schema";
import { PROPOSAL_JSON_SCHEMA, validateProposal } from "@/lib/proposal-schema";
import { REVIEW_SYSTEM_PROMPT, buildReviewUserMessage, type ReviewContext, type ReviewExercise } from "@/lib/review-prompt";
import { healthAverages, readShareWithCoach } from "@/lib/health";
import { inQuietHours, readPrefs } from "@/lib/notify-prefs";
import { loadNotebook, notebookText } from "@/lib/coach-notebook";
import { pushToUser } from "@/lib/push";
import { cleanFocus, restingParts, ruledOut, toFocus } from "@/lib/focus";
import { fitFocus, focusText, planParts, raisedParts, type PlanRow } from "@/lib/focus-plan";
import type { Part } from "@/lib/muscle-parts";

type Supa = ReturnType<typeof createClient>;

export type ReviewRunResult =
  | { ok: true; proposalId: string; changes: number; summary: string }
  | { ok: false; error: string; empty?: boolean; limited?: boolean };

// What the coach looked at — built from real rows, never by the AI.
export type PlanRecap = {
  from?: string | null; // the dates the coach read (YYYY-MM-DD)
  to?: string | null;
  done?: string[]; // "Upper A (Dec 15)"
  sessions: number;
  planned: number;
  avg_rpe: number | null;
  notes: string[];
  skipped: number;
  watch: number;
  focus?: Part[]; // the focus areas this plan was made for
  raised?: Part[]; // the ones it gives more sets
};

export function buildRecap(r: {
  sessions: number;
  planned: number;
  rpes: number[];
  notes: string[];
  skipped: number;
  watch: number;
  from?: string | null;
  to?: string | null;
  done?: string[];
  focus?: Part[];
  raised?: Part[];
}): PlanRecap {
  const seen = new Set<string>();
  const notes: string[] = [];
  for (const n of r.notes) {
    const t = n.replace(/\s+/g, " ").trim().slice(0, 160);
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      notes.push(t);
    }
    if (notes.length >= 6) break;
  }
  return {
    from: r.from ?? null,
    to: r.to ?? null,
    done: (r.done ?? []).slice(0, 10),
    sessions: Math.max(0, r.sessions),
    planned: r.planned,
    avg_rpe: r.rpes.length ? Math.round((r.rpes.reduce((a, b) => a + b, 0) / r.rpes.length) * 10) / 10 : null,
    notes,
    skipped: r.skipped,
    watch: r.watch,
    focus: r.focus ?? [],
    raised: r.raised ?? [],
  };
}

export function readRecap(v: unknown): PlanRecap | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
  const date = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
  return {
    from: date(r.from),
    to: date(r.to),
    done: Array.isArray(r.done) ? r.done.filter((x): x is string => typeof x === "string").slice(0, 10) : [],
    sessions: n(r.sessions),
    planned: n(r.planned),
    avg_rpe: typeof r.avg_rpe === "number" ? r.avg_rpe : null,
    notes: Array.isArray(r.notes) ? r.notes.filter((x): x is string => typeof x === "string").slice(0, 6) : [],
    skipped: n(r.skipped),
    watch: n(r.watch),
    focus: cleanFocus(r.focus),
    raised: cleanFocus(r.raised),
  };
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function currentValue(row: Record<string, unknown> | undefined, field: string): string {
  if (!row) return "";
  const v = row[field];
  return v == null ? "" : String(v);
}

// The active program's week fields, scoped to the caller.
export async function loadWeek(supabase: Supa, userId: string, programId: string, tz: TzLike) {
  const { data } = await supabase
    .from("programs")
    .select("current_week, week_started_on, week_start, created_at")
    .eq("id", programId)
    .eq("user_id", userId)
    .maybeSingle();
  // Same fallback chain as getWeekStatus, so skips and reviews agree on the week.
  return {
    week: Number(data?.current_week) || 1,
    stored: (data?.week_started_on as string | null) ?? null,
    startedOn:
      (data?.week_started_on as string | null) ??
      (data?.week_start as string | null) ??
      (data?.created_at ? localDate(tz, new Date(data.created_at as string)) : todayLocal(tz)),
  };
}

export const AVOID_LABEL: Record<string, string> = {
  running: "No running",
  leg_work: "No leg work",
  jumping: "No jumping",
  heavy_lifting: "Keep it light",
  upper_body: "No upper body",
};

export async function runWeeklyReview(
  supabase: Supa,
  userId: string,
  opts: {
    reviewFrom?: string;
    deadline: number;
    // "Ask the coach again" on the week's last day: read this week, plan NEXT week.
    planNext?: boolean;
    planWeek?: string; // the week askCoachAgain decided on (must be this or next week)
    // "Ask the coach again" mid-week: read the reviewed week AND this week so far;
    // only change the days still left this week.
    restOfWeek?: boolean;
  }
): Promise<ReviewRunResult> {
  const reviewFrom = opts.reviewFrom;
  const deadline = opts.deadline;
  const user = { id: userId };

  const program = await getActiveProgram(supabase, user.id);
  if (!program) return { ok: false, error: "No active program to review." };
  const tz = await getUserTz(supabase, user.id);
  const wk = await loadWeek(supabase, user.id, program.id, tz);

  let fromDate = wk.startedOn;
  let toISO: string | null = null; // null = up to now
  let toDate: string | null = null;
  if (
    typeof reviewFrom === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(reviewFrom) &&
    reviewFrom < wk.startedOn &&
    reviewFrom >= addDays(wk.startedOn, -42)
  ) {
    fromDate = reviewFrom;
    if (!opts.restOfWeek) {
      toDate = wk.startedOn;
      toISO = localDayStartISO(wk.startedOn, tz);
    }
  }
  const today = todayLocal(tz);
  // The week this plan is for: this one, or the next one when asked on the last day.
  const nextWeekStart = addDays(weekEndFor(wk.startedOn), 1);
  let planWeek = opts.planNext && !reviewFrom ? nextWeekStart : wk.startedOn;
  if (opts.planWeek) {
    // The week moved on while asking → refuse rather than plan the wrong week.
    if (opts.planWeek !== wk.startedOn && opts.planWeek !== nextWeekStart)
      return { ok: false, error: "Your week just changed. Open Train and try again." };
    planWeek = opts.planWeek;
  }
  const fromISO = localDayStartISO(fromDate, tz);

  const { data: days } = await supabase
    .from("program_days")
    .select("id")
    .eq("user_id", user.id)
    .eq("program_id", program.id);
  const dayIds = (days ?? []).map((d) => d.id as string);
  if (!dayIds.length) return { ok: false, error: "Your program has no days." };

  const { data: progEx } = await supabase
    .from("program_exercises")
    .select(
      "id, program_day_id, exercise_id, position, prescribed_sets, rep_scheme, rep_high, target_rpe_high, suggested_load_value, suggested_load_type, coach_note"
    )
    .eq("user_id", user.id)
    .in("program_day_id", dayIds);
  if (!progEx || !progEx.length)
    return { ok: false, error: "Your program has no exercises." };

  const { data: exRows } = await supabase
    .from("exercises")
    .select("id, name, category")
    .eq("user_id", user.id);
  const nameById = new Map<string, string>();
  for (const e of exRows ?? []) nameById.set(e.id as string, e.name as string);
  const kindById = new Map((exRows ?? []).map((e) => [e.id as string, (e.category as string | null) ?? null]));

  // The week's sessions (and their notes), then their sets.
  let sessQ = supabase
    .from("workout_sessions")
    .select("id, my_note, at_home, performed_at, program_day_id, type")
    .eq("user_id", user.id)
    .gte("performed_at", fromISO);
  if (toISO) sessQ = sessQ.lt("performed_at", toISO);
  const { data: sessRows } = await sessQ;
  const sessionIds = (sessRows ?? []).map((r) => r.id as string);
  // Sessions logged with "At home today" on: their sets are listed apart.
  const homeSessionIds = new Set((sessRows ?? []).filter((r) => r.at_home === true).map((r) => r.id as string));

  // Days skipped in the reviewed week (+ the user's reasons) — the coach weighs these.
  const { data: dayLabels } = await supabase
    .from("program_days")
    .select("id, day_index, label, type")
    .eq("user_id", user.id)
    .eq("program_id", program.id);
  // A finished or skipped day carries the name it had that week, so the coach
  // never reads "Lower B" for a day it had turned into an upper day.
  const weekLabel = await loadWeekLabels(supabase, user.id);
  const nameOn = (id: string | null, date: string): string | null => {
    const d = (dayLabels ?? []).find((x) => x.id === id);
    if (!d) return null;
    const label = weekLabel(d.id as string, date) ?? (d.label as string | null);
    return `Day ${d.day_index}${label ? ` (${label})` : ""}`;
  };
  const labelById = new Map<string, string>();
  for (const d of dayLabels ?? [])
    labelById.set(d.id as string, `Day ${d.day_index}${d.label ? ` (${d.label})` : ""}`);
  const { data: skipRows } = await supabase
    .from("day_skips")
    .select("program_day_id, note, week_started_on")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .in("week_started_on", opts.restOfWeek ? [fromDate, wk.startedOn] : [fromDate]);
  const skipped = (skipRows ?? []).map((k) => ({
    day: `${nameOn(k.program_day_id as string, k.week_started_on as string) ?? "A training day"}${
      opts.restOfWeek ? (k.week_started_on === wk.startedOn ? " — this week" : " — last week") : ""
    }`,
    note: ((k.note as string | null) ?? "").trim() || null,
  }));

  // The coach notebook (health only with consent): injuries with end dates,
  // ongoing health, preferences, life. The database remembers, not the AI.
  const notebook = await loadNotebook(supabase, user.id, todayLocal(tz));
  // Older skip notes (up to 4 weeks back) in case something wasn't saved yet.
  const { data: olderSkips } = await supabase
    .from("day_skips")
    .select("week_started_on, note")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .lt("week_started_on", fromDate)
    .gte("week_started_on", addDays(fromDate, -28))
    .not("note", "is", null)
    .order("week_started_on", { ascending: false })
    .limit(8);
  const olderNotes = Array.from(
    new Set((olderSkips ?? []).filter((k) => !notebook.coveredUntil || (k.week_started_on as string) > notebook.coveredUntil).map((k) => `${k.week_started_on as string}: ${String(k.note).replace(/\s+/g, " ").trim().slice(0, 160)}`))
  ).slice(0, 6);
  // What the coach itself planned for the reviewed week (so it never reads its
  // own changes as the user's choice).
  const { data: lastPlan } = await supabase
    .from("progression_proposals")
    .select("id, summary")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .eq("plan_week_start", fromDate)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // "Ask the coach again": this week already has an approved plan, so its
  // load changes are already in the program.
  const { data: thisWeekPlan } = await supabase
    .from("progression_proposals")
    .select("summary")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .eq("plan_week_start", planWeek)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // Mid-week redo: days already trained or skipped this week can't change.
  const doneThisWeek = new Set<string>();
  if (opts.restOfWeek) {
    const sinceISO = localDayStartISO(wk.startedOn, tz);
    for (const s of sessRows ?? [])
      if (s.program_day_id && String(s.performed_at) >= sinceISO) doneThisWeek.add(s.program_day_id as string);
    for (const k of skipRows ?? []) if (k.week_started_on === wk.startedOn) doneThisWeek.add(k.program_day_id as string);
  }
  let lastPlanDays: string[] = [];
  if (lastPlan) {
    const { data: lpd } = await supabase
      .from("proposal_days")
      .select("what, rationale")
      .eq("user_id", user.id)
      .eq("proposal_id", lastPlan.id as string)
      .limit(10);
    lastPlanDays = (lpd ?? []).map((d) => `${String(d.what)}${d.rationale ? ` (why: ${String(d.rationale).slice(0, 140)})` : ""}`);
  }
  if (!sessionIds.length && !skipped.length && !notebook.injuries.length && !lastPlanDays.length)
    return { ok: false, error: "No sessions logged this week yet. Log a workout first.", empty: true };

  // "This week only" day edits, days trained at home, and extra activities —
  // the user's own changes, so the coach doesn't read them as missed work.
  let homeQ = supabase
    .from("at_home_days")
    .select("local_date")
    .eq("user_id", user.id)
    .gte("local_date", fromDate);
  if (toDate) homeQ = homeQ.lt("local_date", toDate);
  let actQ = supabase
    .from("workout_sessions")
    .select("id, duration_min, effort, kcal")
    .eq("user_id", user.id)
    .eq("type", "activity")
    .gte("performed_at", fromISO);
  if (toISO) actQ = actQ.lt("performed_at", toISO);
  const [{ data: editRows }, { data: homeRows }, { data: actRows }] = await Promise.all([
    supabase
      .from("day_edits")
      .select("program_day_id, edits, source")
      .eq("user_id", user.id)
      .eq("program_id", program.id)
      .in("week_started_on", opts.restOfWeek ? [fromDate, wk.startedOn] : [fromDate])
      // Coach-planned days are listed apart (lastPlanDays), not as the user's choice.
      .neq("source", "coach"),
    homeQ,
    actQ,
  ]);
  const edited = (editRows ?? [])
    .map((row) => {
      const dayId = row.program_day_id as string;
      const plan = progEx
        .filter((pe) => pe.program_day_id === dayId)
        .map((pe) => ({
          id: pe.id as string,
          exercise_id: pe.exercise_id as string,
          name: nameById.get(pe.exercise_id as string) ?? "Exercise",
          prescribed_sets: pe.prescribed_sets as number | null,
          rep_scheme: pe.rep_scheme as string | null,
          suggested_load_value: pe.suggested_load_value == null ? null : Number(pe.suggested_load_value),
          suggested_load_type: (pe.suggested_load_type as LoadType | null) ?? null,
        }));
      return {
        day: labelById.get(dayId) ?? "A training day",
        changes: describeDayEdit(parseDayEdits(row.edits), plan),
      };
    })
    .filter((e) => e.changes.length > 0);

  const { data: setLogs } = await supabase
    .from("set_logs")
    .select("session_id, exercise_id, actual_load_value, actual_load_type, actual_reps, actual_rpe")
    .eq("user_id", user.id)
    .in("session_id", sessionIds);
  const actualsByEx = new Map<
    string,
    { load_value: number | null; reps: number | null; rpe: number | null }[]
  >();
  for (const s of setLogs ?? []) {
    if (homeSessionIds.has(s.session_id as string)) continue; // home sets are listed apart
    const key = s.exercise_id as string;
    const list = actualsByEx.get(key) ?? [];
    list.push({
      load_value: s.actual_load_value as number | null,
      reps: s.actual_reps as number | null,
      rpe: s.actual_rpe as number | null,
    });
    actualsByEx.set(key, list);
  }

  // Program order (day, then position) so the coach reads it day by day.
  const dayInfo = new Map<string, { index: number; label: string; type: string | null }>();
  for (const d of dayLabels ?? [])
    dayInfo.set(d.id as string, {
      index: Number(d.day_index),
      label: (d.label as string | null) ?? `Day ${d.day_index}`,
      type: (d.type as string | null) ?? null,
    });
  progEx.sort(
    (a, b) =>
      (dayInfo.get(a.program_day_id as string)?.index ?? 99) - (dayInfo.get(b.program_day_id as string)?.index ?? 99) ||
      Number(a.position ?? 0) - Number(b.position ?? 0)
  );
  const refToProgExId = new Map<number, string>();
  const exercises: ReviewExercise[] = progEx.map((pe, i) => {
    refToProgExId.set(i, pe.id as string);
    const di = dayInfo.get(pe.program_day_id as string);
    return {
      ref: i,
      day: di ? `Day ${di.index} · ${di.label}${di.type ? ` (${di.type})` : ""}` : undefined,
      name: nameById.get(pe.exercise_id as string) ?? "Exercise",
      prescribed_sets: pe.prescribed_sets as number | null,
      rep_scheme: pe.rep_scheme as string | null,
      rep_high: pe.rep_high as number | null,
      target_rpe_high: pe.target_rpe_high as number | null,
      suggested_load_value: pe.suggested_load_value as number | null,
      suggested_load_type: pe.suggested_load_type as string | null,
      coach_note: pe.coach_note as string | null,
      actuals: actualsByEx.get(pe.exercise_id as string) ?? [],
    };
  });

  // Extra activities (Badminton 60 min…): name from their one set row.
  const activityIds = new Set((actRows ?? []).map((a) => a.id as string));
  const activityName = new Map<string, string>();
  for (const s of setLogs ?? [])
    if (activityIds.has(s.session_id as string))
      activityName.set(s.session_id as string, nameById.get(s.exercise_id as string) ?? "Activity");
  const activities = (actRows ?? []).map((a) => ({
    name: activityName.get(a.id as string) ?? "Activity",
    minutes: (a.duration_min as number | null) ?? null,
    effort: (a.effort as string | null) ?? null,
    kcal: (a.kcal as number | null) ?? null,
  }));

  // Sets logged on exercises outside the program (home swaps, this-week
  // swaps), so that work isn't invisible to the coach.
  const planExIds = new Set(progEx.map((pe) => pe.exercise_id as string));
  const otherByEx = new Map<string, { load_value: number | null; load_type: string | null; reps: number | null; rpe: number | null }[]>();
  const homeByEx = new Map<string, { load_value: number | null; load_type: string | null; reps: number | null; rpe: number | null }[]>();
  for (const s of setLogs ?? []) {
    const exId = s.exercise_id as string;
    if (activityIds.has(s.session_id as string)) continue;
    if (homeSessionIds.has(s.session_id as string)) {
      const list = homeByEx.get(exId) ?? [];
      list.push({
        load_value: s.actual_load_value as number | null,
        load_type: (s.actual_load_type as string | null) ?? null,
        reps: s.actual_reps as number | null,
        rpe: s.actual_rpe as number | null,
      });
      homeByEx.set(exId, list);
      continue;
    }
    if (planExIds.has(exId)) continue;
    const list = otherByEx.get(exId) ?? [];
    list.push({
      load_value: s.actual_load_value as number | null,
      load_type: (s.actual_load_type as string | null) ?? null,
      reps: s.actual_reps as number | null,
      rpe: s.actual_rpe as number | null,
    });
    otherByEx.set(exId, list);
  }
  const otherLogged = Array.from(otherByEx.entries()).map(([exId, actuals]) => ({
    name: nameById.get(exId) ?? "Exercise",
    actuals,
  }));
  const homeSessions = Array.from(homeByEx.entries()).map(([exId, actuals]) => ({
    name: nameById.get(exId) ?? "Exercise",
    actuals,
  }));

  const notes = (sessRows ?? [])
    .map((n) => (n.my_note as string | null)?.trim())
    .filter((n): n is string => !!n);

  let sleepQ = supabase
    .from("sleep_logs")
    .select("duration_min")
    .eq("user_id", user.id)
    .gte("slept_on", fromDate);
  if (toDate) sleepQ = sleepQ.lt("slept_on", toDate);
  const { data: sleepRows } = await sleepQ;
  const sleepVals = (sleepRows ?? [])
    .map((s) => Number(s.duration_min))
    .filter((n) => Number.isFinite(n) && n > 0);
  // Watch / phone data goes to the coach only with "Share with my coach" on.
  // Resting heart rate is never sent.
  const { data: me, error: meErr } = await supabase
    .from("profiles")
    .select("display_name, health_sync_fields, primary_goal, goals, sports, equipment, coach_persona")
    .eq("id", user.id)
    .maybeSingle();
  // Without the profile the coach would plan with no goals, gear or focus areas.
  if (meErr) {
    console.error(`[weekly plan] profile: ${meErr.message}`);
    return { ok: false, error: "Couldn't read your profile. Try again." };
  }
  const shareHealth = readShareWithCoach(me?.health_sync_fields);
  const activity = shareHealth ? await healthAverages(supabase, user.id, fromDate, toDate ?? null) : null;
  const avgSleep = sleepVals.length
    ? sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length
    : activity?.avg_sleep_min ?? null;
  let watchWorkouts: { kind: string; minutes: number | null; kcal: number | null }[] = [];
  if (shareHealth) {
    let wq = supabase
      .from("health_workouts")
      .select("kind, minutes, kcal")
      .eq("user_id", user.id)
      .gte("started_at", fromISO)
      .order("started_at", { ascending: true })
      .limit(30);
    if (toISO) wq = wq.lt("started_at", toISO);
    const { data: wRows } = await wq;
    watchWorkouts = (wRows ?? []).map((w) => ({
      kind: String(w.kind ?? "Workout"),
      minutes: w.minutes == null ? null : Number(w.minutes),
      kcal: w.kcal == null ? null : Number(w.kcal),
    }));
  }

  // The user's own "From now on" plan edits in the last 7 days.
  const { data: editLog } = await supabase
    .from("program_edit_log")
    .select("summary")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .gte("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
    .order("created_at", { ascending: true })
    .limit(20);
  const who = ((me?.display_name as string | null) ?? "").trim().split(/\s+/)[0] || "The user";

  const { data: weightRows } = await supabase
    .from("weights")
    .select("kg, measured_on")
    .eq("user_id", user.id)
    .order("measured_on", { ascending: false })
    .limit(8);
  let weightTrend = "no recent weigh-ins";
  if (weightRows && weightRows.length >= 2) {
    const newest = Number(weightRows[0].kg);
    const oldest = Number(weightRows[weightRows.length - 1].kg);
    const diff = newest - oldest;
    weightTrend = `${newest}kg now, ${diff >= 0 ? "+" : ""}${diff.toFixed(2)}kg over ${weightRows.length} readings`;
  }

  const everyday = (Array.isArray(me?.sports) ? (me?.sports as unknown[]) : [])
    .filter((v): v is string => typeof v === "string" && EVERYDAY_VALUES.includes(v))
    .map((v) => EVERYDAY_ACTIVITY.find((o) => o.value === v)?.label ?? v);

  // Focus areas: what may get more sets now. Nothing for a resting muscle, nothing
  // twice in one week, and nothing at all when injuries couldn't be read.
  const picked = toFocus(me?.coach_persona);
  const restNotes = [
    ...notebook.injuries.map((i) => ({ title: i.title, avoid: i.avoid, until: i.until })),
    ...notebook.health.map((h) => ({ title: h.title, avoid: h.avoid, until: null })),
  ];
  const resting = restingParts(restNotes).map((r) => r.part);
  // Every plan approved for this week counts, not only the newest.
  const { data: approvedNow, error: approvedErr } = await supabase
    .from("progression_proposals")
    .select("recap")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .eq("plan_week_start", planWeek)
    .eq("status", "approved");
  const raised = (approvedNow ?? []).flatMap((p) => readRecap(p.recap)?.raised ?? []);
  const holdAll = notebook.failed || !!approvedErr;
  const active = holdAll ? [] : picked.filter((p) => !resting.includes(p) && !raised.includes(p));
  const { data: lastApproved } = await supabase
    .from("progression_proposals")
    .select("recap")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const endedFocus = (readRecap(lastApproved?.recap)?.focus ?? []).filter((p) => !picked.includes(p));
  const planRows: PlanRow[] = progEx.map((pe) => {
    const name = nameById.get(pe.exercise_id as string) ?? "";
    const parts = planParts(name, kindById.get(pe.exercise_id as string) ?? null);
    return { day: pe.program_day_id as string, sets: pe.prescribed_sets == null ? null : Number(pe.prescribed_sets), parts, rested: ruledOut(name, parts, restNotes) };
  });

  const ctx: ReviewContext = {
    focus: focusText({
      picked,
      active,
      // Injuries or this week's plans couldn't be read: hold everything.
      resting: holdAll ? picked : picked.filter((p) => resting.includes(p)),
      ended: endedFocus,
      rows: planRows,
      names: exercises.map((e) => e.name),
    }),
    goals_line: goalsLine(me?.primary_goal, me?.goals),
    everyday,
    exercises,
    notes,
    skipped,
    edited,
    home_days: (homeRows ?? []).length,
    home_sessions: homeSessions,
    other_logged: otherLogged,
    activities,
    watch_workouts: watchWorkouts,
    own_edits: { who, lines: (editLog ?? []).map((e) => String(e.summary ?? "")).filter(Boolean) },
    avg_sleep_min: avgSleep,
    weight_trend: weightTrend,
    activity,
    notebook: notebookText(notebook),
    older_notes: olderNotes,
    replan: thisWeekPlan ? String(thisWeekPlan.summary ?? "").slice(0, 300) : null,
    last_plan: lastPlan ? { summary: String(lastPlan.summary ?? "").slice(0, 300), days: lastPlanDays } : null,
    days: Array.from(dayInfo.values())
      .sort((a, b) => a.index - b.index)
      .map((d) => ({ day: d.index, label: d.label, type: d.type })),
    library: Array.from(new Set(Array.from(nameById.values()))).slice(0, 150),
    equipment: (Array.isArray(me?.equipment) ? (me?.equipment as unknown[]) : []).filter(
      (v): v is string => typeof v === "string"
    ),
    plan_week: {
      starts: planWeek,
      days_left: Math.max(1, daysBetween(planWeek > today ? planWeek : today, weekEndFor(planWeek)) + 1),
    },
    timing:
      planWeek !== wk.startedOn
        ? `TIMING: today (${today}) is the LAST day of the week you're reading, so its logs are complete. You are planning NEXT week, starting ${planWeek}.`
        : opts.restOfWeek
          ? `TIMING: this is a mid-week redo (today ${today}, day ${daysBetween(wk.startedOn, today) + 1} of the week that started ${wk.startedOn}). You're reading last week AND this week so far. Days already done or skipped this week: ${
              Array.from(doneThisWeek)
                .map((id) => nameOn(id, wk.startedOn) ?? "a day")
                .join(", ") || "none"
            } — never change those; only plan the days still left this week.`
          : null,
  };

  const r = await generateJson({
    job: "review",
    system: REVIEW_SYSTEM_PROMPT,
    user: buildReviewUserMessage(ctx),
    schema: PROPOSAL_JSON_SCHEMA,
    toolName: "propose_changes",
    maxTokens: 12000, // whole-day plans need more room than load tweaks
    deadline,
    effort: "medium",
    track: { supabase, userId: user.id },
  });
  if (!r.ok) return { ok: false, error: r.error, limited: r.limited };
  const parsed = validateProposal(r.data, exercises.length, new Set(Array.from(dayInfo.values()).map((d) => d.index)));
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const proposal = parsed.proposal;
  // The focus rules are kept here, not just asked for.
  proposal.items = fitFocus(proposal.items, planRows, { picked, focus: active, ended: holdAll ? [] : endedFocus });
  if (picked.length)
    for (const dp of proposal.day_plans) {
      // A whole-day plan can't slip in more sets of an exercise the day already has.
      const dayId = Array.from(dayInfo.entries()).find(([, d]) => d.index === dp.day)?.[0];
      for (const e of dp.exercises) {
        const ref = progEx.findIndex((pe) => pe.program_day_id === dayId && (nameById.get(pe.exercise_id as string) ?? "").toLowerCase() === e.name.toLowerCase());
        if (ref < 0 || e.sets == null || planRows[ref].sets == null) continue;
        const item = proposal.items.find((it) => it.ref === ref && it.field === "prescribed_sets");
        e.sets = Math.min(e.sets, Math.max(1, item ? Number(item.new_value) : planRows[ref].sets!));
      }
    }

  // Save the NEW proposal first. Old pending proposals are only removed once
  // the new one (and all its items) saved — a failure never loses a review.
  const { data: propRow, error: pErr } = await supabase
    .from("progression_proposals")
    .insert({
      user_id: user.id,
      program_id: program.id,
      week_start: fromDate,
      plan_week_start: planWeek,
      status: "pending",
      summary: proposal.summary,
      recap: buildRecap({
        sessions: (sessRows ?? []).length - (actRows ?? []).length,
        planned: 0,
        rpes: (setLogs ?? [])
          .filter((x) => !activityIds.has(x.session_id as string) && !homeSessionIds.has(x.session_id as string))
          .map((x) => Number(x.actual_rpe))
          .filter((n) => Number.isFinite(n) && n > 0),
        notes: [...skipped.map((k) => k.note).filter((n): n is string => !!n), ...notes],
        skipped: skipped.length,
        watch: watchWorkouts.length,
        focus: picked,
        raised: raisedParts(proposal.items, planRows, active),
        from: fromDate,
        to: toDate ? addDays(toDate, -1) : today,
        done: (sessRows ?? [])
          .filter((x) => x.type !== "activity" && x.program_day_id)
          .sort((a, b) => String(a.performed_at).localeCompare(String(b.performed_at)))
          .map((x) => {
            const d = localDate(tz, new Date(String(x.performed_at)));
            const lbl = withoutLeftOut((nameOn(x.program_day_id as string, d) ?? "A session").replace(/^Day \d+ \((.*)\)$/, "$1"));
            return `${lbl.split(" — ")[0]} (${new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })})`;
          }),
      }),
    })
    .select("id")
    .single();
  if (pErr || !propRow) return { ok: false, error: "Couldn't save the review." };
  const newId = propRow.id as string;

  const itemRows = proposal.items
    .map((it) => {
      const progExId = refToProgExId.get(it.ref);
      if (!progExId) return null;
      // A redo of a week that already has an approved plan never raises a load
      // (its progression is already in the program). Enforced here, not just asked.
      if (thisWeekPlan && it.field === "suggested_load_value") {
        const row = progEx[it.ref] as Record<string, unknown> | undefined;
        const oldN = Number(currentValue(row, it.field));
        const newN = Number(it.new_value);
        const assist = row?.suggested_load_type === "assist_kg";
        if (Number.isFinite(oldN) && Number.isFinite(newN) && (assist ? newN < oldN : newN > oldN)) return null;
      }
      return {
        user_id: user.id,
        proposal_id: newId,
        program_exercise_id: progExId,
        // The exercise the row holds now: approving checks it still does.
        exercise_id: (progEx[it.ref]?.exercise_id as string | undefined) ?? null,
        field: it.field,
        // The CURRENT value always comes from the program, never the model.
        old_value: currentValue(progEx[it.ref] as Record<string, unknown> | undefined, it.field),
        new_value: it.new_value,
        rationale: it.rationale,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  if (itemRows.length) {
    const { error: itemErr } = await supabase
      .from("proposal_items")
      .insert(itemRows);
    if (itemErr) {
      await supabase
        .from("progression_proposals")
        .delete()
        .eq("id", newId)
        .eq("user_id", user.id);
      return { ok: false, error: "Couldn't save the review items. Your earlier review is unchanged." };
    }
  }

  // Whole days for the planned week (this week only, on approval).
  let dayCount = 0;
  if (proposal.day_plans.length) {
    const idByDayIndex = new Map<number, string>();
    for (const [id, d] of Array.from(dayInfo.entries())) idByDayIndex.set(d.index, id);
    const ids = await resolveExerciseIds(
      supabase,
      user.id,
      proposal.day_plans.flatMap((dp) => dp.exercises.map((e) => ({ name: e.name, category: guessCategory(e.name) })))
    );
    const dayRows = proposal.day_plans
      .map((dp) => {
        const dayId = idByDayIndex.get(dp.day);
        if (!dayId || doneThisWeek.has(dayId)) return null;
        const planRows = progEx.filter((pe) => pe.program_day_id === dayId);
        const used = new Set<string>();
        const items = dp.exercises
          .map((e, i) => {
            const exId = ids.get(e.name.toLowerCase());
            if (!exId) return null;
            // Same exercise the plan already has that day → keep its row (history links up).
            const same = planRows.find((pe) => pe.exercise_id === exId && !used.has(pe.id as string));
            if (same) used.add(same.id as string);
            // Redo of an approved week: a day plan can't raise a load either.
            let loadValue = e.load_value;
            if (thisWeekPlan && loadValue != null) {
              const prog = progEx.find((pe) => pe.exercise_id === exId && pe.suggested_load_value != null);
              const cap = prog ? Number(prog.suggested_load_value) : NaN;
              if (Number.isFinite(cap))
                loadValue = (prog?.suggested_load_type === "assist_kg") ? Math.max(loadValue, cap) : Math.min(loadValue, cap);
            }
            return cleanItem(
              {
                key: same ? (same.id as string) : `c${i}${Math.random().toString(36).slice(2, 10)}`,
                source_id: same ? (same.id as string) : null,
                name: e.name,
                category: guessCategory(e.name),
                activity: false,
                prescribed_sets: e.sets,
                rep_scheme: e.reps,
                suggested_load_value: loadValue,
                suggested_load_type: e.load_type,
                target_rpe_low: null,
                target_rpe_high: null,
                coach_note: e.note,
                swapped_from: null,
              },
              exId
            );
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        // Exercises the coach named but we couldn't save → drop the day, never
        // turn it into a rest day by accident ([] only when the coach meant rest).
        if (dp.exercises.length && !items.length) return null;
        return {
          user_id: user.id,
          proposal_id: newId,
          program_day_id: dayId,
          label: dp.title.slice(0, 60) || null,
          what: dp.what.slice(0, 200),
          rationale: dp.rationale.slice(0, 400) || null,
          edits: items,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (dayRows.length) {
      const { error: dayErr } = await supabase.from("proposal_days").insert(dayRows);
      if (dayErr) {
        console.error(`[weekly plan] day rows: ${dayErr.message}`);
        await supabase.from("progression_proposals").delete().eq("id", newId).eq("user_id", user.id);
        return { ok: false, error: "Couldn't save the plan. Your earlier review is unchanged." };
      }
      dayCount = dayRows.length;
    }
  }

  await supabase
    .from("progression_proposals")
    .delete()
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .eq("status", "pending")
    .neq("id", newId);

  return { ok: true, proposalId: newId, changes: itemRows.length + dayCount, summary: proposal.summary };
}


// ── Week ended → start the next week and build its plan ────────────────────

// An early plan (made on the last day for "next week") follows the week to the
// day it actually starts. Scoped to this user + program.
export async function moveEarlyPlan(supabase: Supa, userId: string, programId: string, plannedStart: string, actualStart: string) {
  if (plannedStart === actualStart) return;
  const { error: pErr } = await supabase
    .from("progression_proposals")
    .update({ plan_week_start: actualStart })
    .eq("user_id", userId)
    .eq("program_id", programId)
    .eq("plan_week_start", plannedStart);
  if (pErr) console.error(`[early plan] move proposals: ${pErr.message}`);
  const { error: dErr } = await supabase
    .from("day_edits")
    .update({ week_started_on: actualStart })
    .eq("user_id", userId)
    .eq("program_id", programId)
    .eq("week_started_on", plannedStart);
  if (dErr) console.error(`[early plan] move days: ${dErr.message}`);
}

export type PrepareResult =
  | { ok: true; state: "not_ended" | "planned" | "nothing_logged" | "limited"; week?: number; changes?: number }
  | { ok: false; error: string };

// When the current week has ended: move to week N+1 (today) and ask the
// coach for its plan. Safe to call twice at once — only one call advances.
export async function prepareWeekPlan(
  supabase: Supa,
  userId: string,
  opts: { deadline: number; notify?: boolean }
): Promise<PrepareResult> {
  const tz = await getUserTz(supabase, userId);
  const status = await getWeekStatus(supabase, userId, tz);
  if (!status || !status.weekEnded) return { ok: true, state: "not_ended" };
  const program = status.program;
  const cur = await loadWeek(supabase, userId, program.id, tz);
  const today = todayLocal(tz);

  // Planned early ("Ask the coach again" on the last day)? Then just move the
  // week on and keep that plan — no second AI run. If the week moves on a later
  // day than expected, the early plan (and its approved days) moves with it.
  const nextStart = addDays(weekEndFor(cur.startedOn), 1);
  const { data: early } = await supabase
    .from("progression_proposals")
    .select("id, status, created_at")
    .eq("user_id", userId)
    .eq("program_id", program.id)
    .eq("plan_week_start", nextStart)
    .in("status", ["pending", "approved", "applying", "building"])
    .order("created_at", { ascending: false })
    .limit(5);
  const earlyRows = early ?? [];
  // A last-day redo still running → let it finish (next run moves the week).
  const runningEarly = earlyRows.some(
    (r) => r.status === "building" && Date.now() - Date.parse(String(r.created_at)) < 6 * 60_000
  );
  if (runningEarly) return { ok: true, state: "not_ended" };
  if (earlyRows.some((r) => r.status !== "building")) {
    let up = supabase
      .from("programs")
      .update({ current_week: cur.week + 1, week_started_on: today })
      .eq("id", program.id)
      .eq("user_id", userId);
    up = cur.stored ? up.eq("week_started_on", cur.stored) : up.is("week_started_on", null);
    const { data: movedEarly, error: upErr } = await up.select("id");
    if (upErr) return { ok: false, error: "Couldn't start the new week." };
    if (!movedEarly || !movedEarly.length) return { ok: true, state: "not_ended" };
    await moveEarlyPlan(supabase, userId, program.id, nextStart, today);
    return { ok: true, state: "planned", week: cur.week + 1, changes: 0 };
  }

  // The "building" marker goes in FIRST, so Train / Today show progress (never
  // a second "Get my plan") from the moment the week moves on.
  const { data: marker } = await supabase
    .from("progression_proposals")
    .insert({ user_id: userId, program_id: program.id, week_start: cur.startedOn, plan_week_start: today, status: "building", summary: "Building…" })
    .select("id")
    .single();
  const dropMarker = async () => {
    if (marker?.id) await supabase.from("progression_proposals").delete().eq("id", marker.id as string).eq("user_id", userId);
  };
  let upd = supabase
    .from("programs")
    .update({ current_week: cur.week + 1, week_started_on: today })
    .eq("id", program.id)
    .eq("user_id", userId);
  upd = cur.stored ? upd.eq("week_started_on", cur.stored) : upd.is("week_started_on", null);
  const { data: moved, error } = await upd.select("id");
  if (error) {
    await dropMarker();
    return { ok: false, error: "Couldn't start the new week." };
  }
  if (!moved || !moved.length) {
    await dropMarker();
    return { ok: true, state: "not_ended" }; // someone else just did it
  }

  const week = cur.week + 1;
  const r = await runWeeklyReview(supabase, userId, { reviewFrom: cur.startedOn, deadline: opts.deadline });
  await dropMarker();
  if (!r.ok) {
    if (r.empty || r.limited) {
      // Remember that this week has no plan to build (no retry loop).
      await supabase.from("progression_proposals").insert({
        user_id: userId,
        program_id: program.id,
        week_start: cur.startedOn,
        plan_week_start: today,
        status: r.limited ? "limited" : "empty",
        summary: r.limited ? "Coach limit used up this month." : "Nothing logged last week.",
      });
      return { ok: true, state: r.limited ? "limited" : "nothing_logged", week };
    }
    // Remember the failure (and which week to review) so Train / Today offer
    // "Try again" and the cron retries once.
    await supabase.from("progression_proposals").insert({
      user_id: userId,
      program_id: program.id,
      week_start: cur.startedOn,
      plan_week_start: today,
      status: "failed",
      summary: r.error.slice(0, 300),
    });
    return { ok: false, error: r.error };
  }
  if (opts.notify !== false) await notifyPlanReady(userId, zoneOf(tz), week, r.proposalId, r.changes);
  return { ok: true, state: "planned", week, changes: r.changes };
}

// Bell + push: "Your Week 6 plan is ready". Written with the service role
// (users can't insert notifications), always for this one user.
export async function notifyPlanReady(userId: string, zone: string, week: number, proposalId: string, changes: number) {
  try {
    const admin = createAdminClient();
    const title = `Your Week ${week} plan is ready`;
    const body = changes
      ? `${changes} change${changes === 1 ? "" : "s"} from last week. Tap to see them — nothing changes until you approve.`
      : "Your coach looked at last week. Tap to see the plan.";
    const { data: ins } = await admin
      .from("notifications")
      .upsert(
        [{ user_id: userId, kind: "review", title, body, url: "/workout/review", dedupe_key: `review:${proposalId}` }],
        { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }
      )
      .select("id");
    if (!ins?.length) return;
    const { data: prefRow } = await admin.from("notification_prefs").select("*").eq("user_id", userId).maybeSingle();
    const prefs = readPrefs(prefRow);
    if (!prefs.enabled) return;
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const now = Number(parts.find((p) => p.type === "hour")?.value) * 60 + Number(parts.find((p) => p.type === "minute")?.value);
    if (inQuietHours(prefs, now)) return; // the bell still has it
    const sent = await pushToUser(admin, userId, { title, body, url: "/workout/review", tag: "review" });
    if (sent > 0)
      await admin.from("notifications").update({ pushed_at: new Date().toISOString() }).eq("id", ins[0].id).eq("user_id", userId);
  } catch (e) {
    console.error(`[weekly plan] notify failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// ── What Train / Today show for the current week's plan ────────────────────

export type PlanState = {
  pending: { id: string; summary: string; itemIds: string[]; dayIds: string[]; chips: string[]; nextWeek: boolean } | null;
  building: boolean; // the coach is working on it right now
  failed: boolean; // the automatic build failed and nothing replaced it
  any: boolean; // the week has a plan row of any kind (decided, empty, limited…)
};

export async function getPlanState(supabase: Supa, userId: string, programId: string, weekStartedOn: string): Promise<PlanState> {
  const { data: rows } = await supabase
    .from("progression_proposals")
    .select("id, status, summary, created_at, plan_week_start")
    .eq("user_id", userId)
    .eq("program_id", programId)
    // This week, plus next week when it was planned early (last-day "Ask again").
    .in("plan_week_start", [weekStartedOn, addDays(weekEndFor(weekStartedOn), 1)])
    .order("created_at", { ascending: false })
    .limit(10);
  const all = rows ?? [];
  const list = all.filter((r) => r.plan_week_start === weekStartedOn);
  const fresh = (iso: unknown) => typeof iso === "string" && Date.now() - Date.parse(iso) < 6 * 60_000;
  const building = all.some((r) => r.status === "building" && fresh(r.created_at));
  const pend = all.find((r) => r.status === "pending");
  // A stale "building" row (the run died) doesn't count as a plan.
  const any = list.some((r) => r.status !== "building" && r.status !== "failed");
  const failed = !building && !any && list.some((r) => r.status === "failed");
  if (!pend) return { pending: null, building, any, failed };
  const [{ data: items }, { data: days }] = await Promise.all([
    supabase.from("proposal_items").select("id, field").eq("user_id", userId).eq("proposal_id", pend.id as string),
    supabase.from("proposal_days").select("id, label, edits").eq("user_id", userId).eq("proposal_id", pend.id as string),
  ]);
  const chips: string[] = [];
  for (const d of days ?? []) chips.push(Array.isArray(d.edits) && d.edits.length === 0 ? "A day → rest" : `→ ${(d.label as string | null) ?? "new day"}`);
  const loads = (items ?? []).filter((i) => i.field === "suggested_load_value").length;
  const others = (items ?? []).length - loads;
  if (loads) chips.push(`${loads} load change${loads === 1 ? "" : "s"}`);
  if (others) chips.push(`${others} other tweak${others === 1 ? "" : "s"}`);
  return {
    pending: {
      id: pend.id as string,
      summary: (pend.summary as string | null) ?? "",
      itemIds: (items ?? []).map((i) => i.id as string),
      dayIds: (days ?? []).map((d) => d.id as string),
      chips: chips.slice(0, 4),
      nextWeek: pend.plan_week_start !== weekStartedOn,
    },
    building,
    any,
    failed: false,
  };
}

// The cron's second chance: this week's automatic build failed once (at least
// 20 min ago) and nothing replaced it → try once more. A second failure stays
// for the user's "Try again".
export async function retryFailedPlan(supabase: Supa, userId: string, deadline: number): Promise<"none" | "planned" | "failed"> {
  const tz = await getUserTz(supabase, userId);
  const status = await getWeekStatus(supabase, userId, tz);
  if (!status || status.weekEnded) return "none";
  const { data: rows } = await supabase
    .from("progression_proposals")
    .select("status, created_at, week_start")
    .eq("user_id", userId)
    .eq("program_id", status.program.id)
    .eq("plan_week_start", status.weekStartedOn);
  const list = rows ?? [];
  const failed = list.filter((r) => r.status === "failed");
  if (failed.length !== 1 || list.some((r) => r.status !== "failed")) return "none";
  if (Date.now() - Date.parse(String(failed[0].created_at)) < 20 * 60_000) return "none";
  const from = await previousWeekStart(supabase, userId, status.program.id, status.weekStartedOn);
  const r = await runWeeklyReview(supabase, userId, { reviewFrom: from, deadline });
  if (r.ok) {
    await notifyPlanReady(userId, zoneOf(tz), status.week, r.proposalId, r.changes);
    return "planned";
  }
  await supabase.from("progression_proposals").insert({
    user_id: userId,
    program_id: status.program.id,
    week_start: from,
    plan_week_start: status.weekStartedOn,
    status: "failed",
    summary: r.error.slice(0, 300),
  });
  return "failed";
}

// Which week to review when building a plan for the current week by hand
// ("Get my plan", "Try again", "Rebuild"): the week the last plan attempt
// reviewed, else the latest earlier week with skips, else 7 days back.
export async function previousWeekStart(supabase: Supa, userId: string, programId: string, current: string): Promise<string> {
  const { data: prev } = await supabase
    .from("progression_proposals")
    .select("week_start")
    .eq("user_id", userId)
    .eq("program_id", programId)
    .eq("plan_week_start", current)
    .not("week_start", "is", null)
    .lt("week_start", current)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const ws = (prev?.week_start as string | null) ?? null;
  if (ws && ws < current) return ws;
  const { data: skip } = await supabase
    .from("day_skips")
    .select("week_started_on")
    .eq("user_id", userId)
    .eq("program_id", programId)
    .lt("week_started_on", current)
    .gte("week_started_on", addDays(current, -13))
    .order("week_started_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (skip?.week_started_on as string | null) ?? addDays(current, -7);
}
