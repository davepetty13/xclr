import { createClient } from "@/lib/supabase/server";
import { kgToLbs } from "@/lib/units";
import { ALL_ACTIVITY, PRIMARY_GOALS } from "@/lib/onboarding-options";
import { goalsFromProfile } from "@/lib/onboarding";
import Link from "next/link";
import { ScreenHeader } from "@/components/app/top-actions";
import { StatRow } from "@/components/app/sub-page";
import { Ring } from "@/components/app/ui";
import { AiUsageCard } from "@/components/app/ai-usage-card";
import { getCurrentUser } from "@/lib/session";
import { OWNER_USER_ID } from "@/lib/owner";

export default async function GoalsPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "primary_goal, goals, sports, goal_weight_kg, daily_calorie_target, daily_protein_target, daily_step_target, weight_unit"
    )
    .eq("id", user.id)
    .single();

  const unit: "kg" | "lbs" = profile?.weight_unit === "lbs" ? "lbs" : "kg";
  const goalLabel =
    PRIMARY_GOALS.find((g) => g.value === profile?.primary_goal)?.label ??
    "General health";
  const sportValues: string[] = Array.isArray(profile?.sports)
    ? (profile?.sports as string[])
    : [];
  const sportLabels = sportValues.map(
    (v) => ALL_ACTIVITY.find((s) => s.value === v)?.label ?? v
  );
  const alsoLabels = goalsFromProfile(profile?.primary_goal, profile?.goals)
    .slice(1)
    .map((g) => PRIMARY_GOALS.find((o) => o.value === g)?.label ?? g);
  const goalWeight =
    profile?.goal_weight_kg != null ? Number(profile.goal_weight_kg) : null;

  const w = () => supabase.from("weights").select("kg").eq("user_id", user.id);
  const [{ data: latest }, { data: top }, { data: low }] = await Promise.all([
    w().order("measured_on", { ascending: false }).limit(1).maybeSingle(),
    w().order("kg", { ascending: false }).limit(1).maybeSingle(),
    w().order("kg", { ascending: true }).limit(1).maybeSingle(),
  ]);
  const nowKg = latest?.kg != null ? Number(latest.kg) : null;
  const show = (kg: number) => String(Math.round((unit === "lbs" ? kgToLbs(kg) : kg) * 10) / 10);
  // Which way the goal goes: the main goal says it; otherwise the numbers do.
  // The ring runs from your highest (going down) or lowest (going up) weight to
  // the goal. Already past it = reached, never "to go".
  const down =
    profile?.primary_goal === "lose_fat" ? true : profile?.primary_goal === "build_muscle" ? false : nowKg != null && goalWeight != null && nowKg > goalWeight;
  const from = down ? (top?.kg != null ? Number(top.kg) : null) : low?.kg != null ? Number(low.kg) : null;
  const reached = nowKg != null && goalWeight != null && (down ? nowKg <= goalWeight : nowKg >= goalWeight);
  const toGo = nowKg != null && goalWeight != null ? Math.abs(nowKg - goalWeight) : null;
  const pct =
    toGo == null ? null : reached ? 1 : from != null && nowKg != null && goalWeight != null && from !== goalWeight ? Math.min(1, Math.max(0, (from - nowKg) / (from - goalWeight))) : null;

  const targets: { label: string; value: string }[] = [
    { label: "Main goal", value: goalLabel },
    ...(alsoLabels.length ? [{ label: "Also", value: alsoLabels.join(", ") }] : []),
    { label: "Calories", value: (Number(profile?.daily_calorie_target) || 2200).toLocaleString("en-US") },
    { label: "Protein", value: `${Number(profile?.daily_protein_target) || 150} g` },
    { label: "Steps", value: (Number(profile?.daily_step_target) || 8000).toLocaleString("en-US") },
    ...(sportLabels.length ? [{ label: "Sports", value: sportLabels.join(", ") }] : []),
  ];

  return (
    <main className="flex flex-col gap-4 px-[22px] pb-8 pt-3.5">
      <ScreenHeader title="Goals" />

      <section aria-label="Weight goal" className="flex flex-col gap-4">
        {toGo != null ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="tnum font-display text-hero font-bold tracking-[-0.03em] text-ink">{show(reached && nowKg != null ? nowKg : toGo)}</p>
              <p className="text-base text-muted">{reached ? `${unit} now, goal reached` : `${unit} to go`}</p>
            </div>
            {pct != null ? (
              <Ring arcs={[{ pct, color: "green" }]} label={`${Math.round(pct * 100)}% of the way to your goal weight`}>
                {Math.round(pct * 100)}%
              </Ring>
            ) : null}
          </div>
        ) : (
          <p className="text-base text-muted">
            {goalWeight == null
              ? "No goal weight set. Add one in Change goal if you want to track it."
              : "Tell your coach your weight to see how far you have to go."}
          </p>
        )}
        <StatRow
          label="Weights"
          items={[
            { k: "Now", v: nowKg != null ? `${show(nowKg)} ${unit}` : "—" },
            { k: "Goal", v: goalWeight != null ? `${show(goalWeight)} ${unit}` : "—" },
            ...(from != null ? [{ k: down ? "Highest" : "Lowest", v: `${show(from)} ${unit}` }] : []),
          ]}
        />
      </section>

      <Link href="/goals/change" className="btn-primary btn-lg w-full">
        Change goal
      </Link>

      <section aria-labelledby="targets-h">
        <h2 id="targets-h" className="text-xs font-semibold text-muted">
          Your targets
        </h2>
        <dl>
          {targets.map((t) => (
            <div key={t.label} className="flex min-h-[56px] items-center justify-between gap-6 border-t border-hairline py-2 first:border-t-0">
              <dt className="shrink-0 text-base font-semibold text-ink">{t.label}</dt>
              <dd
                className={`tnum text-right ${
                  t.label === "Also" || t.label === "Sports" ? "text-sm text-muted" : "font-display text-base font-bold text-ink"
                }`}
              >
                {t.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Everyone sees their own usage; only the owner sees it in dollars. */}
      <AiUsageCard supabase={supabase} userId={user.id} showCost={user.id === OWNER_USER_ID} />
    </main>
  );
}
