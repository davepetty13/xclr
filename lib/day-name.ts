// "Upper B — Pull Focus" → { main: "Upper B", sub: "Pull Focus" }.
export function splitDayLabel(label: string | null | undefined, dayIndex: number): { main: string; sub: string | null } {
  const l = (label ?? "").trim();
  if (!l) return { main: `Day ${dayIndex}`, sub: null };
  const m = l.match(/^(.+?)\s+(?:—|–|-|·|:)\s+(.+)$/);
  return m ? { main: m[1].trim(), sub: m[2].trim() } : { main: l, sub: null };
}

// One short word for the day buttons.
const WORDS: [RegExp, string][] = [
  [/\brest\b/i, "Rest"],
  [/\bpush\b/i, "Push"],
  [/\bpull\b/i, "Pull"],
  [/\b(lower|legs?|glutes?|squat)\b/i, "Legs"],
  [/\bfull[- ]body\b/i, "Full"],
  [/\bupper\b/i, "Upper"],
  [/\bcore\b/i, "Core"],
  [/\b(run|running|jog)\b/i, "Run"],
  [/\b(walk|walking)\b/i, "Walk"],
  [/\b(recovery|mobility|stretch\w*|yoga|easy)\b/i, "Easy"],
  [/\b(cardio|hiit|conditioning|zone)\b/i, "Cardio"],
];
export function shortDayWord(label: string | null | undefined, type: string | null | undefined): string {
  if (type === "rest") return "Rest";
  if (type === "recovery") return "Easy";
  for (const [re, w] of WORDS) if (re.test(label ?? "")) return w;
  return type === "cardio" ? "Cardio" : "Lift";
}
