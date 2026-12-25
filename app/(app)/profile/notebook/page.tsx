import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getUserTz } from "@/lib/goal-change";
import { todayLocal } from "@/lib/time";
import { loadNotebook, unsavedInjuryNote } from "@/lib/coach-notebook";
import { NotebookView } from "@/components/app/coach-notebook";

// "What your coach knows" — the coach notebook. Read before every weekly
// plan, chat and program build.
export default async function NotebookPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const tz = await getUserTz(supabase, user.id);
  const today = todayLocal(tz);
  const nb = await loadNotebook(supabase, user.id, today);
  const suggestion = await unsavedInjuryNote(supabase, user.id, today, nb, tz);

  return (
    <SubPage title="Coach notebook" hint="What your coach reads every time it plans">
      <NotebookView nb={nb} today={today} suggestion={suggestion} />
    </SubPage>
  );
}
