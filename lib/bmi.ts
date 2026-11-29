import { kgToLbs } from "@/lib/units";

// BMI is COMPUTED and shown once at signup as a single data point with a caveat
// (Master Spec §7, §11). It is never stored — height + weight live in their own
// columns/tables and BMI is derived at render time only.
export function computeBmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  if (!Number.isFinite(m) || m <= 0) return 0;
  return weightKg / (m * m);
}

export type BmiBand = "underweight" | "healthy" | "overweight" | "obese";

export function bmiBand(bmi: number): BmiBand {
  if (bmi < 18.5) return "underweight";
  if (bmi < 25) return "healthy";
  if (bmi < 30) return "overweight";
  return "obese";
}

export const BMI_BAND_LABEL: Record<BmiBand, string> = {
  underweight: "Underweight range",
  healthy: "Healthy range",
  overweight: "Overweight range",
  obese: "Obese range",
};

// ---- Signup snapshot (range bar + an encouraging line) ----

// The range bar spans BMI 0–40, split like the mock: under 18.5, healthy
// 18.5–24.9, over 25–29.9, obese 30+.
export const BMI_BAR_MAX = 40;
export const BMI_RANGES: { band: BmiBand; label: string; range: string; span: number }[] = [
  { band: "underweight", label: "Under", range: "below 18.5", span: 18.5 },
  { band: "healthy", label: "Healthy", range: "18.5–24.9", span: 6.5 },
  { band: "overweight", label: "Over", range: "25–29.9", span: 5 },
  { band: "obese", label: "Obese", range: "30+", span: 10 },
];

// Where a BMI sits on the bar, as a % (kept off the very edges).
export function bmiBarPercent(bmi: number): number {
  const pct = (bmi / BMI_BAR_MAX) * 100;
  return Math.min(97, Math.max(3, Number.isFinite(pct) ? pct : 0));
}

// How far a BMI is from the healthy range (0 = inside it).
function distanceFromHealthy(bmi: number): number {
  if (bmi < 18.5) return 18.5 - bmi;
  if (bmi >= 25) return bmi - 24.9;
  return 0;
}

// Plain, calm words computed from the user's own numbers — never alarming, and
// no time estimate (the app has no pace model to base one on).
export function bmiEncouragement(input: {
  nowBmi: number;
  goalBmi: number;
  currentKg: number;
  goalKg: number;
  unit: "kg" | "lbs";
}): { headline: string; detail: string } {
  const nowHealthy = bmiBand(input.nowBmi) === "healthy";
  const goalHealthy = bmiBand(input.goalBmi) === "healthy";
  let headline: string;
  if (nowHealthy && goalHealthy) headline = "You're in the healthy range, and your goal keeps you there.";
  else if (goalHealthy) headline = "Your goal puts you in the healthy range.";
  else if (distanceFromHealthy(input.goalBmi) < distanceFromHealthy(input.nowBmi))
    headline = "Your goal moves you closer to the healthy range.";
  else headline = "Your coach builds your plan around your goal, one week at a time.";

  const diffKg = Math.abs(input.currentKg - input.goalKg);
  let detail: string;
  if (diffKg < 0.5) detail = "You're right at your goal weight — now it's about keeping it. You've got this.";
  else {
    const n = Math.max(1, Math.round(input.unit === "lbs" ? kgToLbs(diffKg) : diffKg));
    detail = `About ${n} ${input.unit} to go. You've got this.`;
  }
  return { headline, detail };
}
