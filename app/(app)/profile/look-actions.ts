"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { LOOK_COOKIE, REST_MAX, REST_MIN, isLook } from "@/lib/look";

type R = { ok: true } | { ok: false; error: string };
const FAILED = "That didn't save. Check your connection and try again.";

// Dark / Light / Match phone. The cookie paints this phone right away; the
// profile row brings the choice to your other devices.
export async function saveLook(look: string): Promise<R> {
  if (!isLook(look)) return { ok: false, error: "Pick Dark, Light or Match phone." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out. Sign in again." };
  cookies().set(LOOK_COOKIE, look, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  const { error } = await supabase.from("profiles").update({ theme: look }).eq("id", user.id);
  if (error) {
    console.error(`[look] ${error.message}`);
    return { ok: false, error: "Changed for now, but it didn't save to your account. Try again." };
  }
  return { ok: true };
}

export async function saveRest(input: { auto: boolean; seconds: number }): Promise<R> {
  const seconds = Math.round(Number(input?.seconds));
  if (!Number.isFinite(seconds) || seconds < REST_MIN || seconds > REST_MAX)
    return { ok: false, error: "Rest can be 15 seconds to 10 minutes." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out. Sign in again." };
  const { error } = await supabase
    .from("profiles")
    .update({ rest_auto: input.auto === true, rest_seconds: seconds })
    .eq("id", user.id);
  if (error) {
    console.error(`[rest] ${error.message}`);
    return { ok: false, error: FAILED };
  }
  return { ok: true };
}
