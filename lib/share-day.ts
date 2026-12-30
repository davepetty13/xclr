import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { DayCardData } from "@/lib/share-cards";
import { splitDayLabel, withoutLeftOut } from "@/lib/day-name";
import { loadWeekLabels, type WeekLabel } from "@/lib/day-labels";
import { fmtSleep, toHealthDay } from "@/lib/health";
import { addDays, localDayStartISO, todayLocal, type DayClock } from "@/lib/time";

// The "My day" share card, from the same numbers Today shows. A row with no
// data is left off. Body weight and health notes are never part of it.

type Supa = ReturnType<typeof createClient>;

export type TrainedRow = {
  type: string | null;
  program_day_id: string | null;
  program_days: { label: string | null; day_index: number } | null;
  set_logs: { exercises: { name: string } | null }[] | null;
};

export const TRAINED_SELECT = "type, program_day_id, program_days(label, day_index), set_logs(exercises(name))";

export function trainedName(rows: TrainedRow[], watchKind: string | null, weekLabel: WeekLabel, today: string): string | null {
  const names = rows.map((r) => {
    const wk = r.program_day_id ? weekLabel(r.program_day_id, today) : null;
    if (wk) return splitDayLabel(withoutLeftOut(wk), 0).main;
    if (r.program_days) return splitDayLabel(r.program_days.label, Number(r.program_days.day_index)).main;
    // An added activity ("Badminton") keeps its name on its one exercise.
    const own = Array.from(new Set((r.set_logs ?? []).map((s) => s.exercises?.name).filter(Boolean)));
    if (own.length === 1) return own[0] as string;
    const t = (r.type ?? "").trim();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Workout";
  });
  if (!names.length && watchKind) names.push(watchKind);
  return Array.from(new Set(names)).join(" + ") || null;
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

// A total only when at least one food has that number: unknown is not zero.
export function sumKnown(values: unknown[]): number | null {
  const known = values.filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

export function dayCard(d: {
  today: string; // the user's day, YYYY-MM-DD
  trained: string | null;
  kcal: number | null;
  protein: number | null;
  steps: number | null; // of that same date
  sleepMin: number | null;
  kcalTarget: number;
  proteinTarget: number;
  stepTarget: number;
}): DayCardData | null {
  const at = new Date(`${d.today}T12:00:00Z`);
  const rows: DayCardData["rows"] = [];
  if (d.trained) rows.push({ label: "Trained", value: d.trained });
  if (d.kcal != null) rows.push({ label: "Eaten", value: `${fmt(d.kcal)} kcal` });
  if (d.protein != null) rows.push({ label: "Protein", value: `${fmt(d.protein)} g` });
  if (d.steps != null && d.steps > 0) rows.push({ label: "Steps", value: fmt(d.steps) });
  if (d.sleepMin != null && d.sleepMin > 0) rows.push({ label: "Sleep", value: fmtSleep(d.sleepMin) });
  if (!rows.length) return null;
  const rings: DayCardData["rings"] = [];
  if (d.kcal != null) rings.push({ pct: d.kcal / d.kcalTarget, color: "green" });
  if (d.protein != null) rings.push({ pct: d.protein / d.proteinTarget, color: "amber" });
  if (d.steps != null && d.steps > 0) rings.push({ pct: d.steps / d.stepTarget, color: "ember" });
  return {
    name: at.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
    day: at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
    rows,
    kcal: d.kcal,
    sub: [d.kcal != null ? `${fmt(d.kcal)} kcal` : null, d.protein != null ? `${fmt(d.protein)} g protein` : null].filter(Boolean).join(" · "),
    rings,
  };
}

// For the sheet that opens after a workout (Today builds its own from what it
// already loaded).
export async function loadDayCard(supabase: Supa, userId: string, tz: DayClock, date?: string): Promise<DayCardData | null> {
  const today = date ?? todayLocal(tz);
  const from = localDayStartISO(today, tz);
  const to = localDayStartISO(addDays(today, 1), tz);
  const [{ data: profile }, foods, health, sleep, trained, weekLabel] = await Promise.all([
    supabase
      .from("profiles")
      .select("daily_calorie_target, daily_protein_target, daily_step_target")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("food_logs").select("kcal, protein_g").eq("user_id", userId).gte("logged_at", from).lt("logged_at", to),
    supabase
      .from("health_daily")
      .select("local_date, steps, active_kcal, resting_hr, sleep_minutes, weight_kg, updated_at")
      .eq("user_id", userId)
      .eq("local_date", today) // the card's own date, also at 1 AM
      .maybeSingle(),
    supabase.from("sleep_logs").select("duration_min").eq("user_id", userId).eq("slept_on", today).limit(1),
    supabase.from("workout_sessions").select(TRAINED_SELECT).eq("user_id", userId).gte("performed_at", from).lt("performed_at", to),
    loadWeekLabels(supabase, userId),
  ]);
  const ate = foods.data ?? [];
  const h = health.data ? toHealthDay(health.data as Record<string, unknown>) : null;
  return dayCard({
    today,
    trained: trainedName((trained.data ?? []) as unknown as TrainedRow[], null, weekLabel, today),
    kcal: sumKnown(ate.map((f) => f.kcal)),
    protein: sumKnown(ate.map((f) => f.protein_g)),
    steps: h?.steps ?? null,
    sleepMin: h?.sleep_minutes ?? (Number(sleep.data?.[0]?.duration_min) || null),
    kcalTarget: Number(profile?.daily_calorie_target) || 2200,
    proteinTarget: Number(profile?.daily_protein_target) || 150,
    stepTarget: Number(profile?.daily_step_target) || 8000,
  });
}
