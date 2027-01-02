// The muscles the map can show, in the order the list uses. Shared by the
// server count and the 3D figure, so keep it free of the exercise library.
export const PARTS = ["Shoulders", "Chest", "Back", "Biceps", "Triceps", "Core", "Glutes", "Quads", "Hamstrings", "Calves"] as const;
export type Part = (typeof PARTS)[number];

export type PartWork = {
  part: Part;
  sets: number;
  last: string | null; // day, YYYY-MM-DD
  exercises: { name: string; sets: number; last: string }[];
};
export type MuscleWeek = {
  today: string;
  work: PartWork[];
  timed: boolean; // cardio or stretching was logged, and isn't counted
  unknown: string[]; // strength exercises we can't place on the body
};

// "Today", "Yesterday", or the weekday (the map never goes back further than 6 days).
export function dayWord(day: string, today: string): string {
  const gap = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
  if (gap <= 0) return "Today";
  if (gap === 1) return "Yesterday";
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}
export const setsWord = (n: number) => `${n} set${n === 1 ? "" : "s"}`;
