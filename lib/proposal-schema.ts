// Weekly review proposal contract (Doc 02 §4 → Master Spec §8 proposal_items).
// The AI references each program exercise by an integer `ref` we assign (not a
// uuid it would have to echo), and we map ref → program_exercise_id server-side.

import { LOAD_TYPES } from "@/lib/program-schema";

export const PROPOSAL_FIELDS = [
  "suggested_load_value",
  "prescribed_sets",
  "rep_scheme",
  "coach_note",
] as const;
export type ProposalField = (typeof PROPOSAL_FIELDS)[number];

// Why an item changes: room = only to make room for a focus area; ease = pain,
// illness, fatigue or an injury; other = anything else.
export const ITEM_REASONS = ["room", "ease", "other"] as const;
export type ItemReason = (typeof ITEM_REASONS)[number];

export type ProposedItem = {
  reason?: ItemReason;
  ref: number;
  field: ProposalField;
  old_value: string;
  new_value: string;
  rationale: string;
};
// A whole day for the coming week only ("this week only" → day_edits).
// exercises = the FULL list for that day; [] = make it a rest day.
export type PlannedExercise = {
  name: string;
  sets: number | null;
  reps: string | null;
  load_value: number | null;
  load_type: (typeof LOAD_TYPES)[number] | null;
  note: string | null;
};
export type DayPlan = {
  day: number; // program day_index
  title: string;
  what: string; // one line: "Lower A → Arms & core"
  rationale: string;
  exercises: PlannedExercise[];
};
export type ProposalOutput = { summary: string; items: ProposedItem[]; day_plans: DayPlan[] };

export const MAX_PLAN_EXERCISES = 12;

export const PROPOSAL_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          ref: { type: "integer" },
          field: { type: "string", enum: [...PROPOSAL_FIELDS] },
          old_value: { type: "string" },
          new_value: { type: "string" },
          rationale: { type: "string" },
          reason: { type: "string", enum: [...ITEM_REASONS] },
        },
        required: ["ref", "field", "old_value", "new_value", "rationale", "reason"],
      },
    },
    day_plans: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          day: { type: "integer" },
          title: { type: "string" },
          what: { type: "string" },
          rationale: { type: "string" },
          exercises: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                name: { type: "string" },
                sets: { type: ["integer", "null"] },
                reps: { type: ["string", "null"] },
                load_value: { type: ["number", "null"] },
                load_type: { type: ["string", "null"], enum: [...LOAD_TYPES, null] },
                note: { type: ["string", "null"] },
              },
              required: ["name", "sets", "reps", "load_value", "load_type", "note"],
            },
          },
        },
        required: ["day", "title", "what", "rationale", "exercises"],
      },
    },
  },
  required: ["summary", "items", "day_plans"],
} as const;

const str = (v: unknown, max: number): string => {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
};

// Day plans: only real day numbers, one plan per day, sane exercise rows.
function validateDayPlans(raw: unknown, dayIndexes: Set<number>): DayPlan[] {
  if (!Array.isArray(raw)) return [];
  const out: DayPlan[] = [];
  const seen = new Set<number>();
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const d = r as Record<string, unknown>;
    const day = typeof d.day === "number" ? Math.round(d.day) : NaN;
    if (!dayIndexes.has(day) || seen.has(day)) continue;
    const what = str(d.what, 200);
    if (!what) continue;
    const exercises: PlannedExercise[] = [];
    for (const e of Array.isArray(d.exercises) ? d.exercises.slice(0, MAX_PLAN_EXERCISES) : []) {
      if (!e || typeof e !== "object") continue;
      const x = e as Record<string, unknown>;
      const name = str(x.name, 80).replace(/"/g, "'");
      if (!name) continue;
      const sets = typeof x.sets === "number" && Number.isFinite(x.sets) ? Math.min(10, Math.max(1, Math.round(x.sets))) : null;
      const lt = typeof x.load_type === "string" && (LOAD_TYPES as readonly string[]).includes(x.load_type) ? (x.load_type as PlannedExercise["load_type"]) : null;
      const lv = typeof x.load_value === "number" && Number.isFinite(x.load_value) && x.load_value >= 0 ? Math.min(1000, Math.round(x.load_value * 100) / 100) : null;
      exercises.push({ name, sets, reps: str(x.reps, 20) || null, load_value: lv, load_type: lt, note: str(x.note, 300) || null });
    }
    seen.add(day);
    out.push({ day, title: str(d.title, 60) || what.slice(0, 60), what, rationale: str(d.rationale, 400), exercises });
  }
  return out;
}

type ValidationResult =
  | { ok: true; proposal: ProposalOutput }
  | { ok: false; error: string };

// Validate/normalize AI output. `maxRef` is the number of program exercises;
// items with an out-of-range ref or empty new_value are dropped.
export function validateProposal(input: unknown, maxRef: number, dayIndexes: Set<number> = new Set()): ValidationResult {
  if (!input || typeof input !== "object")
    return { ok: false, error: "Empty proposal." };
  const root = input as Record<string, unknown>;
  const summary = typeof root.summary === "string" ? root.summary.trim() : "";
  const rawItems = Array.isArray(root.items) ? root.items : [];

  const items: ProposedItem[] = [];
  for (const raw of rawItems) {
    const it = raw as Record<string, unknown>;
    const ref = typeof it.ref === "number" ? Math.round(it.ref) : NaN;
    const field = it.field as ProposalField;
    const oldValue = typeof it.old_value === "string" ? it.old_value.trim() : "";
    const newValue = typeof it.new_value === "string" ? it.new_value.trim() : "";
    const rationale = typeof it.rationale === "string" ? it.rationale.trim() : "";
    if (
      Number.isFinite(ref) &&
      ref >= 0 &&
      ref < maxRef &&
      PROPOSAL_FIELDS.includes(field) &&
      newValue.length > 0
    ) {
      items.push({ ref, field, old_value: oldValue, new_value: newValue, rationale, reason: ITEM_REASONS.find((r) => r === it.reason) ?? "other" });
    }
  }

  return { ok: true, proposal: { summary, items, day_plans: validateDayPlans(root.day_plans, dayIndexes) } };
}

// Coerce a proposal item's text new_value into the column type it targets.
export function coerceFieldValue(
  field: ProposalField,
  newValue: string
): { column: string; value: string | number } | null {
  if (field === "coach_note" || field === "rep_scheme")
    return { column: field, value: newValue };
  if (field === "prescribed_sets") {
    const n = Math.round(Number(newValue));
    return Number.isFinite(n) && n > 0 ? { column: field, value: n } : null;
  }
  if (field === "suggested_load_value") {
    const n = Number(newValue);
    return Number.isFinite(n) && n >= 0 ? { column: field, value: n } : null;
  }
  return null;
}
