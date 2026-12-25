import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { goalsFromProfile } from "@/lib/onboarding";
import { ProfileGoalsForm } from "@/components/app/profile-goals-form";

export default async function ProfileGoalsPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data: p } = await supabase.from("profiles").select("primary_goal, goals").eq("id", user.id).single();
  const goals = goalsFromProfile(p?.primary_goal, p?.goals); // main goal first
  return (
    <SubPage title="Goals">
      <ProfileGoalsForm mainGoal={goals[0]} initialGoals={goals} />
    </SubPage>
  );
}
