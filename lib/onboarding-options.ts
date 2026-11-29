// Single source of truth for every onboarding option set. Imported by both the
// wizard (to render) and the server action (to validate) so the allowed values
// can never drift apart. Values mirror the enums documented in Master Spec §7
// and Doc 02 §1.

export const SEX_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
] as const;

export const PRIMARY_GOALS = [
  { value: "lose_fat", label: "Lose fat", hint: "Steady, keep your strength" },
  { value: "build_muscle", label: "Build muscle", hint: "Get stronger, add size" },
  { value: "endurance", label: "Endurance", hint: "Run, ride or play for longer" },
  { value: "general_health", label: "General health", hint: "Feel better, move more" },
  { value: "maintain", label: "Maintain", hint: "Keep where you are" },
] as const;

// profiles.goals holds every goal the user picked (main one included);
// profiles.primary_goal stays the MAIN goal and alone drives calories/targets.
export const MAX_GOALS = PRIMARY_GOALS.length;

export const SPORTS = [
  { value: "lifting", label: "Lifting" },
  { value: "running", label: "Running" },
  { value: "cycling", label: "Cycling" },
  { value: "swimming", label: "Swimming" },
  { value: "basketball", label: "Basketball" },
  { value: "volleyball", label: "Volleyball" },
  { value: "badminton", label: "Badminton" },
  { value: "boxing_muay_thai", label: "Boxing / Muay Thai" },
  { value: "football", label: "Football" },
  { value: "tennis", label: "Tennis" },
  { value: "golf", label: "Golf" },
  { value: "hiking", label: "Hiking" },
  { value: "yoga", label: "Yoga" },
  { value: "dance_zumba", label: "Dance / Zumba" },
  { value: "martial_arts", label: "Martial Arts" },
] as const;

// Everyday activity — stored in the same profiles.sports array as the sports.
// The program builder reads these as load (physical_work), daily movement
// (on_feet) or a need for home-friendly sessions (home_workout).
export const EVERYDAY_ACTIVITY = [
  { value: "home_workout", label: "Home workouts" },
  { value: "physical_work", label: "Physical work (construction, lifting)" },
  { value: "on_feet", label: "On my feet all day" },
] as const;

export const ALL_ACTIVITY = [...SPORTS, ...EVERYDAY_ACTIVITY] as const;
export const EVERYDAY_VALUES: readonly string[] = EVERYDAY_ACTIVITY.map((o) => o.value);
export const MAX_SPORTS = SPORTS.length + EVERYDAY_ACTIVITY.length;

export const SESSION_MINUTE_OPTIONS = [30, 45, 60, 75, 90] as const;

export const WEEKDAYS = [
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
  { value: "thu", label: "Thu" },
  { value: "fri", label: "Fri" },
  { value: "sat", label: "Sat" },
  { value: "sun", label: "Sun" },
] as const;

// Shown as a 3-column grid. Tapping the picked one again clears it (= any time).
export const PREFERRED_TIMES = [
  { value: "early_morning", label: "Early morning" },
  { value: "morning", label: "Morning" },
  { value: "lunch", label: "Lunch" },
  { value: "afternoon", label: "Afternoon" }, // about 1–5 PM
  { value: "evening", label: "Evening" },
  { value: "late_night", label: "Late night" },
] as const;
// "flexible" is an older value some profiles still hold — still accepted.
const LEGACY_PREFERRED_TIMES = ["flexible"] as const;

export const TRAINING_EXPERIENCE = [
  { value: "beginner", label: "Beginner", hint: "New-ish to structured training" },
  { value: "intermediate", label: "Intermediate", hint: "Comfortable with the basics" },
  { value: "advanced", label: "Advanced", hint: "Years under the bar" },
] as const;

// Legacy single value (profiles.equipment_access). Kept in sync from the
// multi-select below by equipmentAccessFor() in lib/onboarding.ts.
export const EQUIPMENT_ACCESS = [
  { value: "commercial_gym", label: "Commercial gym", hint: "Full machines + free weights" },
  { value: "home_basic", label: "Home (basic)", hint: "Dumbbells, bands, the essentials" },
  { value: "bodyweight_only", label: "Bodyweight only", hint: "No equipment" },
] as const;

// What the user can train with (profiles.equipment, pick several).
// "bodyweight_only" can't be combined with anything else.
export const EQUIPMENT = [
  { value: "commercial_gym", label: "Commercial gym" },
  { value: "kettlebell", label: "Kettlebell" },
  { value: "dumbbells", label: "Dumbbells" },
  { value: "resistance_bands", label: "Resistance bands" },
  { value: "pullup_bar", label: "Pull-up bar" },
  { value: "bench", label: "Bench / sturdy chair" },
  { value: "barbell", label: "Barbell & plates" },
  { value: "bodyweight_only", label: "Bodyweight only" },
  { value: "cardio_machine", label: "Cardio machine" },
  { value: "outdoor_space", label: "Outdoor space" },
] as const;

// Value-only arrays for server-side validation (membership checks).
export const SEX_VALUES: readonly string[] = SEX_OPTIONS.map((o) => o.value);
export const PRIMARY_GOAL_VALUES: readonly string[] = PRIMARY_GOALS.map((o) => o.value);
export const SPORT_VALUES: readonly string[] = ALL_ACTIVITY.map((o) => o.value);
export const WEEKDAY_VALUES: readonly string[] = WEEKDAYS.map((o) => o.value);
export const PREFERRED_TIME_VALUES: readonly string[] = [
  ...PREFERRED_TIMES.map((o) => o.value),
  ...LEGACY_PREFERRED_TIMES,
];
export const TRAINING_EXPERIENCE_VALUES: readonly string[] = TRAINING_EXPERIENCE.map((o) => o.value);
export const EQUIPMENT_ACCESS_VALUES: readonly string[] = EQUIPMENT_ACCESS.map((o) => o.value);
export const EQUIPMENT_VALUES: readonly string[] = EQUIPMENT.map((o) => o.value);
