import { SubPage } from "@/components/app/sub-page";
import { CoachLinesForm } from "@/components/app/coach-lines-form";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { toLineMode } from "@/lib/coach-lines";

export default async function CoachLinesPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await createClient().from("profiles").select("coach_persona").eq("id", user.id).maybeSingle();
  return (
    <SubPage title="Coach comments" hint="One short line after you log something">
      {error || !data ? (
        <p role="alert" className="text-base text-ink">Couldn&apos;t load this. Go back and try again.</p>
      ) : (
        <CoachLinesForm initial={toLineMode(data.coach_persona)} />
      )}
    </SubPage>
  );
}
