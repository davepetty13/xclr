import { createClient } from "@/lib/supabase/server";
import { getUserTz } from "@/lib/goal-change";
import { addDays, localDate, localDayStartISO, todayLocal } from "@/lib/time";
import { epley1RM, orientSeries, type ProgressPoint } from "@/lib/training";
import { loadUnitLabel, type LoadType } from "@/lib/program-schema";
import { getCurrentUser } from "@/lib/session";
import {
  ProgressView,
  type ProgressExercise,
} from "@/components/app/progress-view";
import { MuscleMap } from "@/components/app/muscle-map";
import { ProgressTabs } from "@/components/app/progress-tabs";
import { muscleWeek, type LoggedSet } from "@/lib/muscle-week";
import { toFigure } from "@/lib/figure";
import { loadFocus } from "@/lib/focus-data";

// The last 7 days, home sessions included. Null when the read failed, so a bad
// connection never shows as "Not trained".
async function loadMuscles(supabase: ReturnType<typeof createClient>, userId: string, tz: Awaited<ReturnType<typeof getUserTz>>) {
  const today = todayLocal(tz);
  const from = addDays(today, -6);
  const [sessions, prof] = await Promise.all([
    supabase.from("workout_sessions").select("id, performed_at").eq("user_id", userId).gte("performed_at", localDayStartISO(from, tz)),
    supabase.from("profiles").select("coach_persona, sex").eq("id", userId).maybeSingle(),
  ]);
  const figure = toFigure(prof.data?.coach_persona, prof.data?.sex);
  const fail = (what: string, message: string) => {
    console.error(`[muscle map ${what}] ${message}`);
    return { week: null, figure };
  };
  // Without the profile we'd ask "which body?" again, so stop there too.
  if (prof.error) return fail("profile", prof.error.message);
  if (sessions.error) return fail("sessions", sessions.error.message);
  const dayOf = new Map((sessions.data ?? []).map((s) => [s.id as string, localDate(tz, new Date(s.performed_at as string))]));
  if (!dayOf.size) return { week: muscleWeek([], from, today), figure };
  const logs = await supabase
    .from("set_logs")
    .select("session_id, exercise_id, actual_reps, actual_load_type")
    .eq("user_id", userId)
    .in("session_id", Array.from(dayOf.keys()));
  if (logs.error) return fail("sets", logs.error.message);
  const ids = Array.from(new Set((logs.data ?? []).map((r) => r.exercise_id as string)));
  const ex = ids.length ? await supabase.from("exercises").select("id, name, category").eq("user_id", userId).in("id", ids) : { data: [], error: null };
  if (ex.error) return fail("exercises", ex.error.message);
  const byId = new Map((ex.data ?? []).map((e) => [e.id as string, e]));
  const sets: LoggedSet[] = [];
  for (const r of logs.data ?? []) {
    const e = byId.get(r.exercise_id as string);
    const day = dayOf.get(r.session_id as string);
    if (e && day) sets.push({ name: e.name as string, category: e.category as string | null, day, reps: r.actual_reps as number | null, type: r.actual_load_type as string | null });
  }
  return { week: muscleWeek(sets, from, today), figure };
}

export default async function WorkoutProgressPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const tz = await getUserTz(supabase, user.id);
  const muscles = loadMuscles(supabase, user.id, tz);
  const focusData = loadFocus(supabase, user.id, todayLocal(tz)).catch(() => null);

  const { data: setLogs } = await supabase
    .from("set_logs")
    .select("exercise_id, actual_load_value, actual_reps, actual_load_type, session_id")
    .eq("user_id", user.id);
  const { data: sessions } = await supabase
    .from("workout_sessions")
    .select("id, performed_at, at_home")
    .eq("user_id", user.id);
  const { data: exRows } = await supabase
    .from("exercises")
    .select("id, name")
    .eq("user_id", user.id);

  const dateBySession = new Map<string, string>();
  // Home sessions use lighter loads on purpose, so they stay out of the
  // best-load trend (a home day would read as a drop).
  for (const s of sessions ?? []) {
    if (s.at_home === true) continue;
    dateBySession.set(s.id as string, localDate(tz, new Date(s.performed_at as string)));
  }
  const nameById = new Map<string, string>();
  for (const e of exRows ?? []) nameById.set(e.id as string, e.name as string);

  // Group set logs by exercise.
  type Group = {
    typeCounts: Record<string, number>;
    sets: { day: string; load: number | null; reps: number | null; type: string | null }[];
  };
  const groups = new Map<string, Group>();
  for (const s of setLogs ?? []) {
    const exId = s.exercise_id as string;
    const day = dateBySession.get(s.session_id as string);
    if (!day) continue;
    const g = groups.get(exId) ?? { typeCounts: {}, sets: [] };
    const type = (s.actual_load_type as string | null) ?? "none";
    g.typeCounts[type] = (g.typeCounts[type] ?? 0) + 1;
    g.sets.push({
      day,
      load: s.actual_load_value as number | null,
      reps: s.actual_reps as number | null,
      type: s.actual_load_type as string | null,
    });
    groups.set(exId, g);
  }

  const exercises: ProgressExercise[] = [];
  for (const [exId, g] of Array.from(groups.entries())) {
    const predominant =
      Object.entries(g.typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "none";
    // Only loaded series chart as strength: time, bodyweight and unloaded sets don't.
    if (predominant !== "total_kg" && predominant !== "per_side_kg" && predominant !== "assist_kg")
      continue;
    const loadType = predominant as LoadType;
    const inverted = loadType === "assist_kg";

    // Best value per day: assist → lowest assist load; else → highest est 1RM.
    const byDay = new Map<string, number[]>();
    for (const s of g.sets) {
      if ((s.type ?? "none") !== loadType) continue;
      const v = inverted ? s.load : epley1RM(s.load, s.reps);
      if (v == null) continue;
      const list = byDay.get(s.day) ?? [];
      list.push(v);
      byDay.set(s.day, list);
    }
    const rawPoints: ProgressPoint[] = Array.from(byDay.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([day, vals]) => ({
        day,
        value: inverted ? Math.min(...vals) : Math.max(...vals),
      }));
    if (!rawPoints.length) continue;

    const oriented = orientSeries(rawPoints, inverted ? "assist_kg" : predominant);
    exercises.push({
      id: exId,
      name: nameById.get(exId) ?? "Exercise",
      inverted: oriented.inverted,
      loadType,
      unitLabel: inverted ? "Assist load (kg)" : `Estimated 1RM (${loadUnitLabel(loadType)})`,
      values: oriented.points.map((p) => p.value),
    });
  }

  exercises.sort((a, b) => a.name.localeCompare(b.name));

  const [{ week, figure }, focus] = await Promise.all([muscles, focusData]);
  return (
    <ProgressTabs
      muscles={week ? <MuscleMap week={week} figure={figure} focus={focus} /> : <p role="alert" className="text-base text-ink">Couldn&apos;t load your sets. Check your connection and open this again.</p>}
      strength={<ProgressView exercises={exercises} />}
    />
  );
}
