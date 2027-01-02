"use client";

import { useState, type ReactNode } from "react";

// Muscles (the body) or Strength (the charts).
export function ProgressTabs({ muscles, strength }: { muscles: ReactNode; strength: ReactNode }) {
  const [tab, setTab] = useState<"muscles" | "strength">("muscles");
  return (
    <div className="flex flex-col gap-4">
      <div className="seg" role="group" aria-label="Show">
        <button type="button" aria-pressed={tab === "muscles"} onClick={() => setTab("muscles")}>
          Muscles
        </button>
        <button type="button" aria-pressed={tab === "strength"} onClick={() => setTab("strength")}>
          Strength
        </button>
      </div>
      {/* The map stays mounted (it keeps your place); hidden, it draws nothing. */}
      <div hidden={tab !== "muscles"}>{muscles}</div>
      {tab === "strength" ? strength : null}
    </div>
  );
}
