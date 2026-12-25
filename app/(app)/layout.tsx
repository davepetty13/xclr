import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isOnboarded } from "@/lib/onboarding";
import { stillWaiting } from "@/lib/pending-plan";
import { getActiveProgram } from "@/lib/programs";
import { BottomNav } from "@/components/app/bottom-nav";
import { ServiceWorkerRegister } from "@/components/app/sw-register";
import { LookSync } from "@/components/app/aurora";
import { isLook } from "@/lib/look";
import { getCurrentUser } from "@/lib/session";

// The 5-tab app shell. Gating lives here so every tab is protected once:
// signed in (+ invited, middleware) → privacy welcome → onboarded → has an
// active program → into the app.
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // The program is needed for the plan dot (a plan for an old program isn't waiting).
  const program = await getActiveProgram(supabase, user.id);
  const [{ data: profile }, { count: planWaiting }, { data: lookRow }] = await Promise.all([
    supabase.from("profiles").select("display_name, height_cm, privacy_accepted_at").eq("id", user.id).single(),
    // A weekly coach plan waiting for approval → dot on the Train tab.
    supabase
      .from("progression_proposals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("program_id", program?.id ?? "00000000-0000-0000-0000-000000000000")
      .eq("status", "pending")
      .or(stillWaiting()),
    // Own query: before migration 017 it just comes back empty.
    supabase.from("profiles").select("theme").eq("id", user.id).maybeSingle(),
  ]);

  // Privacy welcome once, before onboarding (migration 010). Membership itself
  // is checked per request in middleware.ts.
  if (!profile?.privacy_accepted_at) redirect("/welcome");
  if (!isOnboarded(profile)) redirect("/onboarding");
  if (!program) redirect("/program");

  return (
    // No page fill: html paints the page and the glow. Bottom padding = nav height
    // (h-20 + safe area) so the last content and the chat composer clear it.
    <div className="mx-auto min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-md pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <LookSync look={isLook(lookRow?.theme) ? lookRow.theme : null} />
      {children}
      <BottomNav trainDot={(planWaiting ?? 0) > 0} />
      <ServiceWorkerRegister />
    </div>
  );
}
