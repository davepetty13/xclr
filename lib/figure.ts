// "Your 3D body": which figure this person sees. Only the look of the figure;
// it never changes the plan, calories or anything the coach reads.
export const FIGURES = ["man", "woman"] as const;
export type Figure = (typeof FIGURES)[number];
export const FIGURE_LABEL: Record<Figure, string> = { man: "Man", woman: "Woman" };

// Saved in profiles.coach_persona.figure. Nothing saved: follow the Body answer.
// Other or no answer: null, and the screen asks.
export function toFigure(persona: unknown, sex: unknown): Figure | null {
  const v = persona && typeof persona === "object" ? (persona as Record<string, unknown>).figure : null;
  if ((FIGURES as readonly unknown[]).includes(v)) return v as Figure;
  return sex === "male" ? "man" : sex === "female" ? "woman" : null;
}
