import { addDays, dateRange, localDate, prettyDate, todayLocal } from "@/lib/time";
import { createClient } from "@/lib/supabase/server";
import { getDayPlan, getWeekStatus } from "@/lib/programs";
import { getUserTz } from "@/lib/goal-change";
import { LogSession, type LogExercise } from "@/components/app/log-session";
import { homeDefaultsFromEquipment, homeSwapFor, normalizeEquipment } from "@/lib/home-swaps";
import { ShareSessionButton } from "@/components/app/share-session-button";
import { toLineMode } from "@/lib/coach-lines";
import { SkipDay } from "./skip-day";
import { DayPicker } from "./day-picker";
import { UnsavedDrafts } from "./unsaved-drafts";
import { NewWeek } from "./new-week";
import { EditDay } from "./edit-day";
import { AtHome } from "./at-home";
import { AddActivity } from "./add-activity";
import { shortDayWord, splitDayLabel } from "@/lib/day-name";
import { toRestPrefs } from "@/lib/look";
import { GroupTitle, LinkRow } from "@/components/app/ui";
import { isOwnerId } from "@/lib/owner";
import { COUNT_MOVES, restingUntil } from "@/lib/rep-count";
import { matchMove3D } from "@/lib/motion3d/moves";
import { getCurrentUser } from "@/lib/session";
import { getPlanState } from "@/lib/weekly-plan";
import { WeekPlanCard } from "@/components/app/week-plan-card";
import { dueInjuryCheck, loadNotebook, unsavedInjuryNote } from "@/lib/coach-notebook";
import { CoachNotebookRow, InjuryCheckCard, InjuryNoteSuggestion } from "@/components/app/coach-notebook";

// "Get my coach's review" (generateWeeklyReview) can be invoked from this page
// after starting a new week; route-segment maxDuration governs the Server
// Actions it calls. Must match AI_BUDGET_SECONDS.review.
export const maxDuration = 300;

export default async function WorkoutTodayPage({
  searchParams,
}: {
  searchParams: { day?: string; add?: string };
}) {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const tz = await getUserTz(supabase, user.id);
  const status = await getWeekStatus(supabase, user.id, tz);
  if (!status)
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          No active program yet.
        </p>
        <AddActivity today={todayLocal(tz)} startOpen={searchParams.add === "activity"} />
      </div>
    );

  const dayList = status.days;
  if (!dayList.length)
    return (
      <p className="text-sm text-muted">
        Your program has no days.
      </p>
    );

  // Default day = the next unfinished training day this week.
  const selectedId =
    searchParams.day && dayList.some((d) => d.id === searchParams.day)
      ? searchParams.day
      : (status.nextDay ?? dayList[0]).id;
  const day = dayList.find((d) => d.id === selectedId) ?? dayList[0];

  // This week's list for the day ("This week only" edits win over the plan),
  // plus At home today + home equipment.
  const today = todayLocal(tz);
  const [dayPlan, { data: homeRow }, { data: profileRow }, planState, nb, { data: restRow }, { data: weekSessions }] = await Promise.all([
    getDayPlan(supabase, user.id, status.program.id, day.id, status.weekStartedOn),
    supabase
      .from("at_home_days")
      .select("local_date")
      .eq("user_id", user.id)
      .eq("local_date", today)
      .maybeSingle(),
    supabase.from("profiles").select("home_equipment, equipment, health_data_consent_at").eq("id", user.id).maybeSingle(),
    getPlanState(supabase, user.id, status.program.id, status.weekStartedOn),
    loadNotebook(supabase, user.id, today),
    // Own query: before migration 017 it just comes back empty (defaults).
    supabase.from("profiles").select("rest_auto, rest_seconds, display_name, coach_persona").eq("id", user.id).maybeSingle(),
    supabase
      .from("workout_sessions")
      .select("id, performed_at, program_day_id")
      .eq("user_id", user.id)
      .not("program_day_id", "is", null)
      .gte("performed_at", status.weekStartISO)
      .order("performed_at", { ascending: false }),
  ]);
  // Sharing a finished workout: on its own day, and (since Train then opens on
  // the next day) as a line above that day while it is still today.
  const daySession = (weekSessions ?? []).find((s) => s.program_day_id === day.id);
  const finishedToday = (weekSessions ?? []).flatMap((s) => {
    const d = dayList.find((x) => x.id === s.program_day_id);
    if (!d || d.id === day.id || localDate(tz, new Date(s.performed_at as string)) !== today) return [];
    return [{ id: s.id as string, name: splitDayLabel(d.label, d.day_index).main }];
  });
  const lastTimes = await loadLastTimes(supabase, user.id, dayPlan.items);
  // Coach notebook: "How does it feel?" when an injury's date came, or an
  // old note that sounds like an injury and isn't saved yet.
  const injuryCheck = dueInjuryCheck(nb);
  const noteSuggestion = injuryCheck ? null : await unsavedInjuryNote(supabase, user.id, today, nb, tz);
  const savedCount = nb.injuries.length + nb.health.length + nb.preferences.length + nb.life.length;
  // The weekly coach plan card (top of Train): building / ready / missing.
  const daysIn = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${status.weekStartedOn}T00:00:00Z`)) / 86_400_000);
  const planMode: "auto" | "building" | "ready" | "manual" | null = status.weekEnded
    ? "auto"
    : planState.building
      ? "building"
      : planState.pending
        ? "ready"
        : planState.failed || (!planState.any && status.week > 1 && daysIn <= 3)
          ? "manual"
          : null;
  const atHome = !!homeRow;
  const equipmentSet = profileRow?.home_equipment != null;
  // Never set up yet → start from what they ticked at signup (not saved).
  const equipment = equipmentSet
    ? normalizeEquipment(profileRow?.home_equipment)
    : homeDefaultsFromEquipment(profileRow?.equipment);

  // "Count my reps" (owner only until it's proven): moves the camera can count,
  // under a name we know exactly, and that no injury note rules out.
  const limits = [...nb.injuries.map((x) => ({ avoid: x.avoid, until: x.until as string | null })), ...nb.health.map((x) => ({ avoid: x.avoid, until: null }))];
  const countKeyFor = (name: string): string | null => {
    if (!isOwnerId(user.id) || nb.failed) return null;
    const hit = matchMove3D(name);
    const m = hit?.exact ? COUNT_MOVES.find((x) => x.key === hit.move.key) : undefined;
    return m && !restingUntil(m, limits) ? m.key : null;
  };

  let swappedCount = 0;
  const planned: LogExercise[] = dayPlan.items.map((it) => {
    const gym: LogExercise = {
      rowKey: it.key,
      exerciseId: it.exercise_id,
      name: it.name,
      category: it.category,
      activity: it.activity,
      prescribed_sets: it.prescribed_sets,
      rep_scheme: it.rep_scheme,
      suggested_load_value: it.suggested_load_value,
      suggested_load_type: it.suggested_load_type,
      target_rpe_low: it.target_rpe_low,
      target_rpe_high: it.target_rpe_high,
      coach_note: it.coach_note,
      lastTime: lastTimes.get(it.exercise_id) ?? null,
      subline: it.activity
        ? "Extra activity"
        : it.swapped_from
          ? `This week instead of ${it.swapped_from}`
          : dayPlan.weekEdit && !it.source_id
            ? "Added this week"
            : null,
    };
    if (!atHome || it.activity) return gym;
    const h = homeSwapFor(
      { name: it.name, category: it.category, load_value: it.suggested_load_value, load_type: it.suggested_load_type },
      equipment
    );
    if (h.same)
      return {
        ...gym,
        suggested_load_value: h.load_value,
        subline: `Same as gym${h.tip ? ` · ${h.tip}` : ""}`,
      };
    swappedCount++;
    return {
      ...gym,
      rowKey: `home:${it.key}`,
      exerciseId: "", // found / added by name when the session is saved
      name: h.name,
      category: h.category,
      suggested_load_value: h.load_value,
      suggested_load_type: h.load_type,
      coach_note: null, // the gym exercise's note doesn't apply
      lastTime: null,
      homeFor: it.name,
      homeTip: h.tip,
      subline: null,
    };
  });
  const exercises = planned.map((e) => ({ ...e, countKey: e.activity ? null : countKeyFor(e.name) }));
  const dayName = `Day ${day.day_index}${day.label ? ` · ${day.label}` : ""}`;

  const title = splitDayLabel(day.label, day.day_index);
  const isRest = day.type === "rest" || exercises.length === 0;
  const canEdit = day.type !== "rest" || dayPlan.weekEdit;
  const canSkip = day.type !== "rest" && day.inWeek && !day.done && !status.weekEnded;
  const weekLine = [
    `Week ${status.week}`,
    `${status.doneCount} of ${status.plannedCount} done`,
    status.skippedCount ? `${status.skippedCount} skipped` : null,
    status.nextDay ? `next is Day ${status.nextDay.day_index}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const weekNote = status.weekEnded
    ? `Week ${status.week} ended on ${prettyDate(status.weekEndsOn)}.`
    : status.weekComplete
      ? "Every training day is done. Nice week."
      : status.shortWeek
        ? `Short week: ${status.plannedCount} training days fit before Sunday, so some days sit this one out.`
        : !status.nextDay
          ? "No training days in this program."
          : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Only what needs you, above the day. */}
      <div data-train-chrome className="flex flex-col gap-4">
        {planMode ? (
          <WeekPlanCard
            mode={planMode}
            week={status.weekEnded || planState.pending?.nextWeek ? status.week + 1 : status.week}
            plan={planState.pending}
            failed={planState.failed}
            big
          />
        ) : null}
        {injuryCheck ? <InjuryCheckCard inj={{ id: injuryCheck.id, title: injuryCheck.title, until: injuryCheck.until }} /> : null}
        {noteSuggestion ? <InjuryNoteSuggestion suggestion={noteSuggestion} today={today} hasConsent={nb.consent} /> : null}
        <UnsavedDrafts
          userId={user.id}
          currentDayId={day.id}
          days={dayList.map((d) => ({ id: d.id, name: `Day ${d.day_index}${d.label ? ` · ${d.label}` : ""}` }))}
        />
        <DayPicker
          selectedId={day.id}
          days={dayList.map((d) => ({
            id: d.id,
            index: d.day_index,
            word: shortDayWord(d.label, d.type),
            name: `Day ${d.day_index}${d.label ? ` · ${d.label}` : ""}`,
            status: d.done ? "done" : d.skipped ? "skipped" : d.type === "rest" ? "rest" : !d.inWeek ? "off" : null,
          }))}
        />
        {weekNote ? <p className="text-sm text-muted">{weekNote}</p> : null}
        {finishedToday.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 border-y border-hairline py-1">
            <p className="min-w-0 text-sm text-ink">
              Finished today: <b>{s.name}</b>
            </p>
            <ShareSessionButton sessionId={s.id} name={s.name} />
          </div>
        ))}
        {dayPlan.weekEdit || atHome || day.done ? (
          <div className="-mb-2 flex flex-wrap items-center gap-1.5">
            {day.done ? <span className="mark mark-green">Done this week</span> : null}
            {dayPlan.weekEdit ? <span className="mark mark-amber">Changed this week</span> : null}
            {atHome && !isRest ? <span className="mark mark-green">At home today</span> : null}
            {daySession ? (
              <span className="ml-auto flex flex-wrap justify-end">
                <ShareSessionButton key={daySession.id as string} sessionId={daySession.id as string} name={title.main} />
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {isRest ? (
        <div>
          <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-ink">{title.main}</h2>
          <p className="mt-2 text-base text-muted">
            {day.type === "rest" && dayPlan.weekEdit
              ? "Rest this week. Your coach paused this day, so recover well."
              : day.type === "rest"
                ? "Rest day. Recover well, this counts too."
                : "No exercises prescribed for this day."}
          </p>
        </div>
      ) : (
        <LogSession
          key={day.id}
          userId={user.id}
          dayId={day.id}
          dayTitle={title.main}
          daySub={title.sub}
          type={day.type}
          exercises={exercises}
          rest={toRestPrefs(restRow)}
          home={atHome}
          isDone={day.done}
          lines={{ mode: restRow ? toLineMode(restRow.coach_persona) : "off", name: (restRow?.display_name as string | null) ?? null }}
        />
      )}

      <div data-train-chrome>
        <section aria-labelledby="this-day-h">
          <GroupTitle id="this-day-h">This day</GroupTitle>
          <div className="rows">
            {day.type !== "rest" && dayPlan.items.some((it) => !it.activity) ? (
              <AtHome
                on={atHome}
                equipment={equipment}
                equipmentSet={equipmentSet}
                swappedCount={swappedCount}
                dayName={dayName}
                items={dayPlan.items}
              />
            ) : null}
            {canEdit ? (
              <EditDay dayId={day.id} dayName={dayName} items={dayPlan.items} weekEdit={dayPlan.weekEdit} weekEnded={status.weekEnded} />
            ) : null}
            {canSkip ? (
              <SkipDay
                dayId={day.id}
                dayName={`Day ${day.day_index}`}
                skipId={day.skipId}
                skipNote={day.skipNote}
                today={today}
                hasConsent={profileRow?.health_data_consent_at != null}
              />
            ) : null}
            <AddActivity today={today} startOpen={searchParams.add === "activity"} />
          </div>
        </section>
        <section aria-labelledby="this-week-h">
          <GroupTitle id="this-week-h">This week</GroupTitle>
          <p className="tnum pb-1 text-sm text-ink">{weekLine}</p>
          <CoachNotebookRow
            week={status.week}
            canAsk={!planMode && (status.week > 1 || today >= status.weekEndsOn)}
            saved={savedCount}
            lastDay={today >= status.weekEndsOn}
            thisRange={dateRange(status.weekStartedOn, status.weekEndsOn)}
            nextRange={dateRange(addDays(status.weekEndsOn, 1), addDays(status.weekEndsOn, 7))}
            doneCount={status.doneCount}
          />
          {/* Ending a week early (Repeat / Fresh): a week that ended starts by itself, with a coach plan. */}
          {!status.weekEnded ? <NewWeek week={status.week} weekComplete={status.weekComplete} /> : null}
        </section>
        {/* Being tried out by the owner only, until its counts are proven. */}
        {isOwnerId(user?.id) ? (
          <section aria-labelledby="trying-h">
            <GroupTitle id="trying-h">Trying out</GroupTitle>
            <div className="rows">
              <LinkRow href="/workout/count-test" title="Rep counter test" hint="Your phone's camera counts, you check it" />
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

// "30 kg × 9, 9, 8, 8" per exercise, from the last gym session that had it. Only
// logged numbers; an exercise never done simply has no line.
async function loadLastTimes(supabase: ReturnType<typeof createClient>, userId: string, items: { exercise_id: string; rep_scheme: string | null }[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = items.map((it) => it.exercise_id).filter(Boolean);
  // Holds are logged in seconds, not reps.
  const holds = new Set(items.filter((it) => /\d\s*(s|secs?|seconds?)\b/i.test(it.rep_scheme ?? "")).map((it) => it.exercise_id));
  if (!ids.length) return out;
  const { data: rows } = await supabase
    .from("set_logs")
    .select("exercise_id, session_id, set_index, actual_load_value, actual_load_type, actual_reps, created_at")
    .eq("user_id", userId)
    .in("exercise_id", Array.from(new Set(ids)))
    .order("created_at", { ascending: false })
    .limit(400);
  // Home sessions use lighter loads on purpose, so they aren't "last time" here.
  const sessionIds = Array.from(new Set((rows ?? []).map((r) => r.session_id as string)));
  const { data: homeRows } = sessionIds.length
    ? await supabase.from("workout_sessions").select("id").eq("user_id", userId).eq("at_home", true).in("id", sessionIds)
    : { data: [] };
  const home = new Set((homeRows ?? []).map((r) => r.id as string));
  const latest = new Map<string, string>(); // exercise → its newest gym session
  for (const r of (rows ?? []).filter((x) => !home.has(x.session_id as string))) if (!latest.has(r.exercise_id as string)) latest.set(r.exercise_id as string, r.session_id as string);
  latest.forEach((sessionId, exId) => {
    const sets = (rows ?? [])
      .filter((r) => r.exercise_id === exId && r.session_id === sessionId)
      .sort((a, b) => Number(a.set_index) - Number(b.set_index));
    const type = (sets[0]?.actual_load_type as string | null) ?? null;
    const unit = type === "per_side_kg" ? "kg/side" : type === "assist_kg" ? "kg assist" : type === "time_min" ? "min" : type === "bodyweight" ? "kg added" : "kg";
    const loads = Array.from(new Set(sets.map((x) => (x.actual_load_value != null ? Number(x.actual_load_value) : null))));
    const reps = sets.map((x) => x.actual_reps).filter((x) => x != null);
    const line =
      loads.length === 1
        ? [loads[0] != null ? `${loads[0]} ${unit}` : "", reps.length ? `${reps.join(", ")}${holds.has(exId) ? " s" : loads[0] == null ? " reps" : ""}` : ""].filter(Boolean).join(" × ")
        : sets
            .map((x) => [x.actual_load_value != null ? Number(x.actual_load_value) : "", x.actual_reps ?? ""].filter((v) => v !== "").join("×"))
            .join(", ") + ` ${unit}`;
    if (line.trim()) out.set(exId, line);
  });
  return out;
}
