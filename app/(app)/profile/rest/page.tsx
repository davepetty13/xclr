import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { toRestPrefs } from "@/lib/look";
import { RestForm } from "@/components/app/rest-form";

export default async function RestPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("rest_auto, rest_seconds").eq("id", user.id).maybeSingle();
  return (
    <SubPage title="Rest timer" hint="Between sets, inside a workout">
      <RestForm initial={toRestPrefs(data)} />
    </SubPage>
  );
}
