"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { WizardShell } from "./wizard-shell";
import {
  AutoGrowTextarea,
  CheckCard,
  CheckTiles,
  Chip,
  ChoiceGrid,
  FieldLabel,
  InfoNote,
  MainBadge,
  OptionCard,
  Segmented,
  Stepper,
  TextField,
  makeMainClass,
} from "./controls";
import { BmiSnapshot } from "./bmi-snapshot";
import { cmToFtIn, ftInToCm, lbsToKg } from "@/lib/units";
import type { OnboardingPayload } from "@/lib/onboarding";
import { submitOnboarding } from "@/app/onboarding/actions";
import {
  EQUIPMENT,
  EVERYDAY_ACTIVITY,
  PREFERRED_TIMES,
  PRIMARY_GOALS,
  SEX_OPTIONS,
  SESSION_MINUTE_OPTIONS,
  SPORTS,
  TRAINING_EXPERIENCE,
  WEEKDAYS,
} from "@/lib/onboarding-options";

const TOTAL = 9;

type Draft = {
  display_name: string;
  sex: string | null;
  birthdate: string;
  height_cm: string; // canonical value, always cm
  height_unit: "cm" | "ftin"; // input mode only — not stored
  height_ft: string;
  height_in: string;
  weight_unit: "kg" | "lbs";
  current_weight: string;
  goal_weight: string;
  primary_goal: string | null; // the MAIN goal
  goals: string[]; // every goal picked, in the order picked
  sports: string[];
  training_days_per_week: number;
  session_minutes: number;
  preferred_days: string[];
  preferred_time: string | null;
  training_experience: string;
  equipment: string[];
  health_consent: boolean;
  medical_conditions: { condition: string; notes: string }[];
};

export function OnboardingWizard({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Draft>({
    display_name: initialName ?? "",
    sex: null,
    birthdate: "",
    height_cm: "",
    height_unit: "cm",
    height_ft: "",
    height_in: "",
    weight_unit: "kg",
    current_weight: "",
    goal_weight: "",
    primary_goal: null,
    goals: [],
    sports: [],
    training_days_per_week: 4,
    session_minutes: 60,
    preferred_days: [],
    preferred_time: null,
    training_experience: "intermediate",
    equipment: [],
    health_consent: false,
    medical_conditions: [],
  });

  const update = (patch: Partial<Draft>) => {
    setError(null);
    setData((d) => ({ ...d, ...patch }));
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };
  const next = () => {
    setError(null);
    setStep((s) => Math.min(TOTAL - 1, s + 1));
  };

  const toggle = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  // Accept a comma as the decimal mark (some phone keyboards type "175,5").
  const num = (v: string) => Number(String(v).trim().replace(",", "."));
  // The cm box also understands feet typed by habit: 5'9, 5 ft 9, 5ft9in.
  const feetInCm = (v: string): number | null => {
    const m = String(v)
      .trim()
      .match(/^([3-8])\s*(?:'|’|ft|feet|foot)\s*(\d{1,2}(?:[.,]\d+)?)?\s*(?:"|”|''|in|inch|inches)?$/i);
    if (!m) return null;
    return Math.round(ftInToCm(Number(m[1]), Number((m[2] ?? "0").replace(",", "."))) * 10) / 10;
  };
  const typedFeetCm = data.height_unit === "cm" ? feetInCm(data.height_cm) : null;
  const heightNum = typedFeetCm ?? num(data.height_cm);
  const currentNum = num(data.current_weight);
  const unitSuffix = data.weight_unit;

  async function finish(overrides: Partial<Draft> = {}) {
    setBusy(true);
    setError(null);
    const data2: Draft = { ...data, ...overrides };
    const payload: OnboardingPayload = {
      display_name: data2.display_name.trim(),
      sex: data2.sex,
      birthdate: data2.birthdate || null,
      height_cm: heightNum,
      weight_unit: data2.weight_unit,
      current_weight: currentNum,
      goal_weight: num(data2.goal_weight),
      primary_goal: data2.primary_goal ?? "",
      goals: data2.goals,
      sports: data2.sports,
      training_days_per_week: data2.training_days_per_week,
      session_minutes: data2.session_minutes,
      preferred_days: data2.preferred_days,
      preferred_time: data2.preferred_time,
      training_experience: data2.training_experience,
      equipment: data2.equipment,
      health_consent: data2.health_consent,
      // Only forward medical rows when consent is on (privacy + Spec §11).
      medical_conditions: data2.health_consent ? data2.medical_conditions : [],
    };
    const result = await submitOnboarding(payload);
    if (result.ok) {
      router.replace("/");
      router.refresh();
    } else {
      setError(result.error);
      setBusy(false);
    }
  }

  // ---- Step 0: name ----
  if (step === 0) {
    const ok = data.display_name.trim().length > 0;
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="What should I call you?"
        subtitle="This is how your coach will greet you."
        onNext={next}
        nextDisabled={!ok}
      >
        <div>
          <FieldLabel>Name</FieldLabel>
          <TextField
            value={data.display_name}
            onChange={(v) => update({ display_name: v })}
            placeholder="Your name"
            autoFocus
            ariaLabel="Name"
          />
        </div>
      </WizardShell>
    );
  }

  // ---- Step 1: height (+ optional sex / birthdate) ----
  if (step === 1) {
    const ok = Number.isFinite(heightNum) && heightNum >= 80 && heightNum <= 260;
    const round1 = (n: number) => Math.round(n * 10) / 10;

    // height_cm is always the canonical stored value; ft/in is display-only.
    const switchHeightUnit = (unit: "cm" | "ftin") => {
      if (unit === data.height_unit) return;
      if (unit === "ftin") {
        const cm = num(data.height_cm);
        if (Number.isFinite(cm) && cm > 0) {
          const { feet, inches } = cmToFtIn(cm);
          let ft = feet;
          let inch = round1(inches);
          if (inch >= 12) {
            ft += 1;
            inch = 0;
          }
          update({ height_unit: unit, height_ft: String(ft), height_in: String(inch) });
        } else {
          update({ height_unit: unit });
        }
      } else {
        // ftin -> cm: height_cm is already maintained, nothing to convert.
        update({ height_unit: unit });
      }
    };

    const cmFromFtIn = (ftStr: string, inStr: string): string => {
      if (!ftStr && !inStr) return "";
      const ft = num(ftStr);
      const inch = num(inStr);
      if (!Number.isFinite(ft) || !Number.isFinite(inch)) return data.height_cm;
      return String(round1(ftInToCm(ft || 0, inch || 0)));
    };
    const setFeet = (v: string) =>
      update({ height_ft: v, height_cm: cmFromFtIn(v, data.height_in) });
    const setInches = (v: string) =>
      update({ height_in: v, height_cm: cmFromFtIn(data.height_ft, v) });

    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="A little about your body"
        subtitle="Height helps set your targets. Sex and birthdate are optional — they only sharpen estimates."
        onBack={back}
        onNext={next}
        nextDisabled={!ok}
      >
        <div>
          <FieldLabel>Height</FieldLabel>
          <div className="space-y-3">
            <Segmented
              options={[
                { value: "cm", label: "cm" },
                { value: "ftin", label: "ft / in" },
              ]}
              value={data.height_unit}
              onChange={switchHeightUnit}
            />
            {data.height_unit === "cm" ? (
              <TextField
                value={data.height_cm}
                onChange={(v) => update({ height_cm: v })}
                placeholder="170"
                inputMode="decimal"
                suffix="cm"
                autoFocus
                ariaLabel="Height in centimeters"
              />
            ) : (
              <div className="flex gap-3">
                <div className="flex-1">
                  <TextField
                    value={data.height_ft}
                    onChange={setFeet}
                    placeholder="5"
                    inputMode="numeric"
                    suffix="ft"
                    autoFocus
                    ariaLabel="Height, feet"
                  />
                </div>
                <div className="flex-1">
                  <TextField
                    value={data.height_in}
                    onChange={setInches}
                    placeholder="7"
                    inputMode="decimal"
                    suffix="in"
                    ariaLabel="Height, inches"
                  />
                </div>
              </div>
            )}
            {typedFeetCm != null && ok ? (
              <p className="text-sm font-semibold text-green">That&apos;s {typedFeetCm} cm.</p>
            ) : null}
            {data.height_cm.trim() !== "" && !ok ? (
              <p role="alert" className="text-sm font-semibold text-ember-text">
                {data.height_unit === "cm" && heightNum >= 3 && heightNum <= 8.5
                  ? "That looks like feet. Tap “ft / in” above, or type your height in cm (for example 175)."
                  : data.height_unit === "cm"
                    ? "Type your height in cm, between 80 and 260 (for example 170)."
                    : "Check your height: feet and inches, for example 5 ft 9 in."}
              </p>
            ) : null}
          </div>
        </div>
        <div>
          <FieldLabel>Sex (optional)</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {SEX_OPTIONS.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                selected={data.sex === o.value}
                onClick={() =>
                  update({ sex: data.sex === o.value ? null : o.value })
                }
              />
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Birthdate (optional)</FieldLabel>
          <TextField
            value={data.birthdate}
            onChange={(v) => update({ birthdate: v })}
            type="date"
            ariaLabel="Birthdate"
          />
        </div>
      </WizardShell>
    );
  }

  // ---- Step 2: current & goal weight ----
  if (step === 2) {
    const cur = num(data.current_weight);
    const goal = num(data.goal_weight);
    const ok =
      Number.isFinite(cur) && cur > 0 && Number.isFinite(goal) && goal > 0;
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="Your weight, now and goal"
        subtitle="We store everything in kg and just change how it's shown."
        onBack={back}
        onNext={next}
        nextDisabled={!ok}
      >
        <div>
          <FieldLabel>Units</FieldLabel>
          <Segmented
            options={[
              { value: "kg", label: "kg" },
              { value: "lbs", label: "lbs" },
            ]}
            value={data.weight_unit}
            onChange={(v) => update({ weight_unit: v })}
          />
        </div>
        <div>
          <FieldLabel>Current weight</FieldLabel>
          <TextField
            value={data.current_weight}
            onChange={(v) => update({ current_weight: v })}
            placeholder={data.weight_unit === "kg" ? "71.5" : "158"}
            inputMode="decimal"
            suffix={unitSuffix}
            autoFocus
            ariaLabel="Current weight"
          />
        </div>
        <div>
          <FieldLabel>Goal weight</FieldLabel>
          <TextField
            value={data.goal_weight}
            onChange={(v) => update({ goal_weight: v })}
            placeholder={data.weight_unit === "kg" ? "68" : "150"}
            inputMode="decimal"
            suffix={unitSuffix}
            ariaLabel="Goal weight"
          />
        </div>
      </WizardShell>
    );
  }

  // ---- Step 3: BMI snapshot (now vs goal, calm ranges) ----
  if (step === 3) {
    const toKg = (v: number) => (data.weight_unit === "lbs" ? lbsToKg(v) : v);
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="Where you are, where you're headed"
        subtitle="A quick snapshot — your coach handles the rest."
        onBack={back}
        onNext={next}
      >
        <BmiSnapshot
          heightCm={heightNum}
          currentKg={toKg(currentNum)}
          goalKg={toKg(num(data.goal_weight))}
          unit={data.weight_unit}
        />
      </WizardShell>
    );
  }

  // ---- Step 4: goals (pick several, one is MAIN) ----
  if (step === 4) {
    // First picked becomes main; you can't untick the last one; unticking the
    // main moves MAIN to the next picked goal.
    const toggleGoal = (g: string) => {
      if (data.goals.includes(g)) {
        if (data.goals.length === 1) return;
        const goals = data.goals.filter((x) => x !== g);
        update({ goals, primary_goal: data.primary_goal === g ? goals[0] : data.primary_goal });
      } else {
        const goals = [...data.goals, g];
        update({ goals, primary_goal: data.primary_goal ?? g });
      }
    };
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="What are you here for?"
        subtitle="Pick all that apply. Your main goal sets your calories."
        onBack={back}
        onNext={next}
        nextDisabled={!data.primary_goal}
      >
        <div className="space-y-2">
          {PRIMARY_GOALS.map((o) => {
            const on = data.goals.includes(o.value);
            const main = data.primary_goal === o.value;
            return (
              <CheckCard
                key={o.value}
                label={o.label}
                hint={o.hint}
                selected={on}
                onToggle={() => toggleGoal(o.value)}
                trailing={
                  main ? (
                    <MainBadge />
                  ) : on ? (
                    <button
                      type="button"
                      onClick={() => update({ primary_goal: o.value })}
                      aria-label={`Make ${o.label} your main goal`}
                      className={makeMainClass}
                    >
                      Make main
                    </button>
                  ) : null
                }
              />
            );
          })}
        </div>
      </WizardShell>
    );
  }

  // ---- Step 5: sports + everyday activity (optional) ----
  if (step === 5) {
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="Any sports or activity in the mix?"
        subtitle="Your coach plans around these so you don't overdo it."
        onBack={back}
        onNext={next}
        onSkip={() => {
          update({ sports: [] });
          next();
        }}
      >
        <div>
          <FieldLabel>Sports</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {SPORTS.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                selected={data.sports.includes(o.value)}
                onClick={() => update({ sports: toggle(data.sports, o.value) })}
              />
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Everyday activity</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {EVERYDAY_ACTIVITY.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                selected={data.sports.includes(o.value)}
                onClick={() => update({ sports: toggle(data.sports, o.value) })}
              />
            ))}
          </div>
        </div>
        <InfoNote>
          Physical work counts as training load — on heavy work days the coach keeps your gym sessions lighter.
        </InfoNote>
      </WizardShell>
    );
  }

  // ---- Step 6: availability ----
  if (step === 6) {
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="When can you train?"
        subtitle="Days, session length and the time that usually works."
        onBack={back}
        onNext={next}
      >
        <div>
          <FieldLabel>Training days per week</FieldLabel>
          <Stepper
            value={data.training_days_per_week}
            onChange={(v) => update({ training_days_per_week: v })}
            min={1}
            max={7}
            suffix="days"
            label="training days"
          />
        </div>
        <div>
          <FieldLabel>Typical session length</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {SESSION_MINUTE_OPTIONS.map((m) => (
              <Chip
                key={m}
                label={`${m} min`}
                selected={data.session_minutes === m}
                onClick={() => update({ session_minutes: m })}
              />
            ))}
          </div>
        </div>
        <div>
          <FieldLabel>Usual time (optional)</FieldLabel>
          <ChoiceGrid
            label="Usual time"
            options={PREFERRED_TIMES}
            value={data.preferred_time}
            onChange={(v) => update({ preferred_time: v })}
          />
          <p className="mt-2 px-1 text-xs text-muted">Afternoon is about 1–5 PM.</p>
        </div>
        <div>
          <FieldLabel>Preferred days (optional)</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((o) => (
              <Chip
                key={o.value}
                label={o.label}
                selected={data.preferred_days.includes(o.value)}
                onClick={() =>
                  update({ preferred_days: toggle(data.preferred_days, o.value) })
                }
              />
            ))}
          </div>
        </div>
      </WizardShell>
    );
  }

  // ---- Step 7: equipment (pick several) & experience ----
  if (step === 7) {
    // "Bodyweight only" can't sit with gear: picking it clears the rest, and
    // picking gear clears it.
    const toggleEquipment = (v: string) => {
      if (data.equipment.includes(v)) {
        update({ equipment: data.equipment.filter((e) => e !== v) });
      } else if (v === "bodyweight_only") {
        update({ equipment: ["bodyweight_only"] });
      } else {
        update({ equipment: [...data.equipment.filter((e) => e !== "bodyweight_only"), v] });
      }
    };
    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="What can you train with?"
        subtitle="Pick everything you have access to. Your program only uses these."
        onBack={back}
        onNext={next}
        nextDisabled={data.equipment.length === 0}
      >
        <CheckTiles
          label="Equipment"
          options={EQUIPMENT}
          values={data.equipment}
          onToggle={toggleEquipment}
        />
        {data.equipment.length === 0 ? (
          <p className="px-1 text-xs text-muted">Pick at least one — “Bodyweight only” is fine.</p>
        ) : null}
        <div>
          <FieldLabel>Experience</FieldLabel>
          <div className="space-y-2.5">
            {TRAINING_EXPERIENCE.map((o) => (
              <OptionCard
                key={o.value}
                label={o.label}
                hint={o.hint}
                selected={data.training_experience === o.value}
                onClick={() => update({ training_experience: o.value })}
              />
            ))}
          </div>
        </div>
      </WizardShell>
    );
  }

  // ---- Step 8 (last): medical (consent-gated) → finish ----
  {
    const addCondition = () =>
      update({
        medical_conditions: [
          ...data.medical_conditions,
          { condition: "", notes: "" },
        ],
      });
    const setCondition = (i: number, patch: Partial<{ condition: string; notes: string }>) =>
      update({
        medical_conditions: data.medical_conditions.map((c, idx) =>
          idx === i ? { ...c, ...patch } : c
        ),
      });
    const removeCondition = (i: number) =>
      update({
        medical_conditions: data.medical_conditions.filter((_, idx) => idx !== i),
      });

    return (
      <WizardShell
        step={step}
        total={TOTAL}
        title="Anything I should train around?"
        subtitle="Only if you want to share. This is private, optional, and used only to keep your program safe — never to diagnose."
        onBack={back}
        onNext={() => void finish()}
        nextLabel="Finish setup"
        busy={busy}
        error={error}
        onSkip={() => {
          update({ health_consent: false, medical_conditions: [] });
          void finish({ health_consent: false, medical_conditions: [] });
        }}
      >
        <label className="glass flex items-start gap-3 p-4">
          <input
            type="checkbox"
            checked={data.health_consent}
            onChange={(e) =>
              update({
                health_consent: e.target.checked,
                medical_conditions: e.target.checked
                  ? data.medical_conditions
                  : [],
              })
            }
            className="mt-0.5 h-5 w-5 shrink-0 accent-green"
          />
          <span className="text-sm font-medium text-ink">
            I consent to storing the health notes I add below so my coach can
            account for them. I can remove them anytime.
          </span>
        </label>

        {data.health_consent ? (
          <div className="space-y-3">
            {data.medical_conditions.map((c, i) => (
              <div key={i} className="glass space-y-2 p-3">
                <AutoGrowTextarea
                  value={c.condition}
                  onChange={(v) => setCondition(i, { condition: v })}
                  placeholder="e.g. wrist issue"
                  ariaLabel={`Condition ${i + 1}`}
                />
                <AutoGrowTextarea
                  value={c.notes}
                  onChange={(v) => setCondition(i, { notes: v })}
                  placeholder="Notes (optional) — e.g. avoid heavy pressing"
                  ariaLabel={`Condition ${i + 1} notes`}
                />
                <button
                  type="button"
                  onClick={() => removeCondition(i)}
                  className="min-h-[44px] text-sm font-semibold text-muted transition-opacity hover:opacity-80"
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addCondition}
              className="btn-secondary w-full text-sm"
            >
              + Add a condition
            </button>
          </div>
        ) : null}
      </WizardShell>
    );
  }
}
