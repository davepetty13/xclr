import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { dayEndMode } from "@/lib/goal-change";
import { DEFAULT_TZ } from "@/lib/time";
import { ProfileSettingsForm } from "@/components/app/profile-settings-form";

export default async function UnitsPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data: p } = await supabase
    .from("profiles")
    .select("weight_unit, timezone, day_end_mode, day_end_hour")
    .eq("id", user.id)
    .single();
  return (
    <SubPage title="Units and time zone">
      <ProfileSettingsForm
        part="units"
        initial={{
          weight_unit: p?.weight_unit === "lbs" ? "lbs" : "kg",
          timezone: (p?.timezone as string | null) ?? DEFAULT_TZ,
          day_end_mode: dayEndMode(p?.day_end_mode),
          day_end_hour: Number(p?.day_end_hour) || 0,
        }}
      />
    </SubPage>
  );
}
