import { SubPage } from "@/components/app/sub-page";
import { FocusForm } from "@/components/app/focus-form";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getUserTz } from "@/lib/goal-change";
import { todayLocal } from "@/lib/time";
import { toFigure } from "@/lib/figure";
import { loadFocus } from "@/lib/focus-data";

export default async function FocusPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = createClient();
  const today = todayLocal(await getUserTz(supabase, user.id));
  const [focus, { data: p }] = await Promise.all([
    loadFocus(supabase, user.id, today),
    supabase.from("profiles").select("coach_persona, sex").eq("id", user.id).maybeSingle(),
  ]);
  return (
    <SubPage title="Focus areas" hint="Muscles you want more work on">
      {focus ? (
        <FocusForm data={focus} figure={toFigure(p?.coach_persona, p?.sex)} />
      ) : (
        <p role="alert" className="text-base text-ink">Couldn&apos;t load this. Go back and try again.</p>
      )}
      <section aria-labelledby="does-h" className="border-t border-hairline pt-4">
        <h2 id="does-h" className="pb-1.5 text-xs font-semibold text-muted">
          What your coach does
        </h2>
        <ul className="flex flex-col gap-2 text-sm text-ink">
          <li>Adds sets for these muscles in your next weekly plan, a few at a time.</li>
          <li>Takes as many sets off other muscles that day, so your days don&apos;t get longer.</li>
          <li>Shows you the changes first. You approve them.</li>
          <li>Works around injuries. A resting muscle waits.</li>
        </ul>
      </section>
    </SubPage>
  );
}
