import Link from "next/link";
import { Check } from "@/components/app/ui";

export type DayOption = {
  id: string;
  index: number;
  word: string; // "Push"
  name: string; // "Day 4 · Push"
  status: "done" | "skipped" | "rest" | "off" | null; // off = not this week
};

const STATUS_TEXT: Record<NonNullable<DayOption["status"]>, string> = {
  done: "done",
  skipped: "skipped",
  rest: "rest day",
  off: "not this week",
};

// The week as seven buttons: number + one short word. Done days carry a green
// tick; skipped, rest and "not this week" days are quieter.
export function DayPicker({ days, selectedId }: { days: DayOption[]; selectedId: string }) {
  return (
    <nav aria-label="Days this week" className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] max-[359px]:gap-1">
      {days.map((d) => {
        const on = d.id === selectedId;
        const quiet = d.status === "skipped" || d.status === "rest" || d.status === "off";
        return (
          <Link
            key={d.id}
            href={`/workout?day=${d.id}`}
            scroll={false}
            replace
            aria-current={on ? "true" : undefined}
            aria-label={`${d.name}${d.status ? `, ${STATUS_TEXT[d.status]}` : ""}`}
            className={`flex h-[54px] min-w-[36px] flex-1 flex-col items-center justify-center rounded-control ${
              on ? "bg-ink text-paper" : `border border-control-border ${quiet ? "text-muted" : "text-ink"}`
            }`}
          >
            <span className="tnum flex h-6 items-center font-display text-base font-bold">
              {d.status === "done" ? (
                <span className={on ? "" : "text-green"}>
                  <Check />
                </span>
              ) : (
                d.index
              )}
            </span>
            <span className={`text-2xs ${d.status === "skipped" ? "line-through" : ""}`}>{d.word}</span>
          </Link>
        );
      })}
    </nav>
  );
}
