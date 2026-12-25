import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { ProfileBodyForm } from "@/components/app/profile-body-form";

export default async function BodyPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data: p } = await supabase.from("profiles").select("display_name, height_cm, sex, birthdate").eq("id", user.id).single();
  return (
    <SubPage title="Body" hint="Log a new weight in Coach">
      <ProfileBodyForm
        initial={{
          display_name: (p?.display_name as string | null) ?? "",
          height_cm: p?.height_cm != null ? Number(p.height_cm) : null,
          sex: (p?.sex as string | null) ?? null,
          birthdate: (p?.birthdate as string | null) ?? null,
        }}
      />
    </SubPage>
  );
}
