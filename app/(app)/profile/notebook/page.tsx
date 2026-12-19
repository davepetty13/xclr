import Link from "next/link";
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
    <main className="flex flex-col gap-3 px-4 pb-6 pt-3.5">
      <div className="flex items-center gap-2">
        <Link
          href="/profile"
          aria-label="Back to You"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-card text-ink shadow-card"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </Link>
        <div>
          <h1 className="font-display text-[21px] font-bold tracking-[-0.02em] text-ink">Coach notebook</h1>
          <p className="text-xs text-muted">What your coach reads every time it plans</p>
        </div>
      </div>
      <NotebookView nb={nb} today={today} suggestion={suggestion} />
    </main>
  );
}
