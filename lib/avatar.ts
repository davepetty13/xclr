import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";

// The signed-in person's own picture. Never anyone else's.
export type PhotoChoice = "google" | "upload" | "none";
export type Avatar = { choice: PhotoChoice; src: string | null; google: string | null };

// Google's link from sign-in. Only Google's own picture host, in case the
// account details were edited.
function googlePhoto(meta: Record<string, unknown> | undefined): string | null {
  const raw = meta?.avatar_url ?? meta?.picture;
  if (typeof raw !== "string" || raw.length > 600) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || !u.hostname.endsWith(".googleusercontent.com")) return null;
    return raw.replace(/=s\d+(-c)?$/, "=s256-c");
  } catch {
    return null;
  }
}

// Before migration 019: the Google photo. Any other failed read: the initial, so
// someone who chose no photo never sees one flash up.
export const loadAvatar = cache(async (): Promise<Avatar> => {
  const user = await getCurrentUser();
  if (!user) return { choice: "none", src: null, google: null };
  const google = googlePhoto(user.user_metadata);
  const { data, error } = await createClient().from("profile_photos").select("choice, updated_at").eq("user_id", user.id).maybeSingle();
  if (error && error.code !== "PGRST205" && error.code !== "42P01") return { choice: "google", src: null, google };
  const choice = (data?.choice as PhotoChoice | undefined) ?? "google";
  const src = choice === "none" ? null : choice === "upload" ? `/profile/photo?v=${encodeURIComponent(data?.updated_at as string)}` : google;
  return { choice, src, google };
});
