"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { endMyDay, undoEndMyDay } from "@/app/(app)/day-actions";
import { getUserTz } from "@/lib/goal-change";
import { patchCard, readMeta, type CardRef, type ChatCard } from "@/lib/chat-library";
import { loadDayFacts, summaryId, writeSummary, type DaySummary } from "@/lib/day-summary";
import { addDays, dayEndInfo, prettyDate, wrapUp, type WrapUp } from "@/lib/time";

export type WrapResult =
  | { ok: true; id: string | null; text: string; cards: ChatCard[] }
  // ended: the day did end, only the summary is missing.
  | { ok: false; error: string; ended?: boolean; stale?: boolean };

// + → End my day / Day summary. The only place a summary is made, and only on
// a tap. Same numbers as last time → the saved one comes back, no AI.
export async function wrapUpDay(seen: WrapUp): Promise<WrapResult> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const before = await getUserTz(supabase, user.id);
  const plan = wrapUp(before);
  if (!plan) return { ok: false, error: "Your day summary is ready from 6 PM." };
  // A page left open since yesterday must not end today.
  if (plan.action !== seen?.action || plan.date !== seen?.date)
    return { ok: false, stale: true, error: "The day changed since you opened this. Check the date and try again." };
  let ended = false;
  if (plan.action === "end") {
    const r = await endMyDay();
    if (!r.ok) return r;
    ended = true;
  }
  const tz = ended ? await getUserTz(supabase, user.id) : before;
  const day = prettyDate(plan.date);
  const read = await loadDayFacts(supabase, user.id, tz, plan.date);
  if (!read.ok)
    return { ok: false, ended, error: ended ? `${day} ended, but the summary didn't load. Tap + and Day summary to try again.` : "Couldn't load your day. Try again." };
  const f = read.facts;
  if (f.empty) return { ok: false, ended, error: ended ? `${day} ended. Nothing was logged, so there's no summary.` : `Nothing was logged for ${day}, so there is no summary.` };

  // Ended by a tap (now, or earlier when the summary failed) → it can be undone.
  const info = dayEndInfo(tz);
  const status = ended || (info.canUndo && plan.date === addDays(info.today, -1)) ? ("ended" as const) : ("shown" as const);
  const cardOf = (s: DaySummary): ChatCard => ({
    key: "day",
    kind: "day",
    date: plan.date,
    sig: f.sig,
    stats: s.stats,
    good: s.good,
    watch: s.watch,
    tomorrow: s.tomorrow,
    status,
  });

  // The same facts always get the same message id, so the row is claimed
  // before the AI runs: many taps at once still make one call.
  const id = summaryId(user.id, f.sig);
  const plain: DaySummary = { headline: f.headline, stats: f.stats, good: f.good, watch: f.watch, tomorrow: f.tomorrow };
  const { error: claim } = await supabase
    .from("messages")
    .insert({ id, user_id: user.id, role: "coach", content: plain.headline, meta: { cards: [cardOf(plain)] }, created_at: new Date().toISOString() });
  if (claim) {
    const { data: old } =
      claim.code === "23505" ? await supabase.from("messages").select("content, meta").eq("id", id).eq("user_id", user.id).maybeSingle() : { data: null };
    const was = old ? readMeta(old.meta).cards.find((c) => c.kind === "day") : undefined;
    if (!old || !was || was.kind !== "day") {
      // Not saved → the plain facts still show now, without the AI.
      console.error(`[day summary save] ${claim.message}`);
      return { ok: true, id: null, text: plain.headline, cards: [cardOf(plain)] };
    }
    const card: ChatCard = { ...was, status };
    const { error } = await supabase
      .from("messages")
      .update({ meta: { cards: [card] }, created_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) console.error(`[day summary reopen] ${error.message}`);
    revalidatePath("/chat");
    return { ok: true, id, text: old.content as string, cards: [card] };
  }

  const s = await writeSummary(supabase, user.id, f);
  const card = cardOf(s);
  const { error } = await supabase.from("messages").update({ content: s.headline, meta: { cards: [card] } }).eq("id", id).eq("user_id", user.id);
  if (error) console.error(`[day summary save] ${error.message}`);
  revalidatePath("/chat");
  return { ok: true, id, text: s.headline, cards: [card] };
}

// Undo on the summary card: the day opens again, the summary stays readable.
export async function reopenDay(ref: CardRef | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await undoEndMyDay();
  if (!r.ok) return r;
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await patchCard(supabase, user.id, ref, { status: "reopened" });
  return { ok: true };
}
