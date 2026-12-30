"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useFocusTrap } from "@/components/app/a11y";
import type { WrapUp } from "@/lib/time";

export type PlusFood = { id: string; label: string; serving: string | null };

const icon = (d: ReactNode, tone = "text-green") => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${tone}`}>
    {d}
  </svg>
);

// The + sheet in Coach: everything that isn't typing. "End my day" comes last
// and always asks once, so nothing ends (and no AI runs) by accident.
export function CoachPlus({
  foods,
  wrap,
  wrapDay,
  nextDay,
  onClose,
  onWeight,
  onFood,
  onWrap,
}: {
  foods: PlusFood[];
  wrap: WrapUp | null;
  wrapDay: string; // "Wed, Dec 30"
  nextDay: string;
  onClose: () => void;
  onWeight: () => void;
  onFood: (f: PlusFood) => void;
  onWrap: () => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  useFocusTrap(box);
  useEffect(() => box.current?.focus({ preventScroll: true }), [asking]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = was;
    };
  }, [onClose]);
  const end = wrap?.action === "end";
  const row = "row w-full !justify-start gap-3.5 text-left text-base font-semibold text-ink";

  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-40 bg-scrim" />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className="pop fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[90dvh] max-w-md flex-col overflow-y-auto rounded-b-none px-[22px] pb-[calc(20px+env(safe-area-inset-bottom))] pt-5 outline-none"
      >
        <h2 id={id} className="pb-2 font-display text-xl font-bold tracking-[-0.02em] text-ink">
          {asking ? (end ? `End ${wrapDay}?` : `Summary of ${wrapDay}?`) : "Log something"}
        </h2>
        {asking ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              {end ? `You'll get your day summary. Anything you log after this goes on ${nextDay}.` : "Your coach goes over what went well and what to watch."}
            </p>
            <button type="button" onClick={onWrap} className="btn-primary btn-lg w-full">
              {end ? icon(<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />, "text-paper") : null}
              {end ? "End my day" : "Get my summary"}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="btn-secondary w-full">
              Not yet
            </button>
          </div>
        ) : (
          <>
            <div className="rows">
              <button type="button" onClick={onWeight} className={row}>
                {icon(<path d="M5 4h14v16H5zM9 9a4 4 0 0 1 6 0" />)}
                Weight
              </button>
              <Link href="/food?scan=1" className={row}>
                {icon(<path d="M4 6v12M8 6v12M11 6v12M15 6v12M20 6v12" />)}
                Scan a barcode
              </Link>
            </div>
            {foods.length ? (
              <>
                <h3 id={`${id}-f`} className="pt-4 text-xs font-semibold text-muted">
                  Your usual foods
                </h3>
                <div role="group" aria-labelledby={`${id}-f`} className="rows">
                  {foods.map((f) => (
                    <button key={f.id} type="button" onClick={() => onFood(f)} aria-label={`Log ${f.label}${f.serving ? `, ${f.serving}` : ""}`} className={row}>
                      {icon(<path d="M12 5v14M5 12h14" />)}
                      <span className="min-w-0">
                        {f.label}
                        {f.serving ? <span className="block text-xs font-normal text-muted">{f.serving}</span> : null}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            {wrap ? (
              <div className="mt-3 border-t border-hairline">
                <button type="button" onClick={() => setAsking(true)} className={row}>
                  {icon(<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />, "text-amber")}
                  <span className="min-w-0">
                    {end ? "End my day" : "Day summary"}
                    <span className="block text-xs font-normal text-muted">{end ? "Get your summary" : wrapDay}</span>
                  </span>
                </button>
              </div>
            ) : null}
            <button type="button" onClick={onClose} className="btn-secondary mt-4 w-full">
              Close
            </button>
          </>
        )}
      </div>
    </>,
    document.body
  );
}
