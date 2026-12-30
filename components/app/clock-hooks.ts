"use client";

import { useEffect, useRef } from "react";
import { playBeep, soundOn } from "@/lib/beep";

// Two beeps when a clock runs out (null = nothing running).
export function useEndBeep(end: number | null) {
  useEffect(() => {
    if (end == null) return;
    const ms = end - Date.now();
    if (ms <= 0) return;
    const t = setTimeout(() => {
      // A phone that slept wakes late: the moment has passed, stay quiet.
      if (soundOn() && Date.now() - end < 3000) {
        playBeep(true);
        setTimeout(() => playBeep(true), 260);
      }
    }, ms);
    return () => clearTimeout(t);
  }, [end]);
}

// Keep the screen on while a timer shows, where the phone allows it.
export function useScreenOn(on = true) {
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock?.request("screen").then(
        (l) => {
          if (gone) void l.release().catch(() => {});
          else lock.current = l;
        },
        () => {}
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", ask);
      void lock.current?.release().catch(() => {});
      lock.current = null;
    };
  }, [on]);
}
