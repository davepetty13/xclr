"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// The welcome tour was finished or skipped: remember it on the server so it
// doesn't show again on another phone (profiles.tour_seen_at, migration 012).
// Own row only — by the signed-in id, and RLS ("own profile") backs it up.
// Only the first time counts; later calls change nothing.
export async function markTourSeen(): Promise<{ ok: boolean }> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const { error } = await supabase
    .from("profiles")
    .update({ tour_seen_at: new Date().toISOString() })
    .eq("id", user.id)
    .is("tour_seen_at", null);
  if (error) {
    console.error(`[tour] mark seen failed: ${error.message}`);
    return { ok: false };
  }
  // Today reads the column; drop the cached page so going back doesn't reopen it.
  revalidatePath("/");
  return { ok: true };
}
