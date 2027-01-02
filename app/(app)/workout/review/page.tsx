import { Chevron, LinkRow, RowText } from "@/components/app/ui";
import { formatLoad, type LoadType } from "@/lib/program-schema";
import { stillWaiting } from "@/lib/pending-plan";
import { createClient } from "@/lib/supabase/server";
import { getWeekStatus } from "@/lib/programs";
import { getUserTz } from "@/lib/goal-change";
import { addDays, localDayStartISO, localDate, prettyDate, todayLocal } from "@/lib/time";
import { AddInjury } from "@/components/app/injury-prompt";
import { parseDayEdits } from "@/lib/day-edits";
import { readRecap } from "@/lib/weekly-plan";
import { sameFocus, toFocus } from "@/lib/focus";
import { planParts, plannedSets } from "@/lib/focus-plan";
import { countPRs, type PrSet } from "@/lib/training";
import { getCurrentUser } from "@/lib/session";
import { loadShareContext, weekShare } from "@/lib/share-data";
import { ShareButton } from "@/components/app/share-sheet";
import {
  WeekReview,
  type PendingProposal,
  type ReviewItem,
  type ReviewSummary,
  type ReviewDay,
  type ReviewInjury,
  type ReviewFocus,
} from "@/components/app/week-review";

// generateWeeklyReview calls the Anthropic API (up to 8k output tokens plus
// thinking, with retries on 429/529). Route-segment maxDuration on the page
// governs the Server Actions it invokes. Must match AI_BUDGET_SECONDS.review.
export const maxDuration = 300;

export default async function WorkoutReviewPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const tz = await getUserTz(supabase, user.id);
  const status = await getWeekStatus(supabase, user.id, tz);
  const program = status?.program ?? null;
  let proposal: PendingProposal = null;
  let loadError = false;
  let windowStart: string | null = status?.weekStartISO ?? null;
  let windowEnd: string | null = null; // null = now

  if (program && status) {
    const { data: prop, error: propError } = await supabase
      .from("progression_proposals")
      .select("id, summary, week_start, created_at, plan_week_start, recap")
      .eq("user_id", user.id)
      .eq("program_id", program.id)
      .eq("status", "pending")
      .or(stillWaiting())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (propError) loadError = true;

    if (prop) {
      const { data: items } = await supabase
        .from("proposal_items")
        .select("id, program_exercise_id, exercise_id, field, old_value, new_value, rationale")
        .eq("user_id", user.id)
        .eq("proposal_id", prop.id as string);

      // Resolve program_exercise_id → exercise name.
      const peIds = (items ?? []).map((it) => it.program_exercise_id as string);
      const nameByPe = new Map<string, string>();
      const loadTypeByPe = new Map<string, LoadType | null>();
      if (peIds.length) {
        const { data: pes } = await supabase
          .from("program_exercises")
          .select("id, exercise_id, suggested_load_type")
          .eq("user_id", user.id)
          .in("id", peIds);
        const exIds = (pes ?? []).map((p) => p.exercise_id as string);
        const { data: exRows } = await supabase
          .from("exercises")
          .select("id, name")
          .eq("user_id", user.id)
          .in("id", exIds);
        const nameByEx = new Map<string, string>();
        for (const e of exRows ?? []) nameByEx.set(e.id as string, e.name as string);
        for (const p of pes ?? [])
          loadTypeByPe.set(p.id as string, (p.suggested_load_type as LoadType | null) ?? null);
        for (const p of pes ?? [])
          nameByPe.set(
            p.id as string,
            nameByEx.get(p.exercise_id as string) ?? "Exercise"
          );
      }

      const reviewItems: ReviewItem[] = (items ?? []).map((it) => {
        const field = it.field as string;
        const oldV = (it.old_value as string | null) ?? "";
        const newV = (it.new_value as string | null) ?? "";
        const lt = loadTypeByPe.get(it.program_exercise_id as string) ?? null;
        // Loads always carry their type: "62.5 kg", "20 kg assist", "20 kg/side".
        const show = (v: string) =>
          field === "suggested_load_value" && v !== "" && Number.isFinite(Number(v))
            ? formatLoad(Number(v), lt) || v
            : field === "prescribed_sets" && /^\d+$/.test(v)
              ? `${v} ${v === "1" ? "set" : "sets"}`
              : v;
        const o = Number(oldV);
        const n = Number(newV);
        const isLoad = field === "suggested_load_value" && Number.isFinite(o) && Number.isFinite(n) && oldV !== "";
        return {
          id: it.id as string,
          exercise: nameByPe.get(it.program_exercise_id as string) ?? "Exercise",
          field,
          old_value: oldV,
          new_value: newV,
          old_display: show(oldV),
          new_display: show(newV),
          // Less assist = stronger, so it reads as progress too.
          progress: isLoad && (lt === "assist_kg" ? n < o : n > o),
          rationale: (it.rationale as string | null) ?? "",
        };
      });

      // Whole days the coach planned for the coming week (this week only).
      const { data: pdays } = await supabase
        .from("proposal_days")
        .select("id, program_day_id, label, what, rationale, edits")
        .eq("user_id", user.id)
        .eq("proposal_id", prop.id as string);
      const dayIdx = new Map(status.days.map((d) => [d.id, d.day_index]));
      // The program's own day names ("Instead of Run Day"), not this week's edits.
      const { data: baseDays } = await supabase
        .from("program_days")
        .select("id, label")
        .eq("user_id", user.id)
        .eq("program_id", program.id);
      const baseLabel = new Map((baseDays ?? []).map((d) => [d.id as string, (d.label as string | null) ?? null]));
      const reviewDays: ReviewDay[] = (pdays ?? [])
        .map((d) => {
          const items = parseDayEdits(d.edits);
          return {
            id: d.id as string,
            dayIndex: dayIdx.get(d.program_day_id as string) ?? 0,
            label: (d.label as string | null) ?? null,
            was: baseLabel.get(d.program_day_id as string) ?? null,
            what: (d.what as string | null) ?? "",
            rationale: (d.rationale as string | null) ?? "",
            exercises: items.map((it) => {
              const rx = [
                it.prescribed_sets && it.rep_scheme ? `${it.prescribed_sets}×${it.rep_scheme}` : it.rep_scheme,
                formatLoad(it.suggested_load_value, it.suggested_load_type),
              ]
                .filter(Boolean)
                .join(" · ");
              return rx ? `${it.name} (${rx})` : it.name;
            }),
          };
        })
        .sort((a, b) => a.dayIndex - b.dayIndex);

      // Was this review for the week still in progress, or one already behind us?
      const reviewedStart = (prop.week_start as string | null) ?? status.weekStartedOn;
      const currentWeek = reviewedStart === status.weekStartedOn;
      if (!currentWeek) {
        windowStart = localDayStartISO(reviewedStart, tz);
        windowEnd = status.weekStartISO;
      }

      // "Your focus": sets a week in the program now, and what each ticked change adds.
      const recap = readRecap(prop.recap);
      const forParts = recap?.focus ?? [];
      const { data: persona } = await supabase.from("profiles").select("coach_persona").eq("id", user.id).maybeSingle();
      const focusNow = toFocus(persona?.coach_persona);
      let focus: ReviewFocus | null = null;
      if (persona && (forParts.length || focusNow.length)) {
        const ids = (baseDays ?? []).map((d) => d.id as string);
        const { data: rows } = ids.length
          ? await supabase.from("program_exercises").select("id, exercise_id, prescribed_sets").eq("user_id", user.id).in("program_day_id", ids)
          : { data: [] };
        const exIds = Array.from(new Set((rows ?? []).map((r) => r.exercise_id as string)));
        const { data: exs } = exIds.length ? await supabase.from("exercises").select("id, name, category").eq("user_id", user.id).in("id", exIds) : { data: [] };
        const partsBy = new Map((exs ?? []).map((e) => [e.id as string, planParts(e.name as string, (e.category as string | null) ?? null)]));
        const plan = (rows ?? []).map((r) => ({
          id: r.id as string,
          ex: r.exercise_id as string,
          day: "",
          sets: r.prescribed_sets == null ? null : Number(r.prescribed_sets),
          parts: partsBy.get(r.exercise_id as string) ?? [],
        }));
        const week = plannedSets(plan);
        focus = {
          changed: !sameFocus(forParts, focusNow),
          parts: forParts.map((part) => ({
            part,
            now: week[part],
            by: Object.fromEntries(
              (items ?? []).flatMap((it) => {
                const row = plan.find((r) => r.id === it.program_exercise_id);
                const to = Number(it.new_value);
                // Edited since the plan was made: approving skips it, so it doesn't count.
                const live = row && String(row.sets ?? "") === String(it.old_value ?? "") && (!it.exercise_id || it.exercise_id === row.ex);
                return it.field === "prescribed_sets" && live && row.sets != null && row.parts.includes(part) && Number.isFinite(to) ? [[it.id as string, to - row.sets]] : [];
              })
            ),
          })),
        };
      }

      proposal = {
        focus,
        id: prop.id as string,
        summary: (prop.summary as string | null) ?? "",
        items: reviewItems,
        days: reviewDays,
        recap,
        planWeek: (prop.plan_week_start as string | null) ?? null,
        nextWeek: !!prop.plan_week_start && (prop.plan_week_start as string) > status.weekStartedOn,
        currentWeek,
        preparedOn: prop.created_at
          ? prettyDate(localDate(tz, new Date(prop.created_at as string)))
          : null,
      };
    }
  }

  // Summary strip: sessions, PRs, average RPE for the reviewed week.
  let summary: ReviewSummary | null = null;
  if (windowStart) {
    let q = supabase
      .from("workout_sessions")
      .select("id, performed_at")
      .eq("user_id", user.id)
      .gte("performed_at", windowStart);
    if (windowEnd) q = q.lt("performed_at", windowEnd);
    const { data: sess } = await q;
    const inWindow = new Set((sess ?? []).map((x) => x.id as string));

    // PRs compare this week's best against everything before it, so read all
    // sets up to the window's end.
    let endQ = supabase
      .from("workout_sessions")
      .select("id, performed_at")
      .eq("user_id", user.id);
    if (windowEnd) endQ = endQ.lt("performed_at", windowEnd);
    const { data: allSess } = await endQ;
    const atBySession = new Map<string, string>();
    for (const x of allSess ?? []) atBySession.set(x.id as string, x.performed_at as string);

    const { data: sets } = await supabase
      .from("set_logs")
      .select("session_id, exercise_id, actual_load_value, actual_load_type, actual_reps, actual_rpe, is_pr")
      .eq("user_id", user.id);
    const prSets: PrSet[] = [];
    const rpes: number[] = [];
    for (const st of sets ?? []) {
      const at = atBySession.get(st.session_id as string);
      if (!at) continue;
      prSets.push({
        exercise_id: st.exercise_id as string,
        load_value: st.actual_load_value as number | null,
        load_type: st.actual_load_type as string | null,
        reps: st.actual_reps as number | null,
        at,
        is_pr: st.is_pr as boolean | null,
      });
      const rpe = Number(st.actual_rpe);
      if (inWindow.has(st.session_id as string) && st.actual_rpe != null && rpe > 0) rpes.push(rpe);
    }
    summary = {
      sessions: inWindow.size,
      prs: countPRs(prSets, windowStart),
      avgRpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null,
    };
  }

  // Short-term injuries the plan follows (health info: only with consent).
  let injuries: ReviewInjury[] = [];
  const { data: consentRow } = await supabase.from("profiles").select("health_data_consent_at").eq("id", user.id).maybeSingle();
  if (consentRow?.health_data_consent_at) {
    const today = todayLocal(tz);
    const { data: inj } = await supabase
      .from("medical_conditions")
      .select("id, condition, until, avoid, active")
      .eq("user_id", user.id)
      .not("until", "is", null)
      .gte("until", today);
    injuries = (inj ?? [])
      .filter((i) => i.active !== false)
      .map((i) => ({
        id: i.id as string,
        label: String(i.condition),
        until: i.until as string,
        avoid: Array.isArray(i.avoid) ? (i.avoid as unknown[]).filter((x): x is string => typeof x === "string") : [],
      }));
  }

  // "Share my week": card numbers from this week's own rows (plain data).
  const share = status ? weekShare(await loadShareContext(supabase, user.id)) : null;

  return (
    <div className="flex flex-col gap-4">
      <WeekReview
        proposal={proposal}
        week={(status?.week ?? 1) + (proposal?.nextWeek ? 1 : 0)}
        weekComplete={status?.weekComplete ?? false}
        summary={summary}
        loadError={loadError}
        injuries={injuries}
        today={todayLocal(tz)}
      />
      <div className="rows">
        {!injuries.length ? (
          <AddInjury
            today={todayLocal(tz)}
            hasConsent={!!consentRow?.health_data_consent_at}
            defaultUntil={addDays(todayLocal(tz), 14)}
          />
        ) : null}
        <LinkRow href="/profile/notebook" title="Coach notebook" hint="Injuries, preferences, life" />
        {share ? (
          <ShareButton
            bundle={share}
            initialTab="week"
            label={
              <>
                <RowText title="Share my week" />
                <span className="text-muted">
                  <Chevron />
                </span>
              </>
            }
            className="row"
          />
        ) : null}
      </div>
    </div>
  );
}
