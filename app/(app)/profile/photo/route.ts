import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// GET /profile/photo — the signed-in person's own uploaded picture (RLS: own row).
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { data } = await supabase.from("profile_photos").select("image").eq("user_id", user.id).maybeSingle();
  if (typeof data?.image !== "string") return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new NextResponse(new Uint8Array(Buffer.from(data.image, "base64")), {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // Short, and only on this phone: a shared phone re-asks soon after a switch.
      "Cache-Control": "private, max-age=600",
      Vary: "Cookie",
    },
  });
}
