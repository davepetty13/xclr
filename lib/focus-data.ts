// What the focus screens need: the picks, what an injury rests (only with health
// consent), and whether a plan made before the change is waiting for approval.
import type { createClient } from "@/lib/supabase/server";
import { loadNotebook } from "@/lib/coach-notebook";
import { restingParts, toFocus, type Resting } from "@/lib/focus";
import type { Part } from "@/lib/muscle-parts";
import { stillWaiting } from "@/lib/pending-plan";
import { getActiveProgram } from "@/lib/programs";

export type FocusData = { picked: Part[]; resting: Resting[]; waiting: boolean };

export async function loadFocus(supabase: ReturnType<typeof createClient>, userId: string, today: string): Promise<FocusData | null> {
  const [prof, nb, program] = await Promise.all([
    supabase.from("profiles").select("coach_persona").eq("id", userId).maybeSingle(),
    loadNotebook(supabase, userId, today),
    getActiveProgram(supabase, userId),
  ]);
  if (prof.error || !prof.data) return null;
  let waiting = false;
  if (program) {
    const { count } = await supabase
      .from("progression_proposals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("program_id", program.id)
      .eq("status", "pending")
      .or(stillWaiting());
    waiting = (count ?? 0) > 0;
  }
  return {
    picked: toFocus(prof.data.coach_persona),
    resting: restingParts([
      ...nb.injuries.map((i) => ({ title: i.title, avoid: i.avoid, until: i.until as string | null })),
      ...nb.health.map((h) => ({ title: h.title, avoid: h.avoid, until: null })),
    ]),
    waiting,
  };
}
