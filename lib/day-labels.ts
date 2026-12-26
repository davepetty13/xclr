import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { weekEndFor } from "@/lib/programs";

// What a training day was called in the week you did it. When the coach plans a
// different day ("Upper Pump + Arms" instead of "Lower B"), the new name lives
// on that week's edit; the program keeps the old one. Anything that names a
// finished workout asks here first and falls back to the program's name.
export type WeekLabel = (dayId: string, localDate: string) => string | null;

export async function loadWeekLabels(supabase: ReturnType<typeof createClient>, userId: string): Promise<WeekLabel> {
  const { data } = await supabase
    .from("day_edits")
    .select("program_day_id, week_started_on, label")
    .eq("user_id", userId)
    .not("label", "is", null)
    .order("week_started_on", { ascending: false });
  const byDay = new Map<string, { from: string; to: string; label: string }[]>();
  for (const r of data ?? []) {
    const label = String(r.label ?? "").trim();
    if (!label) continue;
    const from = r.week_started_on as string;
    const list = byDay.get(r.program_day_id as string) ?? [];
    list.push({ from, to: weekEndFor(from), label });
    byDay.set(r.program_day_id as string, list);
  }
  return (dayId, date) => byDay.get(dayId)?.find((e) => e.from <= date && date <= e.to)?.label ?? null;
}
