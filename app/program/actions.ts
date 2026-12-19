"use server";

import { createClient } from "@/lib/supabase/server";
import { generateJson } from "@/lib/ai-json";
import { AI_BUDGET_SECONDS } from "@/lib/anthropic";
import { deadlineAfter } from "@/lib/ai-call";
import { getUserTz } from "@/lib/goal-change";
import { todayLocal } from "@/lib/time";
import { AVOID_TEXT, loadNotebook } from "@/lib/coach-notebook";
import { equipmentFromProfile, goalsFromProfile } from "@/lib/onboarding";
import {
  PROGRAM_JSON_SCHEMA,
  validateProgram, describeProgramShape,
  type GeneratedProgram,
} from "@/lib/program-schema";
import {
  PROGRAM_SYSTEM_PROMPT,
  buildProgramUserMessage,
  type ProgramInputs,
} from "@/lib/program-prompt";

export type GenerateResult =
  | { ok: true; program: GeneratedProgram }
  | { ok: false; error: string };

export type ApproveResult = { ok: true } | { ok: false; error: string };

// Generate a first program via Claude. Returns the validated JSON for PREVIEW —
// nothing is written to the DB until the user approves (Doc 02 §1: signup ends
// with an approved program, not an imposed one).
export async function generateProgram(): Promise<GenerateResult> {
  const deadline = deadlineAfter(AI_BUDGET_SECONDS.program);
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out — sign in again." };

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "display_name, primary_goal, goals, sports, training_days_per_week, session_minutes, preferred_days, preferred_time, training_experience, equipment_access, equipment, height_cm, goal_weight_kg, health_data_consent_at, training_notes"
    )
    .eq("id", user.id)
    .single();
  if (!profile || profile.height_cm == null)
    return { ok: false, error: "Finish onboarding first." };

  const { data: latestWeight } = await supabase
    .from("weights")
    .select("kg")
    .eq("user_id", user.id)
    .order("measured_on", { ascending: false })
    .limit(1)
    .maybeSingle();

  // The coach notebook (v3.20). Health/injuries only when consent is set
  // (Spec §11 hard rule — loadNotebook returns none otherwise).
  const nb = await loadNotebook(supabase, user.id, todayLocal(await getUserTz(supabase, user.id)));
  const avoidText = (a: string[]) => (a.length ? `; avoid: ${a.map((x) => AVOID_TEXT[x] ?? x).join(", ")}` : "");
  const medical: { condition: string; notes: string | null }[] = [
    ...nb.injuries.map((i) => ({ condition: `${i.title} [short-term until ${i.until}${avoidText(i.avoid)}]`, notes: i.notes })),
    ...nb.ended.map((i) => ({ condition: `${i.title} [ended ${i.until} — ease back in]`, notes: null })),
    ...nb.health.map((h) => ({ condition: `${h.title}${h.avoid.length ? ` [${avoidText(h.avoid).slice(2)}]` : ""}`, notes: h.notes })),
  ];
  const notebookLines = [
    ...nb.preferences.map((p) => `Preference${p.until ? ` (until ${p.until})` : ""}: "${p.title}"${p.detail ? ` — "${p.detail}"` : ""}`),
    ...nb.life.map((l) => `Life${l.until ? ` (until ${l.until})` : ""}: "${l.title}"${l.detail ? ` — "${l.detail}"` : ""}`),
  ];

  const inputs: ProgramInputs = {
    display_name: profile.display_name ?? null,
    primary_goal: profile.primary_goal ?? "general_health",
    goals: goalsFromProfile(profile.primary_goal, profile.goals),
    sports: Array.isArray(profile.sports) ? (profile.sports as string[]) : [],
    training_days_per_week: Number(profile.training_days_per_week) || 4,
    session_minutes: Number(profile.session_minutes) || 60,
    preferred_days: Array.isArray(profile.preferred_days)
      ? (profile.preferred_days as string[])
      : [],
    preferred_time: (profile.preferred_time as string | null) ?? null,
    training_experience: profile.training_experience ?? "intermediate",
    equipment_access: profile.equipment_access ?? "commercial_gym",
    equipment: equipmentFromProfile(profile.equipment, profile.equipment_access),
    height_cm: Number(profile.height_cm) || null,
    current_weight_kg: latestWeight ? Number(latestWeight.kg) : null,
    goal_weight_kg:
      profile.goal_weight_kg != null ? Number(profile.goal_weight_kg) : null,
    medical,
    notebook: notebookLines,
    training_notes: (profile.training_notes as string | null) ?? null,
  };

  // Forced tool use returns the §3c JSON; validateProgram is the source of truth.
  const r = await generateJson({
    job: "program",
    system: PROGRAM_SYSTEM_PROMPT,
    user: buildProgramUserMessage(inputs),
    schema: PROGRAM_JSON_SCHEMA,
    toolName: "save_program",
    maxTokens: 16000,
    deadline,
    effort: "medium",
    track: { supabase, userId: user.id },
  });
  if (!r.ok) return { ok: false, error: r.error };
  const result = validateProgram(r.data);
  if (!result.ok) {
    console.error(`[program] rejected: ${result.error} ${describeProgramShape(r.data)}`);
    return { ok: false, error: `${result.error} Tap Try again — it usually works on the next go.` };
  }
  return { ok: true, program: result.program };
}

// Approve (and optionally edited) program → write the plan-layer rows and make
// it active. Any prior active program is deactivated first (goal/sport-change
// regeneration reuses this path). All writes are RLS-scoped to the caller.
export async function approveProgram(
  program: GeneratedProgram
): Promise<ApproveResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out — sign in again." };

  const check = validateProgram(program);
  if (!check.ok) return { ok: false, error: check.error };
  const prog = check.program;

  // The new program is written INACTIVE first; the old one is only switched
  // off once everything saved, so a failure never leaves you without a program.

  // 2. Resolve exercise names → ids (unique per user, case-insensitive).
  const byLower = new Map<string, { name: string; category: string | null }>();
  for (const d of prog.days) {
    for (const e of d.exercises) {
      const lo = e.exercise.toLowerCase();
      if (!byLower.has(lo)) byLower.set(lo, { name: e.exercise, category: e.category });
    }
  }
  const idByLower = new Map<string, string>();
  const { data: existing } = await supabase
    .from("exercises")
    .select("id, name")
    .eq("user_id", user.id);
  for (const row of existing ?? [])
    idByLower.set((row.name as string).toLowerCase(), row.id as string);

  const missing = Array.from(byLower.entries()).filter(([lo]) => !idByLower.has(lo));
  if (missing.length) {
    const { data: inserted, error: exErr } = await supabase
      .from("exercises")
      .insert(
        missing.map(([, v]) => ({
          user_id: user.id,
          name: v.name,
          category: v.category,
        }))
      )
      .select("id, name");
    if (exErr) return { ok: false, error: "Couldn't save exercises." };
    for (const row of inserted ?? [])
      idByLower.set((row.name as string).toLowerCase(), row.id as string);
  }

  // 3. Insert the program — week 1 starts today (the user's local date).
  const today = todayLocal(await getUserTz(supabase, user.id));
  const { data: programRow, error: pErr } = await supabase
    .from("programs")
    .insert({
      user_id: user.id,
      name: prog.program.name,
      goal: prog.program.goal,
      active: false,
      week_start: today,
      current_week: 1,
      week_started_on: today,
    })
    .select("id")
    .single();
  if (pErr || !programRow)
    return { ok: false, error: "Couldn't save your program." };
  const programId = programRow.id as string;
  const discard = async (msg: string): Promise<ApproveResult> => {
    // Deleting the program cascades to its days + exercises.
    await supabase.from("programs").delete().eq("id", programId).eq("user_id", user.id);
    return { ok: false, error: msg };
  };

  // 4. Insert days.
  const { data: dayRows, error: dErr } = await supabase
    .from("program_days")
    .insert(
      prog.days.map((d) => ({
        user_id: user.id,
        program_id: programId,
        day_index: d.day_index,
        label: d.label,
        type: d.type,
      }))
    )
    .select("id, day_index");
  if (dErr || !dayRows) return discard("Couldn't save your program days.");
  const dayIdByIndex = new Map<number, string>();
  for (const row of dayRows)
    dayIdByIndex.set(row.day_index as number, row.id as string);

  // 5. Insert program_exercises.
  const peRows: Record<string, unknown>[] = [];
  for (const d of prog.days) {
    const dayId = dayIdByIndex.get(d.day_index);
    if (!dayId) continue;
    d.exercises.forEach((e, i) => {
      const exId = idByLower.get(e.exercise.toLowerCase());
      if (!exId) return;
      peRows.push({
        user_id: user.id,
        program_day_id: dayId,
        exercise_id: exId,
        position: e.position ?? i + 1,
        prescribed_sets: e.prescribed_sets,
        rep_scheme: e.rep_scheme,
        rep_low: e.rep_low,
        rep_high: e.rep_high,
        suggested_load_value: e.suggested_load_value,
        suggested_load_type: e.suggested_load_type,
        target_rpe_low: e.target_rpe_low,
        target_rpe_high: e.target_rpe_high,
        coach_note: e.coach_note,
      });
    });
  }
  if (peRows.length) {
    const { error: peErr } = await supabase
      .from("program_exercises")
      .insert(peRows);
    if (peErr) return discard("Couldn't save your exercises.");
  }

  // Swap: new one ON first (the newest active wins, so a moment with two is
  // harmless), then the old one(s) off — you're never left without a program.
  const { error: actErr } = await supabase
    .from("programs")
    .update({ active: true })
    .eq("id", programId)
    .eq("user_id", user.id);
  if (actErr) return discard("Couldn't switch on your new program. Try again.");
  const { error: deactErr } = await supabase
    .from("programs")
    .update({ active: false })
    .eq("user_id", user.id)
    .eq("active", true)
    .neq("id", programId);
  if (deactErr) console.error(`[approveProgram] old program still active: ${deactErr.message}`);

  return { ok: true };
}

// Save a free-text training-style preference on the profile, so the next
// generation (regenerate) picks it up. RLS-scoped to the caller.
export async function saveTrainingNotes(note: string): Promise<ApproveResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out — sign in again." };
  const trimmed = (note ?? "").trim();
  const { error } = await supabase
    .from("profiles")
    .update({ training_notes: trimmed || null, updated_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) return { ok: false, error: "Couldn't save your note." };
  return { ok: true };
}
