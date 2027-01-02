// Focus areas: one or two muscles this person wants more work on. Saved in
// profiles.coach_persona.muscles (`focus` in there is the coach's talking points,
// something else). Only the weekly plan uses it, and the plan is approved first.
import { PARTS, type Part } from "@/lib/muscle-parts";

export const MAX_FOCUS = 2;

export function cleanFocus(v: unknown): Part[] {
  if (!Array.isArray(v)) return [];
  return PARTS.filter((p) => v.includes(p)).slice(0, MAX_FOCUS);
}
export function toFocus(persona: unknown): Part[] {
  return cleanFocus(persona && typeof persona === "object" ? (persona as Record<string, unknown>).muscles : null);
}

// "Shoulders and back"
export const focusNames = (p: readonly Part[]) => p.map((x, i) => (i ? x.toLowerCase() : x)).join(" and ");
export const sameFocus = (a: readonly Part[], b: readonly Part[]) => a.length === b.length && a.every((x) => b.includes(x));

// What an injury or health note rests. "Keep it light" rests nothing by itself.
const RESTS: Record<string, Part[]> = {
  leg_work: ["Glutes", "Quads", "Hamstrings", "Calves"],
  running: ["Calves"],
  jumping: ["Calves"],
  upper_body: ["Shoulders", "Chest", "Back", "Biceps", "Triceps"],
};
// Exercises an injury rules out by what they are, whatever muscle they work.
const MOVES_OUT: Record<string, RegExp> = {
  jumping: /\b(jump|jumps|jumping|hop|hops|plyo\w*|burpees?|skipping|high knees)\b/i,
  running: /\b(run|runs|running|jog|jogging|sprints?|high knees)\b/i,
};
export function ruledOut(name: string, parts: readonly Part[], notes: { avoid: string[] }[]): boolean {
  return notes.some((n) => n.avoid.some((a) => MOVES_OUT[a]?.test(name) || ((a === "leg_work" || a === "upper_body") && parts.some((p) => RESTS[a].includes(p)))));
}

export type Resting = { part: Part; why: string; until: string | null }; // until: "Jan 9"
export function restingParts(notes: { title: string; avoid: string[]; until: string | null }[]): Resting[] {
  const out = new Map<Part, Resting>();
  for (const n of notes)
    for (const a of n.avoid)
      for (const part of RESTS[a] ?? []) {
        const was = out.get(part);
        // The longest rest wins; no end date is the longest.
        if (!was || (was.until != null && (n.until == null || n.until > was.until))) out.set(part, { part, why: n.title, until: n.until });
      }
  return Array.from(out.values());
}

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export function restLine(r: Resting): string {
  const m = r.part.toLowerCase();
  return r.until ? `${r.why}: resting until ${day(r.until)}. Your coach adds work for ${m} after that.` : `${r.why} is in your health notes, so your coach holds extra work for ${m}.`;
}

// The same for the coach chat, without the health note's name: chat is kept.
export const restShort = (r: Resting) => `${r.part}: resting for now, so the extra work starts after that.`;

// What happens after saving. `waiting`: a plan is already made and not approved yet.
export function savedLine(next: readonly Part[], waiting: boolean): string {
  if (waiting) return "Saved. The plan waiting in Review was made before this. Open it and tap Ask again to include it.";
  return next.length ? "Saved. You'll see it in your next weekly plan." : "Saved. Your next weekly plan evens things out.";
}
