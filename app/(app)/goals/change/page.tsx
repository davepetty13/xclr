import { createClient } from "@/lib/supabase/server";
import { GoalSheet } from "@/components/app/goal-sheet";
import { GoalChangeForm } from "@/components/app/goal-change-form";
import { getCurrentUser } from "@/lib/session";

export default async function ChangeGoalPage({
  searchParams,
}: {
  searchParams?: { goal?: string };
}) {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [{ data: profile }, { data: latest }] = await Promise.all([
    supabase
      .from("profiles")
      .select("primary_goal, daily_calorie_target, daily_protein_target, goal_weight_kg, weight_unit")
      .eq("id", user.id)
      .single(),
    supabase
      .from("weights")
      .select("kg")
      .eq("user_id", user.id)
      .order("measured_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <GoalSheet>
        <GoalChangeForm
          initialGoal={searchParams?.goal ?? null}
          currentGoal={(profile?.primary_goal as string | null) ?? null}
          currentKcal={profile?.daily_calorie_target != null ? Number(profile.daily_calorie_target) : null}
          currentProtein={profile?.daily_protein_target != null ? Number(profile.daily_protein_target) : null}
          goalWeightKg={profile?.goal_weight_kg != null ? Number(profile.goal_weight_kg) : null}
          latestWeightKg={latest?.kg != null ? Number(latest.kg) : null}
          unit={profile?.weight_unit === "lbs" ? "lbs" : "kg"}
        />
    </GoalSheet>
  );
}
