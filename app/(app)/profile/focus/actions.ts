"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MAX_FOCUS, cleanFocus } from "@/lib/focus";
import type { Part } from "@/lib/muscle-parts";

// The coach reads this when it builds the next weekly plan. Changes no plan,
// target or goal by itself.
export async function saveFocus(parts: Part[]): Promise<{ ok: true; parts: Part[] } | { ok: false; error: string }> {
  const next = cleanFocus(parts);
  if (!Array.isArray(parts) || parts.length > MAX_FOCUS || next.length !== parts.length) return { ok: false, error: "Pick one or two muscles." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out. Sign in again." };
  const FAILED = "That didn't save. Check your connection and try again.";
  const { data, error: readErr } = await supabase.from("profiles").select("coach_persona").eq("id", user.id).maybeSingle();
  // Never write over the other settings after a failed read.
  if (readErr || !data) {
    if (readErr) console.error(`[focus read] ${readErr.message}`);
    return { ok: false, error: FAILED };
  }
  const persona = data.coach_persona && typeof data.coach_persona === "object" ? (data.coach_persona as Record<string, unknown>) : {};
  const { error } = await supabase.from("profiles").update({ coach_persona: { ...persona, muscles: next } }).eq("id", user.id);
  if (error) {
    console.error(`[focus] ${error.message}`);
    return { ok: false, error: FAILED };
  }
  revalidatePath("/profile");
  revalidatePath("/workout", "layout");
  return { ok: true, parts: next };
}
