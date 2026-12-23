// All 3D exercise demos and the name matcher. Poses live in moves-a (the first
// programs), moves-b (the wider library) and moves-c (conditioning, cardio, mobility).
import { exactMotion, normalizeName } from "../motion/match";
import { MOVES_A } from "./moves-a";
import { MOVES_B } from "./moves-b";
import { MOVES_C } from "./moves-c";
import type { Move3D } from "./solve";

export const MOVES_3D: Move3D[] = [...MOVES_A, ...MOVES_B, ...MOVES_C];

// ---------------------------------------------------------------- names
const SHORT = new Set(["leg raise", "knee raise", "squat", "rollout"]); // too short to match inside longer names
// Words that change the exercise: if the name has one and the move doesn't, it's a different exercise.
const CHANGES = ["reverse", "decline", "incline", "quadruped", "jump", "wall", "sumo", "hanging", "prone", "assisted", "copenhagen", "side"];
const GEAR = ["cable", "dumbbell", "barbell", "band", "machine", "kettlebell"];

type Entry = { m: Move3D; phrase: string; tokens: string[] };
let INDEX: { entries: Entry[]; exact: Map<string, Move3D>; words: Map<Move3D, Set<string>> } | null = null;
function index() {
  if (INDEX) return INDEX;
  const entries: Entry[] = [];
  const exact = new Map<string, Move3D>();
  const words = new Map<Move3D, Set<string>>();
  for (const m of MOVES_3D) {
    const all = new Set<string>();
    for (const raw of [m.name, ...m.aliases]) {
      const phrase = normalizeName(raw);
      const tokens = phrase.split(" ");
      tokens.forEach((t) => all.add(t));
      if (!exact.has(phrase)) exact.set(phrase, m);
      if (tokens.length > 1 && !SHORT.has(phrase)) entries.push({ m, phrase, tokens });
    }
    if (m.db || m.kb) all.add("dumbbell");
    words.set(m, all);
  }
  return (INDEX = { entries, exact, words });
}

// Exact names and aliases first ("exact"). Then the flat library's own exact
// name for it, then a loose match: every word of an alias is in the name, the
// longest alias wins, and the named equipment breaks ties. Anything that isn't
// exact shows "Shown: …" and doesn't offer Follow along.
export function matchMove3D(name: string): { move: Move3D; exact: boolean } | null {
  const n = normalizeName(name ?? "");
  if (!n) return null;
  const { entries, exact, words } = index();
  const hit = exact.get(n);
  if (hit) return { move: hit, exact: true };
  const flat = exactMotion(name);
  if (flat) {
    const same = exact.get(normalizeName(flat.name));
    return same ? { move: same, exact: false } : null; // the flat figure is the right one
  }
  const have = new Set(n.split(" "));
  const gear = GEAR.filter((g) => have.has(g));
  let best: { m: Move3D; score: number } | null = null;
  for (const e of entries) {
    if (!e.tokens.every((t) => have.has(t))) continue;
    const w = words.get(e.m)!;
    if (CHANGES.some((c) => have.has(c) && !w.has(c))) continue;
    const score = e.tokens.length * 10 + (` ${n} `.includes(` ${e.phrase} `) ? 3 : 0) + (gear.some((g) => w.has(g)) ? 2 : 0);
    if (!best || score > best.score) best = { m: e.m, score };
  }
  return best ? { move: best.m, exact: false } : null;
}
