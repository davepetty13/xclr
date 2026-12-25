import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { equipmentFromProfile } from "@/lib/onboarding";
import { ProfileTrainingForm } from "@/components/app/profile-training-form";

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

export default async function TrainingPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data: p } = await supabase
    .from("profiles")
    .select(
      "sports, training_days_per_week, session_minutes, preferred_days, preferred_time, training_experience, equipment_access, equipment, training_notes"
    )
    .eq("id", user.id)
    .single();
  return (
    <SubPage title="Training and equipment">
      <ProfileTrainingForm
        initial={{
          training_days_per_week: Number(p?.training_days_per_week) || 4,
          session_minutes: Number(p?.session_minutes) || 60,
          preferred_days: strList(p?.preferred_days),
          preferred_time: (p?.preferred_time as string | null) ?? null,
          sports: strList(p?.sports),
          training_experience: (p?.training_experience as string | null) ?? "intermediate",
          equipment: equipmentFromProfile(p?.equipment, p?.equipment_access),
          training_notes: (p?.training_notes as string | null) ?? "",
        }}
      />
    </SubPage>
  );
}
