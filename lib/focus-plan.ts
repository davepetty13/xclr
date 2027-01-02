// Focus areas in the weekly plan (server only: it reads the big move list).
// The coach proposes the sets; this file counts them and holds the promise that
// days don't get longer, in code rather than on trust.
import { partsOf } from "@/lib/muscle-week";
import { PARTS, type Part } from "@/lib/muscle-parts";
import type { ProposedItem } from "@/lib/proposal-schema";

export const FOCUS_CAP = 16; // sets a week made for a focus muscle; then hold
export const MAX_ADD_WEEK = 4; // per focus muscle, per plan
export const MAX_ADD_EXERCISE = 2;
const MAX_SETS = 6;
const MIN_SETS = 2;

// parts: the main muscle first. rested: an injury or health note rules this exercise out.
export type PlanRow = { day: string; sets: number | null; parts: Part[]; rested?: boolean };
export function planParts(name: string, category: string | null): Part[] {
  const p = partsOf(name, category);
  return Array.isArray(p) ? p : [];
}

// Sets a week in the program, per muscle. One set can count for more than one.
export function plannedSets(rows: readonly PlanRow[]): Record<Part, number> {
  const out = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>;
  for (const r of rows) for (const p of r.parts) out[p] += r.sets ?? 0;
  return out;
}

// The exercises made for a muscle (it comes first). A press also works the
// shoulders, but it isn't where extra shoulder sets go, or how they're capped.
// With none in the program, any exercise that works the muscle will do.
export function madeFor(rows: readonly PlanRow[], p: Part): number[] {
  const all = rows.flatMap((r, i) => (r.parts.includes(p) && !r.rested ? [i] : []));
  const own = all.filter((i) => rows[i].parts[0] === p);
  return own.length ? own : all;
}
const ownSets = (rows: readonly PlanRow[], p: Part) => madeFor(rows, p).reduce((s, i) => s + (rows[i].sets ?? 0), 0);

// The coach's set changes, made to fit the rules.
//   picked = the focus areas; focus = the ones that may get more now (not resting,
//   not already raised for this week); ended = a focus that was turned off.
//   - more sets only on exercises made for a focus muscle: up to +2 each, +4 a week,
//     16 in all. After a focus ended, sets may also go back to the others, +2 each.
//   - every set added on a day is paid for by one taken off that same day, from an
//     exercise that doesn't work a focus area at all
//   - an exercise never drops under 2 sets
//   - sets lowered for pain, illness or fatigue always stay lowered
// Every other kind of change passes through untouched.
export function fitFocus(items: readonly ProposedItem[], rows: readonly PlanRow[], f: { picked: readonly Part[]; focus: readonly Part[]; ended: readonly Part[] }): ProposedItem[] {
  if (!f.picked.length && !f.ended.length) return [...items];
  const seen = new Set<number>();
  const sets = items
    .filter((it) => it.field === "prescribed_sets")
    .filter((it) => !seen.has(it.ref) && !!seen.add(it.ref))
    .map((it) => ({ it, row: rows[it.ref], now: rows[it.ref]?.sets ?? null, to: Math.round(Number(it.new_value)) }))
    .filter((x): x is typeof x & { now: number } => x.row != null && x.now != null && Number.isFinite(x.to) && x.to > 0);
  const targets = new Map(f.focus.map((p) => [p, madeFor(rows, p)]));
  const hits = (ref: number) => f.focus.filter((p) => targets.get(p)!.includes(ref));
  const week = new Map(f.focus.map((p) => [p, ownSets(rows, p)]));
  const added: Partial<Record<Part, number>> = {};
  const onFocus = (r: PlanRow) => r.parts.some((p) => f.picked.includes(p));

  const keep = new Map<ProposedItem, number>();
  for (const day of Array.from(new Set(sets.map((x) => x.row.day)))) {
    const mine = sets.filter((x) => x.row.day === day);
    const cuts = mine
      .filter((x) => x.to < x.now && !(x.it.reason === "room" && onFocus(x.row)))
      .map((x) => ({ ...x, by: x.now - (x.it.reason === "room" ? Math.max(x.to, Math.min(MIN_SETS, x.now)) : x.to) }))
      .filter((x) => x.by > 0);
    let room = cuts.reduce((s, x) => s + (onFocus(x.row) ? 0 : x.by), 0);
    let used = 0;
    for (const x of mine) {
      if (x.to <= x.now || x.row.rested) continue;
      const h = hits(x.it.ref);
      // Evening out after a focus ended: sets go to muscles that aren't a focus.
      const back = !h.length && f.ended.length > 0 && !onFocus(x.row) && !x.row.parts.some((p) => f.ended.includes(p));
      if (!h.length && !back) continue;
      const left = h.length ? Math.max(...h.map((p) => Math.min(FOCUS_CAP - week.get(p)! - (added[p] ?? 0), MAX_ADD_WEEK - (added[p] ?? 0)))) : MAX_ADD_EXERCISE;
      const by = Math.min(x.to - x.now, MAX_ADD_EXERCISE, MAX_SETS - x.now, left, room);
      if (by <= 0) continue;
      for (const p of h) added[p] = (added[p] ?? 0) + by;
      room -= by;
      used += by;
      keep.set(x.it, x.now + by);
    }
    // Sets taken only to make room go back when the room wasn't needed. Easing off stays.
    const eased = cuts.reduce((s, x) => s + (x.it.reason === "room" || onFocus(x.row) ? 0 : x.by), 0);
    let need = Math.max(0, used - eased);
    for (const x of cuts) {
      if (x.it.reason !== "room") {
        keep.set(x.it, x.to);
        continue;
      }
      const by = Math.min(need, x.by);
      need -= by;
      if (by > 0) keep.set(x.it, x.now - by);
    }
  }
  return items.flatMap((it) => {
    if (it.field !== "prescribed_sets") return [it];
    const n = keep.get(it);
    return n == null ? [] : [{ ...it, new_value: String(n) }];
  });
}

// The focus areas that really got more sets in these changes.
export function raisedParts(items: readonly ProposedItem[], rows: readonly PlanRow[], focus: readonly Part[]): Part[] {
  const up = new Set(items.filter((it) => it.field === "prescribed_sets" && Number(it.new_value) > (rows[it.ref]?.sets ?? Infinity)).map((it) => it.ref));
  return focus.filter((p) => madeFor(rows, p).some((i) => up.has(i)));
}

// The block the coach reads.
export function focusText(a: { picked: readonly Part[]; active: readonly Part[]; resting: readonly Part[]; ended: readonly Part[]; rows: readonly PlanRow[]; names: readonly string[] }): string {
  const out: string[] = [];
  const week = plannedSets(a.rows);
  if (a.picked.length) {
    out.push(`FOCUS AREAS (the user picked these): ${a.picked.join(", ")}. Planned sets a week now: ${PARTS.filter((p) => week[p]).map((p) => `${p} ${week[p]}`).join(", ") || "none"}.`);
    for (const p of a.active) {
      const refs = madeFor(a.rows, p).map((i) => `[${i}] ${a.names[i]} ${a.rows[i].sets ?? "?"} sets`);
      const own = ownSets(a.rows, p);
      out.push(`  ${p}: ${refs.length ? `raise only these: ${refs.join(", ")} (${own} sets a week in all)` : "no exercise in the program works it"}${own >= FOCUS_CAP ? ". Already enough: hold" : ""}.`);
    }
    for (const p of a.resting) out.push(`  ${p}: resting for an injury or health note. Add nothing for it.`);
    for (const p of a.picked.filter((x) => !a.active.includes(x) && !a.resting.includes(x))) out.push(`  ${p}: already raised in this week's approved plan. Add nothing more for it.`);
  }
  if (a.ended.length) out.push(`FOCUS ENDED: ${a.ended.join(", ")} was a focus before and isn't any more. Even the sets out again over the week.`);
  return out.join("\n");
}
