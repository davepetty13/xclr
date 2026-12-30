import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { kgToLbs } from "@/lib/units";
import { getDayPlan, getWeekStatus } from "@/lib/programs";
import { GOAL_LABEL, getUserTz, isGoal } from "@/lib/goal-change";
import { addDays, dayEndInfo, hourLabel, localDayStartISO, prettyDate, todayLocal } from "@/lib/time";
import { DayEndBar } from "@/components/app/day-end-bar";
import { WeightSparkline } from "@/components/app/weight-sparkline";
import { QuickLog, type QuickLogItem } from "@/components/app/quick-log";
import { MEALS } from "@/lib/parse-schema";
import { getCurrentUser } from "@/lib/session";
import { TopActionsView } from "@/components/app/top-actions";
import { loadAvatar } from "@/lib/avatar";
import { Chevron, Orb, Ring } from "@/components/app/ui";
import { shortDayWord, splitDayLabel } from "@/lib/day-name";
import { loadInbox } from "@/lib/inbox";
import { fmtSleep, toHealthDay } from "@/lib/health";
import { AutoTour } from "@/components/app/tour-launchers";
import { getPlanState } from "@/lib/weekly-plan";
import { WeekPlanCard } from "@/components/app/week-plan-card";
import { dueInjuryCheck, loadNotebook } from "@/lib/coach-notebook";
import { InjuryCheckCard } from "@/components/app/coach-notebook";
import { loadWeekLabels } from "@/lib/day-labels";
import { ShareButton } from "@/components/app/share-sheet";
import { dayCard, sumKnown, trainedName, TRAINED_SELECT, type TrainedRow } from "@/lib/share-day";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

function localHour(tz: string): number {
  try {
    const h = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(
      new Date()
    );
    return Number(h) || 0;
  } catch {
    return new Date().getHours();
  }
}

// When a week has ended, Today starts the next one and the coach builds its
// plan (Server Action prepareMyWeek). Must match AI_BUDGET_SECONDS.review.
export const maxDuration = 300;

export default async function TodayPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const tz = await getUserTz(supabase, user.id);
  const today = todayLocal(tz);
  // Watch steps / sleep / workouts stay on the calendar date (as Apple counts them).
  const calToday = todayLocal(tz.tz);

  const [
    { data: profile },
    status,
    { data: todayFoods, error: foodsError },
    { data: weightRows, error: weightError },
    { data: libRows },
    { data: healthRow },
    { data: watchRows },
    inbox,
    { data: tourRow, error: tourError },
  ] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("display_name, primary_goal, daily_calorie_target, daily_protein_target, daily_step_target, weight_unit")
        .eq("id", user.id)
        .single(),
      getWeekStatus(supabase, user.id, tz),
      supabase
        .from("food_logs")
        .select("id, name, serving, meal, kcal, protein_g")
        .eq("user_id", user.id)
        .gte("logged_at", localDayStartISO(today, tz))
        .order("logged_at", { ascending: true }),
      supabase
        .from("weights")
        .select("measured_on, kg, source")
        .eq("user_id", user.id)
        .order("measured_on", { ascending: false })
        .limit(14),
      supabase
        .from("food_library")
        .select("id, name, serving, kcal, protein_g")
        .eq("user_id", user.id)
        .order("times_logged", { ascending: false })
        .limit(3),
      // Apple Health / Health Connect: today's totals + today's Watch workouts.
      supabase
        .from("health_daily")
        .select("local_date, steps, active_kcal, resting_hr, sleep_minutes, weight_kg, updated_at, source")
        .eq("user_id", user.id)
        .eq("local_date", calToday)
        .maybeSingle(),
      supabase
        .from("health_workouts")
        .select("kind, minutes, kcal, avg_hr")
        .eq("user_id", user.id)
        .gte("started_at", localDayStartISO(calToday, tz.tz))
        .order("started_at", { ascending: false })
        .limit(1),
      loadInbox(supabase, user.id, tz, today),
      // Welcome tour (migration 012): own query, so a database without the
      // column yet just skips the tour instead of breaking Today.
      supabase.from("profiles").select("tour_seen_at").eq("id", user.id).maybeSingle(),
      // Every user gets bell reminders: make sure a settings row exists (push
      // stays off until they allow it). Never overwrites saved settings.
      supabase
        .from("notification_prefs")
        .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true })
        .then(() => null),
    ]);

  const showTour = !tourError && !!tourRow && tourRow.tour_seen_at == null;

  const unit = profile?.weight_unit === "lbs" ? "lbs" : "kg";
  const showW = (kg: number) => (unit === "lbs" ? kgToLbs(kg) : kg).toFixed(2);

  const calTarget = Number(profile?.daily_calorie_target) || 2200;
  const proTarget = Number(profile?.daily_protein_target) || 150;
  const goalLabel = isGoal(profile?.primary_goal) ? GOAL_LABEL[profile.primary_goal] : null;

  const foods = todayFoods ?? [];
  const kcalEaten = foods.reduce((s, f) => s + (Number(f.kcal) || 0), 0);
  const proteinNow = foods.reduce((s, f) => s + (Number(f.protein_g) || 0), 0);
  const caloriesLeft = calTarget - kcalEaten;

  // Weight tile
  const weights = (weightRows ?? []).map((w) => Number(w.kg)).filter((n) => Number.isFinite(n));
  const currentWeight = weights[0] ?? null;
  const fromScale = (weightRows ?? [])[0]?.source === "apple_health";
  const peakWeight = weights.length ? Math.max(...weights) : null;
  const deltaFromPeak =
    currentWeight != null && peakWeight != null ? currentWeight - peakWeight : null;
  const sparkPoints = [...weights].reverse();

  // Session for today + this week's squares
  const next = status?.nextDay ?? null;
  // Avg sleep over this local week (program week if there is one, else last 7
  // days). Fetched together with today's exercise count.
  const sleepFrom = status?.weekStartedOn ?? addDays(today, -6);
  // Exercise count = this week's list for the day ("This week only" edits
  // win over the plan); "At home today" is noted beside it.
  const planState = status && !status.weekEnded
    ? await getPlanState(supabase, user.id, status.program.id, status.weekStartedOn)
    : null;
  const planMode: "auto" | "building" | "ready" | "manual" | null = !status
    ? null
    : status.weekEnded
      ? "auto"
      : planState?.building
        ? "building"
        : planState?.pending
          ? "ready"
          : planState?.failed
            ? "manual"
            : null;
  const avatar = await loadAvatar();
  const [exerciseCount, atHomeToday, { data: sleepRows }, notebook, { data: trainedRows }, weekLabel] = await Promise.all([
    next && status
      ? getDayPlan(supabase, user.id, status.program.id, next.id, status.weekStartedOn).then((p) => p.items.length)
      : Promise.resolve(0),
    next
      ? supabase
          .from("at_home_days")
          .select("local_date")
          .eq("user_id", user.id)
          .eq("local_date", today)
          .maybeSingle()
          .then((r) => !!r.data)
      : Promise.resolve(false),
    supabase
      .from("sleep_logs")
      .select("duration_min, slept_on")
      .eq("user_id", user.id)
      .gte("slept_on", sleepFrom)
      .lte("slept_on", today),
    loadNotebook(supabase, user.id, today),
    supabase
      .from("workout_sessions")
      .select(TRAINED_SELECT)
      .eq("user_id", user.id)
      .gte("performed_at", localDayStartISO(today, tz)),
    loadWeekLabels(supabase, user.id),
  ]);
  const injuryCheck = dueInjuryCheck(notebook);
  let sleepVals = (sleepRows ?? [])
    .map((s) => Number(s.duration_min))
    .filter((n) => Number.isFinite(n) && n > 0);
  // No sleep logged by hand → use what the Watch saved, if anything.
  if (!sleepVals.length) {
    const { data: hs } = await supabase
      .from("health_daily")
      .select("sleep_minutes")
      .eq("user_id", user.id)
      .gte("local_date", sleepFrom)
      .lte("local_date", calToday);
    sleepVals = (hs ?? []).map((r) => Number(r.sleep_minutes)).filter((n) => Number.isFinite(n) && n > 0);
  }
  const avgSleepMin = sleepVals.length
    ? Math.round(sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length)
    : null;

  // Watch / phone data for today. Only real numbers: each tile hides without data.
  const health = healthRow ? toHealthDay(healthRow as Record<string, unknown>) : null;
  const burned = health?.active_kcal ?? null;
  const stepTarget = Number(profile?.daily_step_target) || 8000;
  const watch = (watchRows ?? [])[0] as
    | { kind: string; minutes: number | null; kcal: number | null; avg_hr: number | null }
    | undefined;
  const syncedAt = health?.updated_at
    ? new Date(health.updated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz.tz })
    : null;
  const healthSource = (healthRow as { source?: string } | null)?.source;
  const sourceLabel =
    healthSource === "apple_health" ? "Apple Watch" : healthSource === "health_connect" ? "Health Connect" : "Synced";
  // "Apple Watch · synced 9:30 AM" (or "Synced 9:30 AM" when the app is unknown).
  const syncLine = syncedAt ? (sourceLabel === "Synced" ? `Synced ${syncedAt}` : `${sourceLabel} · synced ${syncedAt}`) : null;

  // "Share my day": the same numbers as above, only the ones that exist. Your
  // day can still be yesterday (or already tomorrow): then the Watch numbers
  // are read for the card's own date, never the calendar's.
  const sameDate = today === calToday;
  let dayHealth = sameDate ? health : null;
  if (!sameDate) {
    const { data } = await supabase
      .from("health_daily")
      .select("local_date, steps, active_kcal, resting_hr, sleep_minutes, weight_kg, updated_at")
      .eq("user_id", user.id)
      .eq("local_date", today)
      .maybeSingle();
    dayHealth = data ? toHealthDay(data as Record<string, unknown>) : null;
  }
  const myDay = foodsError
    ? null
    : dayCard({
        today,
        trained: trainedName((trainedRows ?? []) as unknown as TrainedRow[], sameDate ? watch?.kind ?? null : null, weekLabel, today),
        kcal: sumKnown(foods.map((f) => f.kcal)),
        protein: sumKnown(foods.map((f) => f.protein_g)),
        steps: dayHealth?.steps ?? null,
        sleepMin:
          dayHealth?.sleep_minutes ??
          (Number((sleepRows ?? []).find((r) => r.slept_on === today)?.duration_min) || null),
        kcalTarget: calTarget,
        proteinTarget: proTarget,
        stepTarget,
      });

  const quickItems: QuickLogItem[] = (libRows ?? []).map((r) => ({
    id: r.id as string,
    label: r.name as string,
    serving: (r.serving as string | null) ?? null,
    kcal: r.kcal != null ? Number(r.kcal) : null,
  }));

  const firstName = (profile?.display_name ?? "").split(" ")[0] || "there";
  const hour = localHour(tz.tz);
  const greeting = hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
  // The user's day (may still be yesterday at 1 AM) — see "My day ends".
  const dayInfo = dayEndInfo(tz);
  const dateLine = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const endedAtLabel = dayInfo.endedPrevAt
    ? new Date(dayInfo.endedPrevAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz.tz })
    : null;

  // The coach's one line: worked out from today's numbers and your own library.
  // No AI, nothing guessed. The dish is only named when it fits what's left.
  const proteinLeft = Math.round(proTarget - proteinNow);
  const dish = (libRows ?? [])
    .filter((r) => Number(r.protein_g) >= 15 && Number(r.protein_g) <= proteinLeft + 10 && r.kcal != null && Number(r.kcal) <= caloriesLeft)
    .sort((a, b) => Number(b.protein_g) - Number(a.protein_g))[0];
  const coachLine =
    caloriesLeft < 0
      ? `${fmt(-caloriesLeft)} kcal over today. One day doesn't undo a week.`
      : proteinLeft <= 0
        ? "Protein is done for today."
        : `${proteinLeft}\u00a0g of protein to go.${dish ? ` ${dish.name as string} has ${Math.round(Number(dish.protein_g))}\u00a0g.` : ""}`;

  // Small numbers under the coach's line. Only real ones: no Watch, no tile.
  const small = [
    health?.sleep_minutes != null ? { k: "Sleep", v: fmtSleep(health.sleep_minutes) } : null,
    burned != null ? { k: "Burned", v: fmt(burned), sr: "kcal, from your Watch" } : null,
    health?.resting_hr != null ? { k: "Resting HR", v: `${health.resting_hr}`, sr: "beats per minute" } : null,
    status ? { k: "This week", v: `${status.doneCount} / ${status.plannedCount}`, sr: "sessions done" } : null,
  ].filter(Boolean) as { k: string; v: string; sr?: string }[];
  const nextTitle = next ? splitDayLabel(next.label, next.day_index) : null;

  // Group today's foods by meal for the list.
  const grouped = MEALS.map((m) => ({
    meal: m as string,
    items: foods.filter((f) => f.meal === m),
  })).filter((g) => g.items.length > 0);
  const ungrouped = foods.filter((f) => !f.meal || !MEALS.includes(f.meal as (typeof MEALS)[number]));
  const groups = [...grouped, ...(ungrouped.length ? [{ meal: "other", items: ungrouped }] : [])];

  return (
    <main className="flex flex-col gap-4 px-[22px] pb-8 pt-3.5">
      {showTour ? <AutoTour /> : null}
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted">
            {dateLine}
            {status ? ` · Week ${status.week}` : ""}
          </p>
          <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
            {greeting}, {firstName}
          </h1>
        </div>
        <TopActionsView items={inbox} name={(profile?.display_name as string | null) ?? ""} photo={avatar.src} />
      </header>

      {tz.mode !== "midnight" ? (
        <DayEndBar
          mode={tz.mode}
          date={today}
          dayLabel={prettyDate(today)}
          nextLabel={prettyDate(addDays(today, 1))}
          stillPrevious={dayInfo.stillPrevious}
          endsAtLabel={hourLabel(tz.hour)}
          canEnd={dayInfo.canEnd}
          endedAtLabel={endedAtLabel}
          prevLabel={prettyDate(addDays(today, -1))}
          canUndo={dayInfo.canUndo}
        />
      ) : null}

      {planMode && status ? (
        <WeekPlanCard
          mode={planMode}
          week={status.weekEnded || planState?.pending?.nextWeek ? status.week + 1 : status.week}
          plan={planState?.pending ?? null}
          failed={planState?.failed ?? false}
        />
      ) : null}
      {injuryCheck ? <InjuryCheckCard inj={{ id: injuryCheck.id, title: injuryCheck.title, until: injuryCheck.until }} /> : null}

      {/* The one big number: calories left. Calories left stays target − eaten
          (burn isn't eaten back). */}
      <section aria-label="Today so far" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            {/* Couldn't read today's food → say so, never a full target. */}
            <p className="font-display text-hero font-bold tracking-[-0.03em] text-ink">{foodsError ? "—" : fmt(Math.abs(caloriesLeft))}</p>
            <p className="text-base text-muted">{foodsError ? "couldn't load your food" : caloriesLeft >= 0 ? "calories left" : "calories over"}</p>
            {goalLabel ? <p className="text-xs text-muted">Goal · {goalLabel}</p> : null}
          </div>
          <Ring
            arcs={[
              { pct: kcalEaten / calTarget, color: "green" },
              { pct: proteinNow / proTarget, color: "amber" },
              ...(health?.steps != null ? [{ pct: health.steps / stepTarget, color: "ember" as const }] : []),
            ]}
            label={`Eaten ${fmt(kcalEaten)} of ${fmt(calTarget)} kcal, protein ${fmt(proteinNow)} of ${proTarget} g${
              health?.steps != null ? `, steps ${fmt(health.steps)} of ${fmt(stepTarget)}` : ""
            }`}
          />
        </div>
        <dl className="flex justify-between gap-2">
          {[
            { k: "Eaten", v: foodsError ? "—" : fmt(kcalEaten), of: fmt(calTarget), dot: "bg-green" },
            { k: "Protein", v: foodsError ? "—" : fmt(proteinNow), of: `${proTarget} g`, dot: "bg-amber" },
            ...(health?.steps != null ? [{ k: "Steps", v: fmt(health.steps), of: fmt(stepTarget), dot: "bg-ember" }] : []),
          ].map((x) => (
            <div key={x.k}>
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${x.dot}`} />
                {x.k}
              </dt>
              <dd className="tnum whitespace-nowrap font-display text-base font-bold text-ink">
                {x.v}
                <span className="font-sans text-xs font-normal text-muted"> / {x.of}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {status && next && nextTitle ? (
        <section aria-label="Today's session" className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">
              Day {next.day_index}
              {exerciseCount > 0 ? ` · ${exerciseCount} exercise${exerciseCount === 1 ? "" : "s"}` : ""}
              {atHomeToday ? " · at home" : ""}
            </p>
            <p className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
              {[nextTitle.main, nextTitle.sub].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Link href="/workout" aria-label="Start today's session" className={`${planMode === "ready" ? "btn-secondary" : "btn-primary"} shrink-0`}>
            Start
          </Link>
        </section>
      ) : status && status.weekComplete ? (
        <section aria-label="This week's training" className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">Week {status.week}</p>
            <p className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
              {status.weekEnded ? "New week starting" : "All sessions done"}
            </p>
          </div>
          <Link href="/workout" className="btn-primary shrink-0">
            Open
          </Link>
        </section>
      ) : null}

      {foodsError ? null : (
        <Link href="/chat" className="flex min-h-[44px] items-center gap-3 text-sm text-ink">
          <Orb />
          <span className="min-w-0">{coachLine}</span>
        </Link>
      )}

      {small.length ? (
        <dl className="flex flex-wrap justify-between gap-x-3 gap-y-3 border-t border-hairline pt-4">
          {small.map((x) => (
            <div key={x.k} className="flex flex-col-reverse">
              <dt className="text-xs text-muted">{x.k}</dt>
              <dd className="tnum whitespace-nowrap font-display text-lg font-bold text-ink">
                {x.v}
                {x.sr ? <span className="sr-only"> {x.sr}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {myDay ? (
        <ShareButton bundle={{ session: null, day: myDay, week: null, pr: null }} initialTab="day" label="Share my day" className="btn-text self-start" />
      ) : null}

      <section aria-labelledby="meals-h" className="border-t border-hairline pt-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="meals-h" className="text-base font-semibold text-ink">
            Meals
          </h2>
          <Link href="/food" className="btn-text" aria-label="Add food">
            + Add
          </Link>
        </div>
        {foodsError ? (
          <p role="alert" className="text-sm text-muted">
            Couldn&apos;t load today&apos;s meals. Try again in a moment.
          </p>
        ) : foods.length === 0 ? (
          <p className="text-sm text-muted">
            {quickItems.length ? "Nothing yet. Tap a dish below, or tell your coach what you ate." : "Nothing yet. Tell your coach what you ate."}
          </p>
        ) : (
          <ul>
            {groups.flatMap((g) =>
              g.items.map((f) => (
                <li key={f.id as string} className="flex items-baseline justify-between gap-3 border-t border-hairline py-2.5 first:border-t-0">
                  <span className="min-w-0">
                    <span className="block text-sm text-ink">
                      {f.name as string}
                      {f.serving ? <span className="text-muted">, {f.serving as string}</span> : null}
                    </span>
                    <span className="block text-xs text-muted">
                      <span className="capitalize">{g.meal}</span>
                      {f.protein_g != null ? ` · ${Math.round(Number(f.protein_g))} g protein` : ""}
                    </span>
                  </span>
                  <span className="tnum shrink-0 text-sm text-muted">{f.kcal != null ? `${fmt(Number(f.kcal))} kcal` : "—"}</span>
                </li>
              ))
            )}
          </ul>
        )}
      </section>

      <QuickLog items={quickItems} />

      <section aria-labelledby="week-h" className="flex flex-col gap-3 border-t border-hairline pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="week-h" className="text-base font-semibold text-ink">
            This week
          </h2>
          {status ? (
            <span className="tnum text-sm text-muted">
              {status.doneCount} of {status.plannedCount} done
            </span>
          ) : null}
        </div>
        {status ? (
          <ul className="flex gap-1.5" aria-hidden="true">
            {status.days
              .filter((d) => d.inWeek)
              .map((d) => (
                <li key={d.id} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span
                    className={`h-[26px] w-full rounded-mark ${
                      d.done
                        ? "bg-green"
                        : d.skipped
                          ? "shadow-[inset_0_0_0_1.5px_var(--control-border)]"
                          : next?.id === d.id
                            ? "shadow-[inset_0_0_0_2px_var(--ember)]"
                            : "bg-track"
                    }`}
                  />
                  <span className={`text-2xs text-muted ${d.skipped ? "line-through" : ""}`}>{shortDayWord(d.label, d.type)}</span>
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No program yet.</p>
        )}
        {avgSleepMin != null ? (
          <p className="tnum text-xs text-muted">
            Average sleep {Math.floor(avgSleepMin / 60)}h {String(avgSleepMin % 60).padStart(2, "0")}m
          </p>
        ) : null}
      </section>

      <section aria-labelledby="weight-h" className="flex items-center justify-between gap-6 border-t border-hairline pt-4">
        <div className="shrink-0">
          <h2 id="weight-h" className="text-base font-semibold text-ink">
            Weight
          </h2>
          {currentWeight != null ? (
            <>
              <p className="tnum font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                {showW(currentWeight)}
                <span className="font-sans text-xs font-normal text-muted"> {unit}</span>
              </p>
              {deltaFromPeak != null && deltaFromPeak < 0 ? (
                <p className="tnum text-xs font-semibold text-green">
                  −{(unit === "lbs" ? kgToLbs(-deltaFromPeak) : -deltaFromPeak).toFixed(2)} from peak
                </p>
              ) : null}
              {fromScale ? <p className="text-xs text-muted">From your scale</p> : null}
            </>
          ) : null}
        </div>
        {currentWeight != null ? (
          sparkPoints.length >= 2 ? (
            <div className="min-w-0 flex-1">
              <WeightSparkline points={sparkPoints} height={44} />
            </div>
          ) : null
        ) : (
          <p className="min-w-0 text-sm text-muted">
            {weightError ? "Couldn't load your weight right now." : "Tell your coach your weight to start the trend."}
          </p>
        )}
      </section>

      {watch || syncLine ? (
        <section aria-labelledby="watch-h" className="border-t border-hairline pt-2">
          <Link href="/workout/history" className="flex min-h-[48px] items-center justify-between gap-3">
            <span className="min-w-0">
              <span id="watch-h" className="block text-base font-semibold text-ink">
                From your watch
              </span>
              {watch ? (
                <span className="tnum block text-sm text-ink">
                  {[
                    watch.kind,
                    watch.minutes != null ? `${watch.minutes} min` : null,
                    watch.kcal != null ? `${fmt(Number(watch.kcal))} kcal` : null,
                    watch.avg_hr != null ? `avg HR ${watch.avg_hr}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              ) : null}
              {syncLine ? <span className="block text-xs text-muted">{syncLine}</span> : null}
            </span>
            <span className="text-muted">
              <Chevron />
            </span>
          </Link>
        </section>
      ) : null}

      <Link href="/workout?add=activity" className="btn-secondary w-full">
        + Add activity
      </Link>
    </main>
  );
}
