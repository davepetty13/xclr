"use client";

import { useState } from "react";
import { RepCamera, type CameraSet } from "@/components/app/rep-camera";
import { COUNT_MOVES } from "@/lib/rep-count";

// The rep counter, opened from an exercise. Remembers sound on / off.
const KEY = "xclr-rep-sound";

export function CountReps({ moveKey, title, goal, eachSide, onDone, onClose }: { moveKey: string; title: string; goal: string | null; eachSide: boolean; onDone: (s: CameraSet) => void; onClose: () => void }) {
  const [aloud, setAloud] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== "off";
    } catch {
      return true;
    }
  });
  const move = COUNT_MOVES.find((m) => m.key === moveKey);
  if (!move) return null;
  return (
    <RepCamera
      move={move}
      title={title}
      goal={goal}
      eachSide={eachSide}
      aloud={aloud}
      onAloud={(on) => {
        setAloud(on);
        try {
          localStorage.setItem(KEY, on ? "on" : "off");
        } catch {
          // Private browsing: it still works for this set.
        }
      }}
      onDone={onDone}
      onClose={onClose}
    />
  );
}
