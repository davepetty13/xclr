// Exercise name → demo motion. No AI, no network: normalized names, aliases
// and a "most specific alias wins" token rule.
//   "Seated Dumbbell Shoulder Press" → seated dumbbell shoulder press
//   "Chest-Supported Dumbbell Row"   → chest-supported row (3 alias words beat "dumbbell row")
//   "Cable Lateral Raise"            → cable lateral raise (cable version exists)
//   "Badminton"                      → null (only "Watch how" shows)

import type { MotionDef } from "./rig";
import { MOTIONS } from "./library";

const PHRASES: [RegExp, string][] = [
  [/\bpull ?downs?\b/g, "pulldown"],
  [/\bpush ?downs?\b/g, "pushdown"],
  [/\bpush ?ups?\b/g, "push up"],
  [/\bpull ?ups?\b/g, "pull up"],
  [/\bchin ?ups?\b/g, "chin up"],
  [/\bsit ?ups?\b/g, "sit up"],
  [/\bstep ?ups?\b/g, "step up"],
  [/\bflyes?\b/g, "fly"],
  [/\bflies\b/g, "fly"],
];

const WORDS: Record<string, string> = {
  db: "dumbbell", dbs: "dumbbell", dumbbells: "dumbbell", bb: "barbell", kb: "kettlebell",
  tricep: "triceps", bicep: "biceps", ez: "ez", hammy: "hamstring", ham: "ham",
};

function stem(w: string): string {
  if (WORDS[w]) return WORDS[w];
  if (/(ches|shes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) return w.slice(0, -1);
  return w;
}

export function normalizeName(name: string): string {
  let s = name.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  return s.split(/\s+/).filter(Boolean).map(stem).join(" ");
}

type Entry = { def: MotionDef; phrase: string; tokens: string[] };

let INDEX: Entry[] | null = null;
function index(): Entry[] {
  if (INDEX) return INDEX;
  INDEX = [];
  for (const def of MOTIONS) {
    for (const raw of [def.name, ...(def.aliases ?? [])]) {
      const phrase = normalizeName(raw);
      if (phrase) INDEX.push({ def, phrase, tokens: phrase.split(" ") });
    }
  }
  return INDEX;
}

const EQUIP_WORDS: [RegExp, MotionDef["equipment"][number]][] = [
  [/\bcable\b/, "cable"], [/\bdumbbell\b/, "dumbbell"], [/\bbarbell\b/, "barbell"],
  [/\bband\b/, "band"], [/\bmachine\b/, "machine"], [/\bkettlebell\b/, "kettlebell"],
];

// The motion whose name or alias is exactly this exercise (no loose matching).
export function exactMotion(exerciseName: string): MotionDef | null {
  const n = normalizeName(exerciseName ?? "");
  return n ? (index().find((e) => e.phrase === n)?.def ?? null) : null;
}

const cache = new Map<string, MotionDef | null>();

export function matchMotion(exerciseName: string): MotionDef | null {
  const n = normalizeName(exerciseName ?? "");
  if (!n) return null;
  const hit = cache.get(n);
  if (hit !== undefined) return hit;
  const words = new Set(n.split(" "));
  const wants = EQUIP_WORDS.filter(([re]) => re.test(n)).map(([, e]) => e);
  let best: Entry | null = null;
  let bestScore = 0;
  for (const e of index()) {
    let score: number;
    if (e.phrase === n) score = 1000;
    else if (e.tokens.every((t) => words.has(t))) {
      // every alias word appears in the name: longer aliases are more specific;
      // a contiguous match counts a little more than scattered words
      score = e.tokens.length * 10 + (` ${n} `.includes(` ${e.phrase} `) ? 3 : 0);
    } else continue;
    // prefer the version with the named equipment ("cable", "band"…)
    if (wants.length && wants.some((w) => e.def.equipment.includes(w))) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  const out = best?.def ?? null;
  cache.set(n, out);
  return out;
}

// "▶ Watch how": a YouTube search, never an embedded player.
export function watchHowUrl(exerciseName: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${exerciseName.trim()} proper form`)}`;
}
