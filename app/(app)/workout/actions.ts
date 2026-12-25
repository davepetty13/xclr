"use server";

import { createClient } from "@/lib/supabase/server";
import { stillWaiting } from "@/lib/pending-plan";
import { AI_BUDGET_SECONDS } from "@/lib/anthropic";
import { deadlineAfter } from "@/lib/ai-call";
import { getActiveProgram, getWeekStatus, weekEndFor } from "@/lib/programs";
import { getUserTz } from "@/lib/goal-change";
import { addDays, localDayStartISO, noonOnLocalDateISO, todayLocal, type TzLike } from "@/lib/time";
import { resolveExerciseIds } from "@/lib/exercises";
import { ACTIVITY_DAYS_BACK, cleanName, parseDayEdits } from "@/lib/day-edits";
import { asCategory, guessCategory } from "@/lib/home-swaps";
import { coerceFieldValue, type ProposalField } from "@/lib/proposal-schema";
import { currentValue, loadWeek, moveEarlyPlan, runWeeklyReview } from "@/lib/weekly-plan";

export type SimpleResult = { ok: true } | { ok: false; error: string };

export type SetInput = {
  exercise_id: string; // "" when the exercise must be found / added by name
  exercise_name?: string | null; // a home swap (At home today) or typed exercise
  category?: string | null;
  set_index: number;
  load_value: number | null;
  load_type: string | null;
  reps: number | null;
  rpe: number | null;
};

export type NewWeekResult =
  | { ok: true; week: number; hasProposal: boolean; reviewFrom: string }
  | { ok: false; error: string };

type Supa = ReturnType<typeof createClient>;

// Begin the next training week (local today). Repeat keeps the week number;
// fresh moves to N+1. Unfinished days simply stay unlogged (history shows them
// as skipped). Pending coach changes are NEVER applied here.
async function advanceWeek(
  supabase: Supa,
  userId: string,
  programId: string,
  mode: "repeat" | "fresh",
  tz: TzLike
): Promise<{ ok: true; week: number; previousStart: string } | { ok: false }> {
  const cur = await loadWeek(supabase, userId, programId, tz);
  const week = mode === "fresh" ? cur.week + 1 : cur.week;
  // Only if the week is still the one we read (a double tap, or the weekly
  // plan having just started the next week, can't move it twice).
  let q = supabase
    .from("programs")
    .update({ current_week: week, week_started_on: todayLocal(tz) })
    .eq("id", programId)
    .eq("user_id", userId);
  q = cur.stored ? q.eq("week_started_on", cur.stored) : q.is("week_started_on", null);
  const { data: moved, error } = await q.select("id");
  if (error || !moved?.length) return { ok: false };
  // A plan made early for next week follows the week to today.
  await moveEarlyPlan(supabase, userId, programId, addDays(weekEndFor(cur.startedOn), 1), todayLocal(tz));
  return { ok: true, week, previousStart: cur.startedOn };
}

// "Start a new week" — the user picks Repeat week N or Fresh week N+1.
export async function startNewWeek(mode: "repeat" | "fresh"): Promise<NewWeekResult> {
  if (mode !== "repeat" && mode !== "fresh") return { ok: false, error: "Pick repeat or fresh." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };

  const program = await getActiveProgram(supabase, user.id);
  if (!program) return { ok: false, error: "No active program yet." };
  const tz = await getUserTz(supabase, user.id);

  const r = await advanceWeek(supabase, user.id, program.id, mode, tz);
  if (!r.ok) return { ok: false, error: "Couldn't start the new week." };

  const { count } = await supabase
    .from("progression_proposals")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .eq("status", "pending")
    .or(stillWaiting());

  return { ok: true, week: r.week, hasProposal: (count ?? 0) > 0, reviewFrom: r.previousStart };
}

// Log a session's actual sets against a prescribed program day.
export async function logSession(
  programDayId: string,
  type: string | null,
  sets: SetInput[],
  myNote: string,
  home = false // "At home today" was on: home loads, kept apart from gym sets
): Promise<{ ok: true; sessionId: string } | { ok: false; error: string }> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const note = typeof myNote === "string" ? myNote.trim().slice(0, 1000) : "";
  const sessionType = typeof type === "string" ? type.slice(0, 40) : null;

  // Only keep sets the user actually logged (reps or load present).
  const logged = (Array.isArray(sets) ? sets : []).filter(
    (s) => s && (s.exercise_id || s.exercise_name) && (s.reps != null || s.load_value != null)
  );
  if (logged.length > 300) return { ok: false, error: "That's a lot of sets. Split it into two sessions." };
  if (!logged.length && !note)
    return { ok: false, error: "Log at least one set first." };

  // The day must belong to the caller's ACTIVE program.
  const program = await getActiveProgram(supabase, user.id);
  if (!program) return { ok: false, error: "No active program yet." };
  const { data: dayRow } = await supabase
    .from("program_days")
    .select("id")
    .eq("id", programDayId)
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .maybeSingle();
  if (!dayRow) return { ok: false, error: "That day isn't in your current program. Refresh and try again." };

  // Home swaps arrive by name: find (or add) them in the user's own list, so
  // each set records the exercise actually performed.
  const wanted = new Map<string, { name: string; category: string | null }>();
  for (const s of logged) {
    if (s.exercise_id) continue;
    const n = cleanName(s.exercise_name);
    if (n && !wanted.has(n.toLowerCase()))
      wanted.set(n.toLowerCase(), { name: n, category: asCategory(s.category) ?? guessCategory(n) });
  }
  if (wanted.size > 30) return { ok: false, error: "Too many different exercises in one session." };
  const idByLower = wanted.size
    ? await resolveExerciseIds(supabase, user.id, Array.from(wanted.values()))
    : new Map<string, string>();
  const real = logged
    .map((s) =>
      s.exercise_id
        ? s
        : { ...s, exercise_id: idByLower.get(cleanName(s.exercise_name)?.toLowerCase() ?? "") ?? "" }
    )
    .filter((s) => typeof s.exercise_id === "string" && s.exercise_id !== "");
  if (logged.length && !real.length)
    return { ok: false, error: "Couldn't match those exercises. Refresh and try again." };

  // Sets may only reference the caller's own exercises; numbers are clamped.
  const { data: ownEx } = await supabase
    .from("exercises")
    .select("id")
    .eq("user_id", user.id)
    .in("id", Array.from(new Set(real.map((s) => s.exercise_id))));
  const ownIds = new Set((ownEx ?? []).map((e) => e.id as string));
  const LOAD_TYPES = new Set(["total_kg", "per_side_kg", "assist_kg", "bodyweight", "time_min", "none"]);
  const clamp = (v: number | null, lo: number, hi: number) =>
    v == null || !Number.isFinite(v) ? null : Math.min(hi, Math.max(lo, v));
  const safeSets = real
    .filter((s) => ownIds.has(s.exercise_id))
    .map((s) => ({
      ...s,
      set_index: Math.round(clamp(s.set_index, 1, 50) ?? 1),
      load_value: clamp(s.load_value, 0, 1000),
      load_type: s.load_type && LOAD_TYPES.has(s.load_type) ? s.load_type : null,
      reps: s.reps == null ? null : Math.round(clamp(s.reps, 0, 1000) ?? 0),
      rpe: clamp(s.rpe, 0, 10),
    }));
  if (real.length && !safeSets.length)
    return { ok: false, error: "Those exercises aren't in your program. Refresh and try again." };

  const { data: session, error: sErr } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      program_day_id: programDayId,
      type: sessionType,
      my_note: note || null,
      performed_at: new Date().toISOString(),
      at_home: home === true,
    })
    .select("id")
    .single();
  if (sErr || !session) return { ok: false, error: "Couldn't start the session." };

  if (safeSets.length) {
    const rows = safeSets.map((s) => ({
      user_id: user.id,
      session_id: session.id as string,
      exercise_id: s.exercise_id,
      set_index: s.set_index,
      actual_load_value: s.load_value,
      actual_load_type: s.load_type,
      actual_reps: s.reps,
      actual_rpe: s.rpe,
    }));
    const { error: setErr } = await supabase.from("set_logs").insert(rows);
    if (setErr) {
      // Don't leave an empty session behind that would mark the day done.
      await supabase
        .from("workout_sessions")
        .delete()
        .eq("id", session.id as string)
        .eq("user_id", user.id);
      return { ok: false, error: "Couldn't save your sets. Nothing was logged — try again." };
    }
  }
  return { ok: true, sessionId: session.id as string };
}

// Generate the week's progression proposal (Doc 02 §4). Never auto-applies —
// it writes a pending proposal + items the user reviews.
//
// Window: the current training week (local midnight of week_started_on → now).
// `reviewFrom` (the previous week's start, handed back by startNewWeek) reviews
// the week that just ended instead: reviewFrom → start of the current week.
export async function generateWeeklyReview(reviewFrom?: string): Promise<SimpleResult> {
  const deadline = deadlineAfter(AI_BUDGET_SECONDS.review);
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const r = await runWeeklyReview(supabase, user.id, { reviewFrom, deadline });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

// Apply approved items to the program, mark the proposal decided. Items not in
// approvedItemIds are kept as-is (no change). Nothing auto-applies.
// startNextWeek is kept for call compatibility and ignored: starting a week is
// always the user's separate Repeat / Fresh choice.
export async function applyProposal(
  proposalId: string,
  approvedItemIds: string[],
  startNextWeek = false,
  approvedDayIds: string[] = []
): Promise<SimpleResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };

  // Claim the proposal in ONE conditional update (pending → applying) so a
  // double tap can't apply it twice.
  const { data: claimed } = await supabase
    .from("progression_proposals")
    .update({ status: "applying" })
    .eq("id", proposalId)
    .eq("user_id", user.id)
    .eq("status", "pending")
    .select("status, program_id, week_start, plan_week_start");
  const prop = claimed?.[0];
  if (!prop) return { ok: false, error: "That review was already decided, or it's gone." };

  // Load the proposal's items (RLS-scoped) so a client can't apply arbitrary rows.
  const { data: items } = await supabase
    .from("proposal_items")
    .select("id, program_exercise_id, exercise_id, field, old_value, new_value")
    .eq("user_id", user.id)
    .eq("proposal_id", proposalId);
  if (!items) {
    await supabase.from("progression_proposals").update({ status: "pending" }).eq("id", proposalId).eq("user_id", user.id);
    return { ok: false, error: "That review is gone." };
  }

  // The rows as they are NOW. An item only applies if its row still holds
  // the exercise (and the value) the coach looked at — a swap or your own
  // change since the review makes it out of date, and it's refused.
  const approved = new Set(approvedItemIds);
  const wantedRows = Array.from(
    new Set(items.filter((it) => approved.has(it.id as string)).map((it) => it.program_exercise_id as string))
  );
  const { data: liveRows } = wantedRows.length
    ? await supabase
        .from("program_exercises")
        .select("id, exercise_id, prescribed_sets, rep_scheme, suggested_load_value, coach_note")
        .eq("user_id", user.id)
        .in("id", wantedRows)
    : { data: [] as Record<string, unknown>[] };
  const liveById = new Map((liveRows ?? []).map((r) => [r.id as string, r as Record<string, unknown>]));

  let appliedItems = 0;
  let failedItems = 0;
  let staleItems = 0;
  for (const it of items) {
    if (!approved.has(it.id as string)) continue;
    const live = liveById.get(it.program_exercise_id as string);
    if (
      !live ||
      !it.exercise_id ||
      live.exercise_id !== it.exercise_id ||
      currentValue(live, it.field as string) !== ((it.old_value as string | null) ?? "")
    ) {
      staleItems++;
      continue;
    }
    const coerced = coerceFieldValue(
      it.field as ProposalField,
      it.new_value as string
    );
    if (!coerced) continue;
    const { error: upErr } = await supabase
      .from("program_exercises")
      .update({ [coerced.column]: coerced.value })
      .eq("id", it.program_exercise_id as string)
      .eq("user_id", user.id);
    if (upErr) {
      console.error(`[applyProposal] item ${it.id}: ${upErr.message}`);
      failedItems++;
    } else appliedItems++;
  }
  // "Ask the coach again": a second approved plan for the same week replaces
  // the first one's day changes (days it doesn't mention go back to normal).
  const replanWeek = (prop.plan_week_start as string | null) ?? null;
  if (replanWeek) {
    const { data: prior } = await supabase
      .from("progression_proposals")
      .select("id")
      .eq("user_id", user.id)
      .eq("program_id", prop.program_id as string)
      .eq("plan_week_start", replanWeek)
      .eq("status", "approved")
      .neq("id", proposalId)
      .limit(1);
    if (prior && prior.length) {
      // Days already trained or skipped that week keep what they were.
      const tzR = await getUserTz(supabase, user.id);
      const [{ data: doneS }, { data: skipS }] = await Promise.all([
        supabase
          .from("workout_sessions")
          .select("program_day_id")
          .eq("user_id", user.id)
          .gte("performed_at", localDayStartISO(replanWeek, tzR))
          .not("program_day_id", "is", null),
        supabase
          .from("day_skips")
          .select("program_day_id")
          .eq("user_id", user.id)
          .eq("program_id", prop.program_id as string)
          .eq("week_started_on", replanWeek),
      ]);
      const keep = Array.from(
        new Set([...(doneS ?? []), ...(skipS ?? [])].map((x) => x.program_day_id as string).filter((x) => /^[0-9a-f-]{36}$/i.test(x)))
      );
      let clr = supabase
        .from("day_edits")
        .delete()
        .eq("user_id", user.id)
        .eq("program_id", prop.program_id as string)
        .eq("week_started_on", replanWeek)
        .eq("source", "coach");
      if (keep.length) clr = clr.not("program_day_id", "in", `(${keep.join(",")})`);
      const { error: clrErr } = await clr;
      if (clrErr) console.error(`[applyProposal] clear old coach days: ${clrErr.message}`);
    }
  }
  // Coach-planned days → "this week only" day edits for the planned week. Only
  // while that week is still the current one (a plan for an old week is stale).
  const wantedDays = new Set(Array.isArray(approvedDayIds) ? approvedDayIds.filter((x) => typeof x === "string") : []);
  if (wantedDays.size) {
    const { data: dayRows } = await supabase
      .from("proposal_days")
      .select("id, program_day_id, label, edits")
      .eq("user_id", user.id)
      .eq("proposal_id", proposalId);
    const { data: progRow } = await supabase
      .from("programs")
      .select("week_started_on")
      .eq("id", prop.program_id as string)
      .eq("user_id", user.id)
      .maybeSingle();
    const planWeek = (prop.plan_week_start as string | null) ?? null;
    const cur = (progRow?.week_started_on as string | null) ?? null;
    // This week, or next week when it was planned early on the last day.
    const sameWeek = !!planWeek && !!cur && (cur === planWeek || addDays(weekEndFor(cur), 1) === planWeek);
    // Only days of this proposal's own program (never a row pointing elsewhere).
    const { data: ownDays } = await supabase
      .from("program_days")
      .select("id")
      .eq("user_id", user.id)
      .eq("program_id", prop.program_id as string);
    const ownDayIds = new Set((ownDays ?? []).map((x) => x.id as string));
    for (const d of dayRows ?? []) {
      if (!wantedDays.has(d.id as string) || !ownDayIds.has(d.program_day_id as string)) continue;
      if (!sameWeek) {
        staleItems++;
        continue;
      }
      const { error: dErr } = await supabase.from("day_edits").upsert(
        {
          user_id: user.id,
          program_id: prop.program_id as string,
          program_day_id: d.program_day_id as string,
          week_started_on: planWeek,
          edits: parseDayEdits(d.edits),
          label: (d.label as string | null) ?? null,
          source: "coach",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,program_day_id,week_started_on" }
      );
      if (dErr) {
        console.error(`[applyProposal] day ${d.id}: ${dErr.message}`);
        failedItems++;
      } else appliedItems++;
    }
  }

  if (failedItems) {
    // Leave it pending so the user can try again; say plainly what happened.
    await supabase.from("progression_proposals").update({ status: "pending" }).eq("id", proposalId).eq("user_id", user.id);
    return {
      ok: false,
      error: `${appliedItems} change${appliedItems === 1 ? "" : "s"} saved, ${failedItems} didn't. Try again.`,
    };
  }

  const { error: decErr } = await supabase
    .from("progression_proposals")
    .update({ status: appliedItems ? "approved" : "rejected", decided_at: new Date().toISOString() })
    .eq("id", proposalId)
    .eq("user_id", user.id);
  if (decErr) return { ok: false, error: "Couldn't finalize the review." };
  if (staleItems)
    return {
      ok: false,
      error: `${appliedItems} change${appliedItems === 1 ? "" : "s"} saved. ${staleItems} ${
        staleItems === 1 ? "was" : "were"
      } skipped because you changed that exercise after the review.`,
    };

  // Deciding a review never starts a week by itself: the user picks
  // Repeat or Fresh separately (decision 4). `startNextWeek` is ignored.
  void startNextWeek;

  return { ok: true };
}


// ── Skip a day ──────────────────────────────────────────────────────────────
// Marks a planned training day as skipped for THIS week, with an optional note
// ("sick", "work ran late"). Nothing about the program changes; the weekly
// review reads skips + notes so the coach can adjust kindly.
export async function skipDay(programDayId: string, note?: string): Promise<SimpleResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof programDayId !== "string" || !programDayId)
    return { ok: false, error: "Pick a day to skip." };

  const tz = await getUserTz(supabase, user.id);
  const status = await getWeekStatus(supabase, user.id, tz);
  if (!status) return { ok: false, error: "No active program." };
  if (status.weekEnded) return { ok: false, error: "This week has ended. Start a new week first." };
  const day = status.days.find((d) => d.id === programDayId);
  if (!day) return { ok: false, error: "That day isn't in your current program. Refresh and try again." };
  if (day.type === "rest") return { ok: false, error: "Rest days don't need skipping." };
  if (!day.inWeek) return { ok: false, error: "That day isn't planned this week." };
  if (day.done) return { ok: false, error: "You already logged this day." };
  if (day.skipped) return { ok: true };

  // One line, no double quotes: the note is quoted inside the review prompt.
  const clean =
    typeof note === "string"
      ? note.replace(/[\r\n\t]+/g, " ").replace(/"/g, "'").trim().slice(0, 300)
      : "";
  const { error } = await supabase.from("day_skips").insert({
    user_id: user.id,
    program_id: status.program.id,
    program_day_id: programDayId,
    week_started_on: status.weekStartedOn,
    note: clean || null,
  });
  if (error && error.code === "23505") return { ok: true }; // already skipped (double tap)
  if (error) {
    console.error(`[skipDay] ${error.message}`);
    return { ok: false, error: "Couldn't skip that day. Try again." };
  }
  return { ok: true };
}

export async function undoSkip(skipId: string): Promise<SimpleResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof skipId !== "string" || !skipId) return { ok: false, error: "Nothing to undo." };
  const { error } = await supabase.from("day_skips").delete().eq("id", skipId).eq("user_id", user.id);
  if (error) {
    console.error(`[undoSkip] ${error.message}`);
    return { ok: false, error: "Couldn't undo the skip. Try again." };
  }
  return { ok: true };
}

// ── Add an extra activity ───────────────────────────────────────────────────
// Badminton, a run, a home workout… logged as its own session (type
// 'activity', no program day, so no day is marked done) with one set row
// holding the minutes. kcal is only what the user typed — never estimated.

export type ActivityInput = {
  name: string;
  minutes: number;
  effort: "easy" | "moderate" | "hard";
  kcal: number | null;
  note: string;
  date: string; // local YYYY-MM-DD
};

export async function logActivity(input: ActivityInput): Promise<SimpleResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  if (!input || typeof input !== "object") return { ok: false, error: "Nothing to save." };

  const name = cleanName(input.name, 60);
  if (!name) return { ok: false, error: "Pick or type the activity." };
  const minutes = typeof input.minutes === "number" && Number.isFinite(input.minutes) ? Math.round(input.minutes) : NaN;
  if (!(minutes >= 1 && minutes <= 1440)) return { ok: false, error: "Minutes should be between 1 and 1440." };
  const effort = input.effort === "easy" || input.effort === "moderate" || input.effort === "hard" ? input.effort : null;
  if (!effort) return { ok: false, error: "Pick how hard it felt." };
  let kcal: number | null = null;
  if (input.kcal != null) {
    if (typeof input.kcal !== "number" || !Number.isFinite(input.kcal) || input.kcal < 0 || input.kcal > 10000)
      return { ok: false, error: "Calories should be between 0 and 10000, or left blank." };
    kcal = Math.round(input.kcal);
  }
  const note =
    typeof input.note === "string" ? input.note.replace(/[\r\n\t]+/g, " ").replace(/"/g, "'").trim().slice(0, 1000) : "";

  const tz = await getUserTz(supabase, user.id);
  const today = todayLocal(tz);
  const date = typeof input.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : null;
  if (!date || date > today || date < addDays(today, -ACTIVITY_DAYS_BACK))
    return { ok: false, error: `Pick today or a day in the last ${ACTIVITY_DAYS_BACK} days.` };

  const category = guessCategory(name) ?? "cardio";
  const idByLower = await resolveExerciseIds(supabase, user.id, [{ name, category }]);
  const exerciseId = idByLower.get(name.toLowerCase());
  if (!exerciseId) return { ok: false, error: "Couldn't save that activity. Try again." };

  const { data: session, error: sErr } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      program_day_id: null,
      type: "activity",
      my_note: note || null,
      performed_at: date === today ? new Date().toISOString() : noonOnLocalDateISO(date, tz),
      duration_min: minutes,
      effort,
      kcal,
    })
    .select("id")
    .single();
  if (sErr || !session) {
    console.error(`[logActivity] ${sErr?.message}`);
    return { ok: false, error: "Couldn't save that activity. Try again." };
  }
  const { error: setErr } = await supabase.from("set_logs").insert({
    user_id: user.id,
    session_id: session.id as string,
    exercise_id: exerciseId,
    set_index: 1,
    actual_load_value: minutes,
    actual_load_type: "time_min",
  });
  if (setErr) {
    await supabase.from("workout_sessions").delete().eq("id", session.id as string).eq("user_id", user.id);
    return { ok: false, error: "Couldn't save that activity. Nothing was logged — try again." };
  }
  return { ok: true };
}
