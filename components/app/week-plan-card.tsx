"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { applyProposal } from "@/app/(app)/workout/actions";
import { buildMyWeekPlan, prepareMyWeek } from "@/app/(app)/workout/plan-actions";

// The weekly coach plan on Today and Train (top of the screen, hard to miss).
//  - "ready":    Week 6 plan is ready · See changes (· Approve all on Train)
//  - "building": your coach is building it (refreshes itself)
//  - "auto":     the week just ended → start building now
//  - "manual":   this week has no plan yet → Get my coach's plan

type Ready = { id: string; summary: string; itemIds: string[]; dayIds: string[]; chips: string[]; nextWeek?: boolean };

export function WeekPlanCard({
  mode,
  week,
  plan,
  big = false,
  failed = false,
}: {
  mode: "ready" | "building" | "auto" | "manual";
  week: number;
  plan?: Ready | null;
  big?: boolean;
  failed?: boolean; // the automatic build failed
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const started = useRef(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string; state?: string }>) =>
    start(async () => {
      setError(null);
      let msg: string | null = null;
      try {
        const r = await fn();
        if (!r.ok) setError(r.error ?? "Something went wrong.");
        else if (r.state === "approved") msg = "Approved — your plan is set.";
        else if (r.state === "nothing_logged") msg = "Nothing was logged last week, so this week starts with your usual plan.";
        else if (r.state === "limited") msg = "Your coach limit is used up this month, so this week starts with your usual plan.";
      } catch {
        setError("That took too long or the connection dropped. Try again.");
      }
      // A message stays on screen until the next visit (a refresh would remove the card).
      if (msg) setNote(msg);
      else router.refresh();
    });

  // Week ended → build once, as soon as the screen opens.
  useEffect(() => {
    if (mode === "auto" && !started.current) {
      started.current = true;
      run(prepareMyWeek);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Building elsewhere (cron or another tab) → check back every 15 s.
  useEffect(() => {
    if (mode !== "building") return;
    const t = setInterval(() => router.refresh(), 15_000);
    return () => clearInterval(t);
  }, [mode, router]);

  if (note)
    return (
      <p role="status" className="glass px-4 py-3 text-[13px] text-ink">
        {note}
      </p>
    );

  const shell = "coach-card px-4 pb-3.5 pt-4";
  const kicker = <p className="coach-label text-[11px] font-bold tracking-[0.14em]">YOUR COACH · NEW WEEK</p>;
  const errorLine = error ? (
    <p role="alert" className="coach-error mt-2 text-xs font-semibold">
      {error}
    </p>
  ) : null;

  if (mode === "ready" && plan) {
    const n = plan.itemIds.length + plan.dayIds.length;
    return (
      <section aria-label={`Week ${week} plan ready`} className={shell}>
        {kicker}
        <h2 className={`mt-1.5 font-display font-bold leading-tight tracking-[-0.02em] ${big ? "text-2xl" : "text-[21px]"}`}>
          Week {week} plan is ready
        </h2>
        <p className="mt-1.5 text-sm coach-sub">
          {n ? `${n} change${n === 1 ? "" : "s"} from last week.` : "No changes needed this week."} {plan.summary}
        </p>
        {big && plan.chips.length ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {plan.chips.map((c) => (
              <span key={c} className="coach-chip px-2 py-1 text-xs font-bold">
                {c}
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-3 flex gap-2">
          <Link href="/workout/review" className="btn-on-dark text-[15px]">
            See changes
          </Link>
          {big && n ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const r = await applyProposal(plan.id, plan.itemIds, false, plan.dayIds);
                  return r.ok ? { ok: true, state: "approved" } : { ok: false, error: r.error };
                })
              }
              className="btn-ghost-on-dark text-sm"
            >
              {pending ? "Approving…" : "Approve all"}
            </button>
          ) : null}
        </div>
        {errorLine}
      </section>
    );
  }

  if (mode === "manual" && !pending) {
    return (
      <section aria-label={`Week ${week} plan`} className="glass flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-ink">
            {failed ? `Your coach couldn't build Week ${week} by itself` : `No coach plan for Week ${week} yet`}
          </p>
          <p className="text-xs text-muted">
            {failed ? "Your usual plan is still there. Try again — it takes about a minute." : "Your coach looks at last week and adjusts this one. You approve it."}
          </p>
          {error ? (
            <p role="alert" className="mt-1 text-xs font-semibold text-ember-text">
              {error}
            </p>
          ) : null}
        </div>
        <button type="button" onClick={() => run(buildMyWeekPlan)} className="btn-primary shrink-0 px-3 text-[13px]">
          {failed ? "Try again" : "Get my plan"}
        </button>
      </section>
    );
  }

  // auto / building / manual while running
  return (
    <section aria-label={`Building Week ${week} plan`} aria-live="polite" className={shell}>
      {kicker}
      <h2 className="mt-1.5 font-display text-[21px] font-bold leading-tight tracking-[-0.02em]">
        {error ? `Couldn't build your Week ${week} plan` : `Building your Week ${week} plan…`}
      </h2>
      <p className="mt-1.5 text-sm coach-sub">
        {error
          ? "Your usual plan is still there. Try again, or train as normal."
          : "Your coach is reading last week's sets, notes and Watch workouts. About a minute — you can leave this screen."}
      </p>
      {error ? (
        <button type="button" disabled={pending} onClick={() => run(buildMyWeekPlan)} className="btn-on-dark mt-3 text-[15px]">
          {pending ? "Trying…" : "Try again"}
        </button>
      ) : null}
      {errorLine}
    </section>
  );
}
