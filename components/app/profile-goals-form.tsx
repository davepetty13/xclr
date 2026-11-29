"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PRIMARY_GOALS } from "@/lib/onboarding-options";
import { saveGoals } from "@/app/(app)/profile/actions";
import { ProfileSection, SaveRow } from "@/components/app/profile-ui";
import { CheckCard, MainBadge, makeMainClass } from "@/components/onboarding/controls";

// Goals on /profile: tick any extra goals here. The MAIN goal (calories and
// targets) only changes through Change goal, which shows the new targets first.
export function ProfileGoalsForm({ mainGoal, initialGoals }: { mainGoal: string; initialGoals: string[] }) {
  const router = useRouter();
  const [goals, setGoals] = useState<string[]>(initialGoals.includes(mainGoal) ? initialGoals : [mainGoal, ...initialGoals]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function toggle(g: string) {
    if (g === mainGoal) return; // the main goal stays ticked
    setGoals((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
    setSaved(false);
  }

  async function save() {
    if (busy) return;
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      const r = await saveGoals({ goals });
      if (!r.ok) setError(r.error);
      else {
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProfileSection title="Goals" id="profile-goals">
      <p className="text-xs text-muted">
        Your <strong className="text-ink">main</strong> goal sets your calories. Tick any others you&apos;re working on
        too.
      </p>
      <div className="space-y-2">
        {PRIMARY_GOALS.map((o) => {
          const on = goals.includes(o.value);
          const main = o.value === mainGoal;
          return (
            <CheckCard
              key={o.value}
              label={o.label}
              hint={main ? "Main goal · change it with Change goal" : o.hint}
              selected={on}
              disabled={main}
              onToggle={() => toggle(o.value)}
              trailing={
                main ? (
                  <MainBadge />
                ) : on ? (
                  <Link
                    href={`/goals/change?goal=${o.value}`}
                    aria-label={`Make ${o.label} your main goal`}
                    className={makeMainClass}
                  >
                    Make main
                  </Link>
                ) : null
              }
            />
          );
        })}
      </div>
      <Link href="/goals/change" className="btn-secondary w-full text-sm">
        Change main goal
      </Link>
      <SaveRow busy={busy} error={error} saved={saved} onSave={() => void save()} />
    </ProfileSection>
  );
}
