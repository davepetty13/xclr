"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Chevron, RowText } from "@/components/app/ui";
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
        className="row"
      >
        <RowText title="Take the tour" hint="A 30-second look at the basics" />
        <span className="text-muted">
          <Chevron />
        </span>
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
