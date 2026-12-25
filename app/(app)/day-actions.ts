"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserTz } from "@/lib/goal-change";
import { addDays, dayEndInfo, prettyDate } from "@/lib/time";

type Result = { ok: true; message: string } | { ok: false; error: string };

// "End my day" (tap mode only). Ends the user's current day now: anything
// logged after this counts toward the next day. Allowed from 6 PM until the
// latest end hour; own row only (RLS "own day_ends" backs it up).
export async function endMyDay(): Promise<Result> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const clock = await getUserTz(supabase, user.id);
  if (clock.mode !== "tap") return { ok: false, error: "Turn on \"When I tap End my day\" first: You → My day ends." };
  const info = dayEndInfo(clock);
  if (!info.canEnd) return { ok: false, error: "You can end your day from 6 PM." };
  const { error } = await supabase
    .from("day_ends")
    .upsert(
      { user_id: user.id, local_date: info.today, ended_at: new Date().toISOString() },
      { onConflict: "user_id,local_date" }
    );
  if (error) {
    console.error(`[day end] ${error.message}`);
    return { ok: false, error: "Couldn't end your day. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `${prettyDate(info.today)} ended. Anything you log now goes on ${prettyDate(addDays(info.today, 1))}.` };
}

// Undo a tap made by mistake — only until that day's latest end hour passes.
export async function undoEndMyDay(): Promise<Result> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const clock = await getUserTz(supabase, user.id);
  const info = dayEndInfo(clock);
  if (!info.canUndo) return { ok: false, error: "That day can't be reopened any more." };
  const prev = addDays(info.today, -1);
  const { error } = await supabase.from("day_ends").delete().eq("user_id", user.id).eq("local_date", prev);
  if (error) {
    console.error(`[day end undo] ${error.message}`);
    return { ok: false, error: "Couldn't undo. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `${prettyDate(prev)} is open again.` };
}
