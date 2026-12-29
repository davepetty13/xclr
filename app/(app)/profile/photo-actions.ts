"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };
const FAILED: Result = { ok: false, error: "Couldn't save that. Check your connection and try again." };
const MAX_CHARS = 90000; // same limit as migration 019

async function save(row: { choice: "google" | "upload" | "none"; image: string | null }): Promise<Result> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "You're signed out. Please sign in again." };
  // One row per person, so a new picture replaces the old one for good.
  const { error } = await supabase
    .from("profile_photos")
    .upsert({ user_id: user.id, ...row, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    console.error(`[profile photo] ${error.message}`);
    return FAILED;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

// Google or the initial: an uploaded picture is erased.
export async function choosePhoto(choice: "google" | "none"): Promise<Result> {
  if (choice !== "google" && choice !== "none") return FAILED;
  return save({ choice, image: null });
}

// The phone already made it a small square JPEG; anything else is refused.
export async function uploadPhoto(image: string): Promise<Result> {
  if (typeof image !== "string" || image.length > MAX_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(image))
    return { ok: false, error: "That picture is too big. Try another one." };
  const bytes = Buffer.from(image, "base64");
  if (bytes.length < 200 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return { ok: false, error: "Couldn't read that picture. Try another one." };
  return save({ choice: "upload", image });
}
