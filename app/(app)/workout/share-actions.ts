"use server";

import { createClient } from "@/lib/supabase/server";
import { loadShareContext, sessionShare } from "@/lib/share-data";
import { loadDayCard } from "@/lib/share-day";
import { getUserTz } from "@/lib/goal-change";
import { localDate, todayLocal } from "@/lib/time";
import type { ShareBundle } from "@/lib/share-cards";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Share-card numbers for one of the caller's own sessions (right after
// "Session logged"). Reads only; nothing is written, nothing leaves the app.
export async function getSessionShare(
  sessionId: string
): Promise<{ ok: true; bundle: ShareBundle } | { ok: false; error: string }> {
  if (typeof sessionId !== "string" || !UUID.test(sessionId))
    return { ok: false, error: "That session isn't available." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const ctx = await loadShareContext(supabase, user.id);
  const bundle = sessionShare(ctx, sessionId);
  if (!bundle) return { ok: false, error: "That session isn't available." };
  // "My day" sits beside it when the workout was today's.
  const at = ctx.sessions.get(sessionId)?.at;
  if (at && localDate(ctx.tz, new Date(at)) === todayLocal(ctx.tz)) bundle.day = await loadDayCard(supabase, user.id, ctx.tz);
  return { ok: true, bundle };
}

// "My day" for one of the caller's own days (from a day summary).
export async function getDayShare(date: string): Promise<{ ok: true; bundle: ShareBundle } | { ok: false; error: string }> {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)))
    return { ok: false, error: "That day isn't available." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out." };
  const day = await loadDayCard(supabase, user.id, await getUserTz(supabase, user.id), date);
  return day ? { ok: true, bundle: { session: null, day, week: null, pr: null } } : { ok: false, error: "Nothing to share for that day." };
}
