import { createClient } from "@/lib/supabase/server";
import { ChatTab, type Msg, type QuickChip } from "@/components/app/chat-tab";
import type { CoachPersona } from "@/lib/chat-prompts";
import { readMeta } from "@/lib/chat-library";
import { getUserTz } from "@/lib/goal-change";
import { addDays, dayEndInfo, prettyDate, todayWindow, wrapUp } from "@/lib/time";
import { getCurrentUser } from "@/lib/session";
import { getCoachUse } from "@/lib/ai-limit";

// sendChatMessage can make two sequential Anthropic calls (parse + coach) with
// retries on 429/529. Route-segment maxDuration on the page governs the Server
// Actions it invokes; it can't go on the "use server" action module. Must match
// AI_BUDGET_SECONDS.chat in lib/anthropic.ts.
export const maxDuration = 120;

export default async function ChatPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, coach_persona, weight_unit, daily_calorie_target, daily_protein_target")
    .eq("id", user.id)
    .single();
  const persona = (profile?.coach_persona as CoachPersona) ?? {};

  const tz = await getUserTz(supabase, user.id);
  const win = todayWindow(tz);
  // Monthly AI limit: shown only from 80% (owner has none).
  const use = await getCoachUse(supabase, user.id, tz);
  const coachUse = !use.owner && use.pct >= 80 ? { pct: use.pct, limited: use.limited, message: use.message } : null;

  // Quick-log chips: the user's most-logged dishes (tap = log, no AI).
  const { data: lib } = await supabase
    .from("food_library")
    .select("id, name, serving")
    .eq("user_id", user.id)
    .order("times_logged", { ascending: false })
    .limit(4);
  const chips: QuickChip[] = (lib ?? []).map((r) => ({
    id: r.id as string,
    label: r.name as string,
    serving: (r.serving as string | null) ?? null,
  }));

  const { data: todayFoods } = await supabase
    .from("food_logs")
    .select("kcal, protein_g")
    .eq("user_id", user.id)
    .gte("logged_at", win.start)
    .lt("logged_at", win.end);
  const totals = {
    kcal: (todayFoods ?? []).reduce((s, r) => s + (Number(r.kcal) || 0), 0),
    protein: (todayFoods ?? []).reduce((s, r) => s + (Number(r.protein_g) || 0), 0),
  };

  // Last ~50 turns, oldest-first, with their cards (messages.meta).
  const { data: history } = await supabase
    .from("messages")
    .select("id, role, content, meta")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const initialMessages: Msg[] = (history ?? [])
    .slice()
    .reverse()
    .map((r) =>
      r.role === "coach"
        ? {
            role: "coach" as const,
            id: r.id as string,
            text: r.content as string,
            cards: readMeta(r.meta).cards,
          }
        : { role: "user" as const, text: r.content as string }
    );

  const wrap = wrapUp(tz);
  const info = dayEndInfo(tz);
  const prev = addDays(win.date, -1);

  return (
    <ChatTab
      wrap={wrap}
      wrapDay={wrap ? prettyDate(wrap.date) : ""}
      nextDay={wrap ? prettyDate(addDays(wrap.date, 1)) : ""}
      undoDate={info.canUndo ? prev : null}
      endedDay={info.canUndo && !(todayFoods ?? []).length ? prettyDate(prev) : null}
      userId={user.id}
      coachName={persona.coach_name || "Xclr"}
      firstName={(profile?.display_name ?? "").split(" ")[0] || "there"}
      quickChips={chips}
      initialMessages={initialMessages}
      today={win.date}
      initialTotals={totals}
      targets={{ kcal: Number(profile?.daily_calorie_target) || 2200, protein: Number(profile?.daily_protein_target) || 150 }}
      unit={profile?.weight_unit === "lbs" ? "lbs" : "kg"}
      coachUse={coachUse}
    />
  );
}
