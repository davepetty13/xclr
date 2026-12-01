"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { markTourSeen } from "@/app/(app)/tour-actions";

// The tour (and the drawn squat it shows) loads only when it's opened.
const WelcomeTour = dynamic(() => import("@/components/app/welcome-tour").then((m) => m.WelcomeTour), {
  ssr: false,
});

// Closed once on this page load → never reopen it before the server catches up.
let closedThisVisit = false;

// Today renders this only while profiles.tour_seen_at is empty. Every way out
// (Skip, Escape, "Let's go", the shortcut buttons) marks it seen.
export function AutoTour() {
  const [open, setOpen] = useState(() => !closedThisVisit);
  if (!open) return null;
  return (
    <WelcomeTour
      onClose={() => {
        closedThisVisit = true;
        setOpen(false);
        void markTourSeen().catch(() => null);
      }}
    />
  );
}

// Profile → "Take the tour": replay any time. Doesn't touch the server.
export function TakeTourRow() {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen(true)}
        className="glass flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2 text-left text-ink"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Take the tour</span>
          <span className="block text-xs text-muted">A 30-second look at the basics</span>
        </span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      {open ? (
        <WelcomeTour
          onClose={() => {
            setOpen(false);
            btnRef.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}
