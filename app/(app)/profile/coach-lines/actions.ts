"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { LINE_MODES, type LineMode } from "@/lib/coach-lines";

// Kept inside coach_persona, next to the coach's other voice settings.
export async function saveLineMode(mode: LineMode): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(LINE_MODES as readonly unknown[]).includes(mode)) return { ok: false, error: "Pick Honest, Cheer only or Off." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out. Sign in again." };
  const FAILED = "That didn't save. Check your connection and try again.";
  const { data, error: readErr } = await supabase.from("profiles").select("coach_persona").eq("id", user.id).maybeSingle();
  // Never write over the other settings after a failed read.
  if (readErr || !data) {
    if (readErr) console.error(`[coach lines read] ${readErr.message}`);
    return { ok: false, error: FAILED };
  }
  const persona = data.coach_persona && typeof data.coach_persona === "object" ? (data.coach_persona as Record<string, unknown>) : {};
  const { error } = await supabase.from("profiles").update({ coach_persona: { ...persona, lines: mode } }).eq("id", user.id);
  if (error) {
    console.error(`[coach lines] ${error.message}`);
    return { ok: false, error: FAILED };
  }
  revalidatePath("/profile");
  revalidatePath("/workout");
  return { ok: true };
}
