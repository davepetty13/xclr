// Short-term injuries ("pelvic sprain, can't run for a month"). Pure helpers:
// spot an injury in a skip note and pre-fill the "Keep this in your plan?"
// card. No AI — the user checks and edits everything before saving.

import { addDays } from "@/lib/time";

export const AVOID_OPTIONS = [
  { value: "running", label: "No running" },
  { value: "leg_work", label: "No leg work" },
  { value: "jumping", label: "No jumping" },
  { value: "heavy_lifting", label: "Keep it light" },
  { value: "upper_body", label: "No upper body" },
] as const;
export type Avoid = (typeof AVOID_OPTIONS)[number]["value"];
export const AVOID_VALUES: readonly string[] = AVOID_OPTIONS.map((o) => o.value);

const INJURY_RE = /\b(sprain\w*|strain\w*|injur\w*|pulled|tear|torn|hurt\w*|pain\w*|sore|ache\w*|twist\w*|tweak\w*|fractur\w*|broke|bruis\w*|inflam\w*|tendon\w*|plantar|can'?t run|cannot run|can'?t train)\b/i;

const PARTS: { re: RegExp; label: string; avoid: Avoid[] }[] = [
  { re: /\bpelvi\w*|\bgroin\b/i, label: "Pelvic", avoid: ["running", "leg_work", "jumping"] },
  { re: /\bhip\w*/i, label: "Hip", avoid: ["running", "leg_work", "jumping"] },
  { re: /\bknee\w*/i, label: "Knee", avoid: ["running", "leg_work", "jumping"] },
  { re: /\bankle\w*/i, label: "Ankle", avoid: ["running", "leg_work", "jumping"] },
  { re: /\b(foot|feet|heel|plantar)\b/i, label: "Foot", avoid: ["running", "jumping"] },
  { re: /\b(hamstring|quad\w*|thigh|calf|calves|shin\w*)\b/i, label: "Leg", avoid: ["running", "leg_work", "jumping"] },
  { re: /\b(lower back|back)\b/i, label: "Back", avoid: ["heavy_lifting"] },
  { re: /\b(shoulder\w*|rotator)\b/i, label: "Shoulder", avoid: ["upper_body"] },
  { re: /\b(elbow\w*|wrist\w*|hand)\b/i, label: "Arm", avoid: ["upper_body"] },
  { re: /\bneck\b/i, label: "Neck", avoid: ["heavy_lifting"] },
];

const WORD: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, few: 2, couple: 2 };

const CANT_RE = /\b(can'?t|cannot|unable to)\b[^.]{0,30}\b(run\w*|jog\w*|train\w*|leg\w*|lift\w*|walk\w*)/i;

export function looksLikeInjury(note: string | null | undefined): boolean {
  return !!note && (INJURY_RE.test(note) || CANT_RE.test(note));
}

// "I sprain my pelvic, I think I cannot run for like a month" →
// { label: "Pelvic sprain", avoid: [running, leg_work, jumping], until: +1 month }
export function guessInjury(note: string, today: string): { label: string; avoid: Avoid[]; until: string } {
  const part = PARTS.find((p) => p.re.test(note));
  const kind = note.match(/\b(sprain|strain|tear|fracture|bruise|tendon|plantar)/i)?.[1]?.toLowerCase();
  const label = part
    ? `${part.label} ${kind ?? (/(pain|hurt|sore|ache)/i.test(note) ? "pain" : "injury")}`
    : kind
      ? `${kind[0].toUpperCase()}${kind.slice(1)}`
      : "Injury";
  const avoid = new Set<Avoid>(part?.avoid ?? []);
  if (/\b(run|running|jog\w*)\b/i.test(note)) avoid.add("running");
  if (/\bleg\w*/i.test(note)) avoid.add("leg_work");
  let days = 14;
  const m = note.match(/\b(\d{1,2}|an?|one|two|three|four|five|six|few|couple)\s*(?:of\s*)?(day|week|month)s?\b/i);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : WORD[m[1].toLowerCase()] ?? 1;
    const unit = m[2].toLowerCase();
    days = unit === "day" ? n : unit === "week" ? n * 7 : n * 28;
  }
  days = Math.min(180, Math.max(3, days));
  return { label: label.slice(0, 60), avoid: Array.from(avoid), until: addDays(today, days) };
}

// Ready-made end dates for the dropdown.
export function untilOptions(today: string, current?: string): { value: string; label: string }[] {
  const opts = [
    [7, "1 week"],
    [14, "2 weeks"],
    [21, "3 weeks"],
    [28, "1 month"],
    [42, "6 weeks"],
    [56, "2 months"],
    [84, "3 months"],
  ].map(([d, l]) => ({ value: addDays(today, d as number), label: l as string }));
  if (current && !opts.some((o) => o.value === current)) opts.push({ value: current, label: "" });
  return opts
    .sort((a, b) => a.value.localeCompare(b.value))
    .map((o) => {
      const pretty = new Date(`${o.value}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      return { value: o.value, label: o.label ? `${pretty} (${o.label})` : pretty };
    });
}
