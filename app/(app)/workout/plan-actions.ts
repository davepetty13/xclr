"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { AI_BUDGET_SECONDS } from "@/lib/anthropic";
import { deadlineAfter } from "@/lib/ai-call";
import { getActiveProgram, getWeekStatus } from "@/lib/programs";
import { getUserTz } from "@/lib/goal-change";
import { addDays, todayLocal } from "@/lib/time";
import { loadWeek, prepareWeekPlan, previousWeekStart, runWeeklyReview } from "@/lib/weekly-plan";
import { AVOID_VALUES } from "@/lib/injury";

type Result = { ok: true; state: string } | { ok: false; error: string };

async function me() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

// Train / Today: the week ended → start the next one and build its plan.
export async function prepareMyWeek(): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const r = await prepareWeekPlan(supabase, user.id, { deadline: deadlineAfter(AI_BUDGET_SECONDS.review), notify: false });
  revalidatePath("/", "layout");
  return r.ok ? { ok: true, state: r.state } : { ok: false, error: r.error };
}

// "Get my coach's plan for this week" — the week already started without one
// (started early, or the automatic build failed). Reviews the week before.
export async function buildMyWeekPlan(): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const program = await getActiveProgram(supabase, user.id);
  if (!program) return { ok: false, error: "No active program yet." };
  const tz = await getUserTz(supabase, user.id);
  const wk = await loadWeek(supabase, user.id, program.id, tz);
  const from = await previousWeekStart(supabase, user.id, program.id, wk.startedOn);
  const r = await runWeeklyReview(supabase, user.id, {
    reviewFrom: from,
    deadline: deadlineAfter(AI_BUDGET_SECONDS.review),
  });
  revalidatePath("/", "layout");
  if (!r.ok) return { ok: false, error: r.empty ? "Nothing was logged last week, so there's nothing to plan from yet." : r.error };
  return { ok: true, state: "planned" };
}

// "Ask the coach again" (e.g. after saving an injury to the notebook), even
// after approving. The new plan replaces any pending one.
//  - week already over → start the new week and plan it (same as "Get my plan")
//  - last day of the week → read this week and plan NEXT week
//  - mid-week → read last week + this week so far; only the days left change
// A redo of a week that already has an approved plan never raises a load.
export async function askCoachAgain(): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const tz = await getUserTz(supabase, user.id);
  const status = await getWeekStatus(supabase, user.id, tz);
  if (!status) return { ok: false, error: "No active program yet." };
  const program = status.program;
  if (status.weekEnded) return prepareMyWeek();
  const wk = await loadWeek(supabase, user.id, program.id, tz);
  const today = todayLocal(tz);
  const lastDay = today >= status.weekEndsOn;
  if (wk.week <= 1 && !lastDay) return { ok: false, error: "Your coach plans from your first week's logs — try again at the end of this week." };
  const nextStart = addDays(status.weekEndsOn, 1);
  const planWeek = lastDay ? nextStart : wk.startedOn;
  // Worked out BEFORE the marker goes in (the marker would otherwise be "the last plan").
  const from = lastDay ? wk.startedOn : await previousWeekStart(supabase, user.id, program.id, wk.startedOn);
  // One at a time: not while a plan is being built or was asked for just now.
  const { data: recent } = await supabase
    .from("progression_proposals")
    .select("id")
    .eq("user_id", user.id)
    .eq("program_id", program.id)
    .in("plan_week_start", [wk.startedOn, nextStart])
    .gte("created_at", new Date(Date.now() - 3 * 60_000).toISOString())
    .limit(1);
  if (recent && recent.length) return { ok: false, error: "Your coach just planned this. Give it a few minutes." };
  // Marker first, so a second tap (or another tab) is refused while this runs.
  const { data: marker } = await supabase
    .from("progression_proposals")
    .insert({ user_id: user.id, program_id: program.id, week_start: from, plan_week_start: planWeek, status: "building", summary: "Replanning…" })
    .select("id")
    .single();
  if (!marker) return { ok: false, error: "Couldn't start your coach. Try again." };
  let r: Result;
  try {
    const run = lastDay
      ? await runWeeklyReview(supabase, user.id, { planNext: true, planWeek, deadline: deadlineAfter(AI_BUDGET_SECONDS.review) })
      : await runWeeklyReview(supabase, user.id, {
          reviewFrom: from,
          restOfWeek: true,
          planWeek,
          deadline: deadlineAfter(AI_BUDGET_SECONDS.review),
        });
    r = run.ok
      ? { ok: true, state: lastDay ? "planned_next" : "planned" }
      : { ok: false, error: run.empty ? "Nothing logged yet to plan from." : run.error };
  } catch {
    r = { ok: false, error: "That took too long or the connection dropped. Try again." };
  }
  // Always remove the marker: a failed redo must never look like a failed
  // automatic build (that would trigger a full-week retry).
  await supabase.from("progression_proposals").delete().eq("id", marker.id as string).eq("user_id", user.id);
  revalidatePath("/", "layout");
  return r;
}

// "It's healed" / "Change date" on a short-term injury (consent already given
// — the row exists). Own row only.
export async function updateInjury(id: string, change: { healed?: boolean; until?: string }): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "That injury is gone." };
  // Health info: edits need consent on, like every other health write.
  const { data: prof } = await supabase.from("profiles").select("health_data_consent_at").eq("id", user.id).maybeSingle();
  if (!prof?.health_data_consent_at) return { ok: false, error: "Turn on health notes first: You → Health and injuries." };
  const tz = await getUserTz(supabase, user.id);
  const today = todayLocal(tz);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (change.healed) {
    patch.until = addDays(today, -1);
    patch.check_answer = "healed";
    patch.checked_at = patch.updated_at;
  } else if (typeof change.until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(change.until)) {
    if (change.until <= today || change.until > addDays(today, 365)) return { ok: false, error: "Pick a date after today, within a year." };
    patch.until = change.until;
    // A new end date asks "How does it feel?" again when it comes.
    patch.check_answer = null;
    patch.checked_at = null;
  } else return { ok: false, error: "Nothing to change." };
  const { error } = await supabase.from("medical_conditions").update(patch).eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  revalidatePath("/", "layout");
  return { ok: true, state: "saved" };
}

// "Keep this in your plan?" — save a short-term injury (health info, so only
// with health consent; `consent` turns it on from the same card).
export async function saveInjury(input: {
  label: string;
  note?: string | null;
  until: string;
  avoid: string[];
  consent?: boolean;
  since?: string | null; // when it started (coach notebook)
}): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const label = typeof input?.label === "string" ? input.label.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (!label) return { ok: false, error: "Name it, e.g. \"Pelvic sprain\"." };
  const tz = await getUserTz(supabase, user.id);
  const today = todayLocal(tz);
  const until = typeof input.until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.until) ? input.until : "";
  if (!until || until <= today || until > addDays(today, 365)) return { ok: false, error: "Pick an end date in the next year." };
  const avoid = Array.from(new Set((Array.isArray(input.avoid) ? input.avoid : []).filter((a) => AVOID_VALUES.includes(a))));
  const since =
    typeof input.since === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.since) && input.since <= today && input.since >= addDays(today, -365)
      ? input.since
      : today;

  const { data: prof } = await supabase.from("profiles").select("health_data_consent_at").eq("id", user.id).maybeSingle();
  if (!prof?.health_data_consent_at) {
    if (input.consent !== true) return { ok: false, error: "Tick \"Let Xclr keep health info\" to save this." };
    const now = new Date().toISOString();
    const { error: cErr } = await supabase.from("profiles").update({ health_data_consent_at: now, updated_at: now }).eq("id", user.id);
    if (cErr) return { ok: false, error: "Couldn't turn health info on. Try again." };
  }
  const note = typeof input.note === "string" ? input.note.replace(/\s+/g, " ").trim().slice(0, 300) || null : null;
  const { error } = await supabase.from("medical_conditions").insert({
    user_id: user.id,
    condition: label,
    notes: note,
    active: true,
    source: "manual",
    until,
    avoid,
    since,
  });
  if (error) {
    console.error(`[injury] save failed: ${error.message}`);
    return { ok: false, error: "Couldn't save that. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, state: "saved" };
}
