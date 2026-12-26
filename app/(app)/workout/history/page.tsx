import { createClient } from "@/lib/supabase/server";
import { getUserTz } from "@/lib/goal-change";
import { localDate, prettyDate } from "@/lib/time";
import { epley1RM } from "@/lib/training";
import { formatLoad, type LoadType } from "@/lib/program-schema";
import { getCurrentUser } from "@/lib/session";
import { loadShareContext, sessionShare } from "@/lib/share-data";
import { ShareButton } from "@/components/app/share-sheet";
import { SessionSets } from "@/components/app/session-sets";
import { splitDayLabel } from "@/lib/day-name";
import { loadWeekLabels } from "@/lib/day-labels";
import { WatchWorkouts } from "@/components/app/watch-workouts";

export default async function WorkoutHistoryPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const tz = await getUserTz(supabase, user.id);

  const { data: sessions } = await supabase
    .from("workout_sessions")
    .select("id, performed_at, type, my_note, program_day_id")
    .eq("user_id", user.id)
    .order("performed_at", { ascending: false })
    .limit(20);
  const sessionList = sessions ?? [];
  // Share-card numbers for each listed session (plain data to the client).
  const shareCtx = sessionList.length ? await loadShareContext(supabase, user.id) : null;

  const { data: allSets } = await supabase
    .from("set_logs")
    .select("session_id, exercise_id, actual_load_value, actual_load_type, actual_reps, actual_rpe")
    .eq("user_id", user.id);
  const { data: exRows } = await supabase
    .from("exercises")
    .select("id, name")
    .eq("user_id", user.id);
  // Extra activities (+ Add activity): minutes / effort / kcal live on the
  // session. Fetched apart so History still loads if migration 007 is missing.
  const activityIds = sessionList.filter((s) => s.type === "activity").map((s) => s.id as string);
  const activityInfo = new Map<string, { minutes: number | null; effort: string | null; kcal: number | null }>();
  if (activityIds.length) {
    const { data: actRows } = await supabase
      .from("workout_sessions")
      .select("id, duration_min, effort, kcal")
      .eq("user_id", user.id)
      .in("id", activityIds);
    for (const a of actRows ?? [])
      activityInfo.set(a.id as string, {
        minutes: (a.duration_min as number | null) ?? null,
        effort: (a.effort as string | null) ?? null,
        kcal: (a.kcal as number | null) ?? null,
      });
  }
  // "Upper A · Push Focus" instead of "Strength", from the day it was logged on.
  const dayIds = Array.from(new Set(sessionList.map((s) => s.program_day_id as string | null).filter((x): x is string => !!x)));
  const dayLabel = new Map<string, string>(); // by session: the coach may rename a day for one week
  if (dayIds.length) {
    const [{ data: dayRows }, weekLabel] = await Promise.all([
      supabase.from("program_days").select("id, label, day_index").eq("user_id", user.id).in("id", dayIds),
      loadWeekLabels(supabase, user.id),
    ]);
    const dayById = new Map((dayRows ?? []).map((d) => [d.id as string, d]));
    for (const s of sessionList) {
      const d = dayById.get(s.program_day_id as string);
      if (!d) continue;
      const date = localDate(tz, new Date(s.performed_at as string));
      const t = splitDayLabel(weekLabel(d.id as string, date) ?? (d.label as string | null), Number(d.day_index));
      dayLabel.set(s.id as string, [t.main, t.sub].filter(Boolean).join(" · "));
    }
  }
  const nameById = new Map<string, string>();
  for (const e of exRows ?? []) nameById.set(e.id as string, e.name as string);

  // All-time best est-1RM per exercise → which session holds it (PR).
  const bestByEx = new Map<string, { est: number; sessionId: string }>();
  for (const s of allSets ?? []) {
    const est = epley1RM(s.actual_load_value as number | null, s.actual_reps as number | null);
    if (est == null) continue;
    const exId = s.exercise_id as string;
    const cur = bestByEx.get(exId);
    if (!cur || est > cur.est)
      bestByEx.set(exId, { est, sessionId: s.session_id as string });
  }
  const prPair = new Set<string>();
  for (const [exId, best] of Array.from(bestByEx.entries()))
    prPair.add(`${best.sessionId}:${exId}`);

  // Group sets by session → exercise.
  type SetRow = {
    exId: string;
    load: number | null;
    type: string | null;
    reps: number | null;
    rpe: number | null;
  };
  const bySession = new Map<string, SetRow[]>();
  for (const s of allSets ?? []) {
    const list = bySession.get(s.session_id as string) ?? [];
    list.push({
      exId: s.exercise_id as string,
      load: s.actual_load_value as number | null,
      type: s.actual_load_type as string | null,
      reps: s.actual_reps as number | null,
      rpe: s.actual_rpe as number | null,
    });
    bySession.set(s.session_id as string, list);
  }

  if (!sessionList.length)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          No sessions yet. Finish a workout and it shows up here.
        </p>
        <WatchWorkouts userId={user.id} tz={tz.tz} />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <WatchWorkouts userId={user.id} tz={tz.tz} />
      {sessionList.map((sess) => {
        const sets = bySession.get(sess.id as string) ?? [];
        // Volume counts real external load only: total kg, and per-side kg × 2.
        const volume = sets.reduce((sum, r) => {
          if (r.load == null || r.reps == null) return sum;
          if (r.type === "total_kg") return sum + r.load * r.reps;
          if (r.type === "per_side_kg") return sum + r.load * 2 * r.reps;
          return sum;
        }, 0);
        // Group by exercise for a compact summary.
        const byEx = new Map<string, SetRow[]>();
        for (const r of sets) {
          const list = byEx.get(r.exId) ?? [];
          list.push(r);
          byEx.set(r.exId, list);
        }
        // The user's day it counted toward ("My day ends": 1 AM can be yesterday).
        const date = prettyDate(localDate(tz, new Date(sess.performed_at as string)));
        const share = shareCtx ? sessionShare(shareCtx, sess.id as string) : null;
        const title =
          dayLabel.get(sess.id as string) ??
          ((sess.type as string | null) ?? "Session").replace(/^./, (c) => c.toUpperCase());
        const act = activityInfo.get(sess.id as string);
        const rows = Array.from(byEx.entries()).map(([exId, list]) => {
          // Group repeated sets: "3 × 10 · 15 kg/side" instead of the same set three times.
          const groups: { load: string; reps: number | null; n: number }[] = [];
          for (const r of list) {
            const load = formatLoad(r.load, r.type as LoadType | null).trim();
            const last = groups[groups.length - 1];
            if (last && last.load === load && last.reps === r.reps) last.n += 1;
            else groups.push({ load, reps: r.reps, n: 1 });
          }
          return {
            id: exId,
            name: nameById.get(exId) ?? "Exercise",
            best: prPair.has(`${sess.id as string}:${exId}`),
            summary: (() => {
              const repsOf = (g: { reps: number | null; n: number }) =>
                g.reps != null ? `${g.n > 1 ? `${g.n} × ` : ""}${g.reps}` : g.n > 1 ? `${g.n} sets` : "";
              // One weight all the way: "3 × 10, 9 · 30 kg".
              if (new Set(groups.map((g) => g.load)).size === 1)
                return [groups.map(repsOf).filter(Boolean).join(", "), groups[0].load].filter(Boolean).join(" · ");
              return groups
                .map((g) => [repsOf(g), g.load].filter(Boolean).join(" · "))
                .filter((x) => x.trim())
                .join(", ");
            })(),
          };
        });
        return (
          <section key={sess.id as string} aria-label={`${title}, ${date}`} className="border-t border-hairline pt-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">{title}</h2>
                <p className="tnum text-xs text-muted">
                  {date}
                  {act
                    ? [" · Extra activity", act.effort ? act.effort : null, act.kcal != null ? `${act.kcal} kcal` : null].filter(Boolean).join(" · ")
                    : ""}
                </p>
              </div>
              {volume > 0 ? (
                <p className="tnum shrink-0 font-display text-lg font-bold text-ink">
                  {Math.round(volume).toLocaleString("en-US")}
                  <span className="font-sans text-xs font-normal text-muted"> kg lifted</span>
                </p>
              ) : null}
            </div>
            <SessionSets rows={rows} />
            {sess.my_note ? <p className="pt-1 text-sm text-muted">&ldquo;{sess.my_note as string}&rdquo;</p> : null}
            {share ? (
              <ShareButton bundle={share} initialTab="session" label="Share" ariaLabel={`Share ${title} on ${date}`} className="btn-text text-sm" />
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
