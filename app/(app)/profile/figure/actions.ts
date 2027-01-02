"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { FIGURES, type Figure } from "@/lib/figure";

// Kept inside coach_persona, like the coach comments setting. Only changes the
// 3D figure: never `sex`, which the calorie estimate uses.
export async function saveFigure(figure: Figure): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(FIGURES as readonly unknown[]).includes(figure)) return { ok: false, error: "Pick Man or Woman." };
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out. Sign in again." };
  const FAILED = "That didn't save. Check your connection and try again.";
  const { data, error: readErr } = await supabase.from("profiles").select("coach_persona").eq("id", user.id).maybeSingle();
  // Never write over the other settings after a failed read.
  if (readErr || !data) {
    if (readErr) console.error(`[figure read] ${readErr.message}`);
    return { ok: false, error: FAILED };
  }
  const persona = data.coach_persona && typeof data.coach_persona === "object" ? (data.coach_persona as Record<string, unknown>) : {};
  const { error } = await supabase.from("profiles").update({ coach_persona: { ...persona, figure } }).eq("id", user.id);
  if (error) {
    console.error(`[figure] ${error.message}`);
    return { ok: false, error: FAILED };
  }
  revalidatePath("/profile");
  revalidatePath("/workout", "layout");
  return { ok: true };
}
