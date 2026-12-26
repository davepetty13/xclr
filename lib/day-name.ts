// "Upper B — Pull Focus" → { main: "Upper B", sub: "Pull Focus" }.
export function splitDayLabel(label: string | null | undefined, dayIndex: number): { main: string; sub: string | null } {
  const l = (label ?? "").trim();
  if (!l) return { main: `Day ${dayIndex}`, sub: null };
  const m = l.match(/^(.+?)\s+(?:—|–|-|·|:)\s+(.+)$/);
  return m ? { main: m[1].trim(), sub: m[2].trim() } : { main: l, sub: null };
}

// "Upper Pump + Arms (no legs, no run)" → "Upper Pump + Arms": what the day is,
// without what it leaves out. For the day buttons and share cards.
export function withoutLeftOut(label: string): string {
  const out = label
    .replace(/\([^)]*\b(?:no|not|without|skip|avoid)\b[^)]*\)/gi, " ")
    .replace(/[\s,;·–—-]*\b(?:no|not|without|skip|avoid)\b[^,;()·–—+]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return out || label.trim();
}

// One short word for the day buttons.
const WORDS: [RegExp, string][] = [
  [/\brest\b/i, "Rest"],
  [/\bpush\b/i, "Push"],
  [/\bpull\b/i, "Pull"],
  [/\b(lower(?! back)|legs?|glutes?|squat)\b/i, "Legs"],
  [/\bfull[- ]body\b/i, "Full"],
  [/\bupper(?! mobility)\b/i, "Upper"],
  [/\b(arms?|shoulders?|chest|back(?!-friendly))\b/i, "Upper"],
  [/\bcore\b/i, "Core"],
  [/\b(run|running|jog)\b/i, "Run"],
  [/\b(walk|walking)\b/i, "Walk"],
  [/\b(recovery|mobility|stretch\w*|yoga|easy)\b/i, "Easy"],
  [/\b(cardio|hiit|conditioning|zone)\b/i, "Cardio"],
];
export function shortDayWord(label: string | null | undefined, type: string | null | undefined): string {
  if (type === "rest") return "Rest";
  const name = withoutLeftOut(label ?? "");
  const word = WORDS.find(([re]) => re.test(name))?.[1];
  // A recovery day stays "Easy", unless the coach made it a lifting day.
  if (type === "recovery") return word && ["Push", "Pull", "Legs", "Full", "Upper"].includes(word) ? word : "Easy";
  return word ?? (type === "cardio" ? "Cardio" : "Lift");
}
