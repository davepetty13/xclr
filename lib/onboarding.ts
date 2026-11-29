// Shared onboarding types + helpers used by both the server (page guard, action)
// and the client wizard.

import {
  EQUIPMENT_VALUES,
  MAX_GOALS,
  MAX_SPORTS,
  PRIMARY_GOAL_VALUES,
  SPORT_VALUES,
} from "@/lib/onboarding-options";

// The onboarding-complete signal. We intentionally do NOT add an `onboarded_at`
// column — that would be schema drift beyond Master Spec §7. Onboarding writes
// the whole profile atomically at the end, and `height_cm` is required with no
// default, so a non-null height cleanly means "onboarding finished."
export function isOnboarded(
  profile: { height_cm?: number | null } | null | undefined
): boolean {
  return profile?.height_cm != null;
}

// Default coach persona seeded on completion — verbatim shape from Doc 02 §2a.
// Stored in profiles.coach_persona (jsonb); the prompt (Session D) reads it.
export const DEFAULT_COACH_PERSONA = {
  coach_name: "Xclr",
  tone: "motivational",
  sass_level: 2,
  emoji: true,
  language_notes: "English with Filipino food fluency",
  focus: ["protein", "consistency", "don't chase the scale"],
};

// Payload sent from the client wizard to the submitOnboarding server action.
// Weights are in the user's chosen unit; the action converts to kg before write.
export type OnboardingPayload = {
  display_name: string;
  sex: string | null;
  birthdate: string | null; // "yyyy-mm-dd" or null
  height_cm: number;
  weight_unit: "kg" | "lbs";
  current_weight: number;
  goal_weight: number;
  primary_goal: string; // the MAIN goal (drives calories/targets)
  goals: string[]; // every goal picked, main included
  sports: string[]; // sports + everyday activity
  training_days_per_week: number;
  session_minutes: number;
  preferred_days: string[];
  preferred_time: string | null;
  training_experience: string;
  equipment: string[]; // what they can train with (equipment_access is derived)
  health_consent: boolean;
  medical_conditions: { condition: string; notes: string }[];
};

export type OnboardingResult = { ok: true } | { ok: false; error: string };

// ---- validation for the multi-select fields (server-side, never trust input) ----

// Allowed values only, no repeats, at most `max`, order kept.
function cleanList(raw: unknown, allowed: readonly string[], max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw.slice(0, 50)) {
    if (typeof v !== "string" || !allowed.includes(v) || out.includes(v)) continue;
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

// Goals: allowed goal keys, main goal always present and first.
// Returns null when the main goal itself isn't valid.
export function cleanGoals(primary: unknown, goals: unknown): string[] | null {
  if (typeof primary !== "string" || !PRIMARY_GOAL_VALUES.includes(primary)) return null;
  const rest = cleanList(goals, PRIMARY_GOAL_VALUES, MAX_GOALS).filter((g) => g !== primary);
  return [primary, ...rest].slice(0, MAX_GOALS);
}

// Sports + everyday activity (same column).
export function cleanSports(raw: unknown): string[] {
  return cleanList(raw, SPORT_VALUES, MAX_SPORTS);
}

// Equipment: allowed keys; "bodyweight_only" is dropped when anything else is
// picked. Empty means nothing valid was picked.
export function cleanEquipment(raw: unknown): string[] {
  const list = cleanList(raw, EQUIPMENT_VALUES, EQUIPMENT_VALUES.length);
  return list.length > 1 ? list.filter((e) => e !== "bodyweight_only") : list;
}

// Keeps the legacy single profiles.equipment_access in step with the list:
// a commercial gym wins; any other gear = home_basic; nothing = bodyweight_only.
export function equipmentAccessFor(equipment: readonly string[]): "commercial_gym" | "home_basic" | "bodyweight_only" {
  if (equipment.includes("commercial_gym")) return "commercial_gym";
  const gear = equipment.filter((e) => e !== "bodyweight_only" && e !== "outdoor_space");
  return gear.length ? "home_basic" : "bodyweight_only";
}

// Reading old rows: the list if set, otherwise a best guess from equipment_access
// (same mapping as the 011 backfill).
export function equipmentFromProfile(equipment: unknown, access: unknown): string[] {
  const list = cleanEquipment(equipment);
  if (list.length) return list;
  if (access === "home_basic") return ["dumbbells", "resistance_bands"];
  if (access === "bodyweight_only") return ["bodyweight_only"];
  return ["commercial_gym"];
}

// Reading old rows: goals if set, otherwise just the main goal.
export function goalsFromProfile(primary: unknown, goals: unknown): string[] {
  return cleanGoals(primary, goals) ?? ["general_health"];
}
