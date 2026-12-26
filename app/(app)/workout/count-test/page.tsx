import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getUserTz } from "@/lib/goal-change";
import { isOwnerId } from "@/lib/owner";
import { loadNotebook } from "@/lib/coach-notebook";
import { COUNT_MOVES, restingUntil } from "@/lib/rep-count";
import { prettyDate, todayLocal } from "@/lib/time";
import { BackLink } from "@/components/app/back-link";
import { RepTest } from "./rep-test";

// Trying out the camera rep counter (owner only). Counts are compared with the
// real number and stay on this phone; nothing is written to the database.
export default async function CountTestPage() {
  const user = await getCurrentUser();
  if (!user || !isOwnerId(user.id)) notFound();
  const supabase = createClient();
  const nb = await loadNotebook(supabase, user.id, todayLocal(await getUserTz(supabase, user.id)));
  // What the coach notebook says to rest is not offered here either.
  const limits = [...nb.injuries.map((x) => ({ avoid: x.avoid, until: x.until as string | null })), ...nb.health.map((x) => ({ avoid: x.avoid, until: null }))];
  const resting: Record<string, string> = {};
  for (const m of COUNT_MOVES) {
    const r = restingUntil(m, limits);
    if (r) resting[m.key] = r.until ? `until ${prettyDate(r.until)}` : "for now";
  }
  return (
    <div className="flex flex-col gap-4 pb-8">
      <header className="flex min-h-[44px] items-center gap-1">
        <BackLink fallback="/workout" label="Back to Train" />
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">Rep counter test</h1>
          <p className="text-xs text-muted">Only you can see this page</p>
        </div>
      </header>
      {nb.failed ? (
        <p role="alert" className="text-sm text-ink">
          Your coach notebook didn&apos;t load, so I can&apos;t tell which moves to leave alone. Go back and open this again.
        </p>
      ) : (
        <RepTest resting={resting} />
      )}
    </div>
  );
}
