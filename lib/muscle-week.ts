// Logged sets → sets per muscle for the muscle map. Real logs only, no AI. An
// exercise counts for every muscle its 3D move lists; one we can't place is
// named on the screen, never guessed. Runs on the server (the move list is big).
import { matchMove3D } from "@/lib/motion3d/moves";
import type { Muscle } from "@/lib/motion3d/solve";
import { PARTS, type MuscleWeek, type Part } from "@/lib/muscle-parts";

export const TO_PART: Record<Muscle, Part> = {
  delts: "Shoulders", chest: "Chest", lats: "Back", upperback: "Back", biceps: "Biceps", triceps: "Triceps",
  core: "Core", glutes: "Glutes", quads: "Quads", hams: "Hamstrings", calves: "Calves",
};
// Cardio and stretching don't count as sets.
const NOT_SETS = new Set([
  "cat-cow", "calf-stretch", "walk", "run", "hip-flexor-stretch", "hamstring-stretch", "childs-pose", "jumping-jacks", "high-knees",
  "treadmill-walk", "treadmill-run", "rowing-machine", "cycling", "worlds-greatest-stretch", "thoracic-rotation",
]);
const TIMED_KIND = new Set(["cardio", "conditioning", "mobility", "recovery", "stretch", "stretching", "warmup", "warm-up"]);
// The plan's own muscle label, for an exercise with no 3D move.
const KIND_PART: Record<string, Part> = {
  shoulders: "Shoulders", "rear delts": "Shoulders", delts: "Shoulders", chest: "Chest", back: "Back", lats: "Back", traps: "Back", "upper back": "Back",
  biceps: "Biceps", triceps: "Triceps", core: "Core", abs: "Core", glutes: "Glutes", quads: "Quads", hamstrings: "Hamstrings", calves: "Calves",
};

// Common lifts with no 3D move yet. First match wins; the name is lower case.
const BY_NAME: [RegExp, Part[] | null][] = [
  [/\bwrist\b|\bforearm|\bgrip (trainer|squeeze)/, null], // no forearms on the map
  [/\bcalf (raise|press)|\bcalves (raise|press)/, ["Calves"]], // also "leg press calf raise"
];
const IF_NO_MOVE: [RegExp, Part[]][] = [
  [/\bback extension|\bhyperextension/, ["Glutes", "Hamstrings"]],
  [/\bpull.?through\b/, ["Glutes", "Hamstrings"]],
  [/\bsumo deadlift/, ["Glutes", "Quads", "Hamstrings"]],
  [/\brack pull/, ["Back", "Glutes", "Hamstrings"]],
  [/\b(glute|cable) kick.?back|\bdonkey kick|\bclam.?shell|\bfire hydrant|\b(monster|band) walk/, ["Glutes"]],
  [/\bcurtsy lunge/, ["Quads", "Glutes"]],
  [/\bwall sit/, ["Quads"]],
  [/\bdecline .*(bench|chest) press/, ["Chest", "Triceps"]],
  [/\bpush press|\bbehind the neck press/, ["Shoulders", "Triceps"]],
  [/\brear delt|\bpull.?apart/, ["Shoulders", "Back"]],
  [/\b(landmine|meadows|renegade) row/, ["Back", "Biceps"]],
  [/\b(reverse|zottman) curl/, ["Biceps"]],
  [/\b(reverse crunch|v.?up|wood.?chopper)/, ["Core"]],
  [/\bassisted dip/, ["Chest", "Triceps"]],
];
const two = (n: string) => /\b(lunge|squat|step.?up|deadlift)s?\b/.test(n) && /\b(curl|press|row|raise)s?\b/.test(n);

export function partsOf(name: string, category: string | null): Part[] | "timed" | null {
  const kind = (category ?? "").trim().toLowerCase();
  const n = name.toLowerCase();
  const hit = matchMove3D(name);
  if (hit && NOT_SETS.has(hit.move.key)) return "timed";
  const moveParts = hit ? Array.from(new Set(hit.move.muscles.map((m) => TO_PART[m]))) : null;
  if (hit?.exact) return moveParts;
  if (/\bstretch|\bmobility\b|\bwarm.?up\b|\bfoam roll/.test(n) || ["mobility", "recovery", "stretch", "stretching"].includes(kind)) return "timed";
  const own = BY_NAME.find(([re]) => re.test(n));
  if (own) return own[1];
  // A close match is good enough to count, except two moves in one ("lunge with curl").
  if (moveParts) return two(n) ? null : moveParts;
  const more = IF_NO_MOVE.find(([re]) => re.test(n));
  if (more) return more[1];
  if (TIMED_KIND.has(kind)) return "timed";
  return KIND_PART[kind] ? [KIND_PART[kind]] : null;
}

export type LoggedSet = { name: string; category: string | null; day: string; reps: number | null; type: string | null };

// `from` and `today` are both included.
export function muscleWeek(sets: LoggedSet[], from: string, today: string): MuscleWeek {
  const work = new Map(PARTS.map((part) => [part, { part, sets: 0, last: null as string | null, by: new Map<string, { name: string; sets: number; last: string }>() }]));
  const cache = new Map<string, ReturnType<typeof partsOf>>();
  const unknown = new Set<string>();
  let timed = false;
  for (const s of sets) {
    if (s.day < from || s.day > today || s.reps === 0) continue;
    const key = `${s.name}\n${s.category ?? ""}`;
    if (!cache.has(key)) cache.set(key, partsOf(s.name, s.category));
    const parts = cache.get(key);
    if (parts === "timed" || (parts == null && s.type === "time_min")) {
      timed = true;
      continue;
    }
    if (!parts) {
      unknown.add(s.name);
      continue;
    }
    for (const p of parts) {
      const w = work.get(p)!;
      w.sets++;
      if (!w.last || s.day > w.last) w.last = s.day;
      const e = w.by.get(s.name) ?? { name: s.name, sets: 0, last: s.day };
      e.sets++;
      if (s.day > e.last) e.last = s.day;
      w.by.set(s.name, e);
    }
  }
  const rows = PARTS.map((p) => {
    const { by, ...w } = work.get(p)!;
    return { ...w, exercises: Array.from(by.values()).sort((a, b) => b.last.localeCompare(a.last) || b.sets - a.sets || a.name.localeCompare(b.name)) };
  });
  // Trained most recently first, then the most sets; untrained last, in body order.
  rows.sort((a, b) => (b.last ?? "").localeCompare(a.last ?? "") || b.sets - a.sets);
  return { today, work: rows, timed, unknown: Array.from(unknown).sort() };
}
