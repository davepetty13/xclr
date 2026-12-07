import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isOnboarded } from "@/lib/onboarding";
import { hasActiveProgram } from "@/lib/programs";
import { BottomNav } from "@/components/app/bottom-nav";
import { ServiceWorkerRegister } from "@/components/app/sw-register";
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

  // Both checks at once instead of one after the other.
  const [{ data: profile }, hasProgram, { count: planWaiting }] = await Promise.all([
    supabase.from("profiles").select("display_name, height_cm, privacy_accepted_at").eq("id", user.id).single(),
    hasActiveProgram(supabase, user.id),
    // A weekly coach plan waiting for approval → dot on the Train tab.
    supabase
      .from("progression_proposals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending")
      // Only a plan for this week or last (an old one doesn't light the dot).
      .gte("plan_week_start", new Date(Date.now() - 8 * 86_400_000).toISOString().slice(0, 10)),
  ]);

  // Privacy welcome once, before onboarding (migration 010). Membership itself
  // is checked per request in middleware.ts.
  if (!profile?.privacy_accepted_at) redirect("/welcome");
  if (!isOnboarded(profile)) redirect("/onboarding");
  if (!hasProgram) redirect("/program");

  return (
    // No page fill: body paints the paper backdrop. Bottom padding = nav height
    // (h-20 + safe area) so the last content and the chat composer clear it.
    <div className="mx-auto min-h-screen w-full max-w-md pb-[calc(5rem+env(safe-area-inset-bottom))]">
      {children}
      <BottomNav trainDot={(planWaiting ?? 0) > 0} />
      <ServiceWorkerRegister />
    </div>
  );
}
