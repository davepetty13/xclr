import { WorkoutNav } from "@/components/app/workout-nav";
import { ScreenHeader } from "@/components/app/top-actions";
import { stillWaiting } from "@/lib/pending-plan";
import { createClient } from "@/lib/supabase/server";
import { getActiveProgram } from "@/lib/programs";
import { getCurrentUser } from "@/lib/session";

export default async function WorkoutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Pending coach reviews → a small count on the Review tab.
  const supabase = createClient();
  const user = await getCurrentUser();
  let pending = 0;
  if (user) {
    const program = await getActiveProgram(supabase, user.id);
    const { count } = !program ? { count: 0 } : await supabase
      .from("progression_proposals")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("program_id", program.id)
      .eq("status", "pending")
      .or(stillWaiting());
    pending = count ?? 0;
  }

  return (
    <main className="px-[22px] pb-8 pt-3.5">
      <div data-train-chrome>
        <ScreenHeader title="Train" />
        <WorkoutNav pendingReviews={pending} />
      </div>
      <div className="mt-4">{children}</div>
    </main>
  );
}
