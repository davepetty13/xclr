"use client";

import { useEffect, useState } from "react";
import { Glow } from "@/components/app/aurora";

// What's on the page until the first screen is ready; it keeps the logo up.
export function OpeningHold() {
  return (
    <main data-app-loading aria-busy="true" className="min-h-[100dvh]">
      <span className="sr-only" role="status">
        Opening Xclr…
      </span>
    </main>
  );
}

// The moving logo while the app opens. It covers the first load only: as soon
// as the first screen is there it fades out and never comes back.
export function Opening() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let t = 0;
    const check = () => {
      if (t || document.querySelector("[data-app-loading]")) return;
      seen.disconnect();
      t = window.setTimeout(() => setGone(true), 500); // after the fade
    };
    const seen = new MutationObserver(check);
    seen.observe(document.body, { childList: true, subtree: true });
    check();
    return () => {
      seen.disconnect();
      window.clearTimeout(t);
    };
  }, []);
  if (gone) return null;
  return (
    <div className="opening" aria-hidden="true">
      <Glow tone="green" />
      <svg viewBox="0 0 64 64" fill="none" strokeWidth="9" strokeLinecap="round">
        <rect width="64" height="64" rx="15" fill="var(--mark-bg)" />
        <g opacity="0.18">
          <path d="M19 18 L45 46" stroke="var(--mark-green)" />
          <path d="M45 18 L19 46" stroke="var(--mark-ember)" />
        </g>
        <g>
          <path className="draw" pathLength={1} d="M19 18 L45 46" stroke="var(--mark-green)" />
          <path className="draw" pathLength={1} d="M45 18 L19 46" stroke="var(--mark-ember)" />
        </g>
      </svg>
    </div>
  );
}
