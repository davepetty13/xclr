"use client";

import {
  BMI_RANGES,
  bmiBarPercent,
  bmiEncouragement,
  computeBmi,
  type BmiBand,
} from "@/lib/bmi";

const BAND_BG: Record<BmiBand, string> = {
  underweight: "bg-bmi-under",
  healthy: "bg-bmi-healthy",
  overweight: "bg-bmi-over",
  obese: "bg-bmi-obese",
};

// Label anchoring so a marker near either end never spills off the card.
function anchorClass(pct: number): string {
  if (pct < 15) return "left-0 text-left";
  if (pct > 85) return "right-0 text-right";
  return "left-1/2 -translate-x-1/2 text-center";
}

function Marker({
  pct,
  label,
  tone,
  row,
}: {
  pct: number;
  label: string;
  tone: "ink" | "green";
  row: 0 | 1;
}) {
  return (
    <div className="absolute top-0 h-full" style={{ left: `${pct}%` }}>
      <span
        aria-hidden="true"
        className={`absolute left-0 top-0 w-0.5 -translate-x-1/2 ${tone === "ink" ? "bg-ink" : "bg-green"} ${
          row === 0 ? "h-2.5" : "h-[26px]"
        }`}
      />
      <span
        className={`absolute whitespace-nowrap text-[11px] font-bold ${row === 0 ? "top-3" : "top-7"} ${
          tone === "ink" ? "text-ink" : "text-green"
        } ${anchorClass(pct)}`}
      >
        {label}
      </span>
    </div>
  );
}

// Signup snapshot: BMI now and at the goal weight on a calm 4-range bar, an
// encouraging line from the user's own numbers, and the "rough guide" note.
// BMI is computed here and never stored (Master Spec §7).
export function BmiSnapshot({
  heightCm,
  currentKg,
  goalKg,
  unit,
}: {
  heightCm: number;
  currentKg: number;
  goalKg: number;
  unit: "kg" | "lbs";
}) {
  const now = computeBmi(currentKg, heightCm);
  const goal = computeBmi(goalKg, heightCm);
  const ok = now > 0 && goal > 0;
  const nowPct = bmiBarPercent(now);
  const goalPct = bmiBarPercent(goal);
  const same = Math.abs(now - goal) < 0.05;
  const close = !same && Math.abs(nowPct - goalPct) < 22;
  const words = ok ? bmiEncouragement({ nowBmi: now, goalBmi: goal, currentKg, goalKg, unit }) : null;

  return (
    <>
      <section aria-label="Your BMI" className="glass flex flex-col gap-3 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <p className="text-xs text-muted">Your BMI</p>
            <p className="tnum font-display text-[40px] font-bold leading-none text-ink">
              {ok ? now.toFixed(1) : "—"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">At your goal</p>
            <p className="tnum font-display text-[26px] font-bold text-green">{ok ? goal.toFixed(1) : "—"}</p>
          </div>
        </div>

        <div
          role="img"
          aria-label={
            ok
              ? `BMI ranges. Now ${now.toFixed(1)}, goal ${goal.toFixed(1)}. Under below 18.5, healthy 18.5 to 24.9, over 25 to 29.9, obese 30 and up.`
              : "BMI ranges"
          }
          className="flex flex-col gap-2"
        >
          <div aria-hidden="true" className="flex h-3.5 overflow-hidden rounded-[7px]">
            {BMI_RANGES.map((r) => (
              <span key={r.band} className={BAND_BG[r.band]} style={{ flex: r.span }} />
            ))}
          </div>
          {ok ? (
            <div aria-hidden="true" className={`relative ${close ? "h-[46px]" : "h-[30px]"}`}>
              {same ? (
                <Marker pct={nowPct} label={`Now · Goal ${now.toFixed(1)}`} tone="green" row={0} />
              ) : (
                <>
                  <Marker pct={nowPct} label={`Now ${now.toFixed(1)}`} tone="ink" row={0} />
                  <Marker pct={goalPct} label={`Goal ${goal.toFixed(1)}`} tone="green" row={close ? 1 : 0} />
                </>
              )}
            </div>
          ) : null}
          <div aria-hidden="true" className="grid grid-cols-4 gap-1 text-center text-[11px] leading-snug text-muted">
            {BMI_RANGES.map((r) => (
              <div key={r.band}>
                <strong className="text-ink">{r.label}</strong>
                <br />
                {r.range}
              </div>
            ))}
          </div>
        </div>
      </section>

      {words ? (
        <p className="rounded-tile bg-green-soft px-3.5 py-3 text-sm leading-relaxed text-ink">
          <strong>{words.headline}</strong> {words.detail}
        </p>
      ) : null}
      <p className="px-1 text-xs leading-snug text-muted">
        BMI is a rough guide and doesn&apos;t know muscle from fat — if you lift, your coach looks at your
        progress, not just this number.
      </p>
    </>
  );
}
