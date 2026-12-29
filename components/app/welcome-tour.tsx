"use client";

// The 6-card welcome tour (v3.15, refreshed in v4.5). A centred solid sheet over a scrim:
// Skip / Escape close it, Next / Start / "Let's go" step through, swipe left
// or right on a phone, ← → on a keyboard. The pictures are small static
// drawings built from the app's own styles — no screenshots, no network, no AI.
// Load it through components/app/tour-launchers.tsx (lazy), not directly.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "@/components/app/a11y";
import { XclrMark } from "@/components/auth/xclr-mark";
import { matchMotion } from "@/lib/motion/match";
import { poseToSvg, stillTime, viewBoxOf } from "@/lib/motion/rig";

const SWIPE_PX = 50;

// A small frosted card inside the picture area.
function MiniCard({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`absolute rounded-control border border-hairline bg-paper px-3 py-2.5 ${className}`}>{children}</div>;
}

function Stage({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-[330px] shrink-0 overflow-hidden rounded-tile"
      style={{ background: "radial-gradient(70% 70% at 50% 30%, var(--figure-stage-top) 0, var(--figure-stage) 100%)" }}
    >
      {children}
    </div>
  );
}

function WelcomePicture() {
  return (
    <Stage>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5">
        <XclrMark size={76} />
        <div className="font-display text-xl font-bold tracking-[0.24em] text-ink">XCLR</div>
        <div className="text-xs text-muted">Your coach for food and training</div>
      </div>
    </Stage>
  );
}

function TodayPicture() {
  return (
    <Stage>
      <MiniCard className="inset-x-[22px] top-10">
        <div className="text-xs text-muted">Calories left</div>
        <div className="tnum font-display text-3xl font-bold text-ink">1,240</div>
        <div className="h-1.5 rounded-full bg-track">
          <div className="h-1.5 w-[48%] rounded-full bg-green" />
        </div>
        <div className="tnum mt-2 flex gap-[18px] text-xs text-muted">
          <span>
            Eaten <b className="text-ink">1,160</b>
          </span>
          <span>
            Protein <b className="text-ink">92 g</b>
          </span>
          <span>
            Steps <b className="text-ink">8,412</b>
          </span>
        </div>
      </MiniCard>
      <MiniCard className="inset-x-[22px] top-[200px]">
        <div className="text-xs font-bold text-ink">Today’s session</div>
        <div className="text-xs text-muted">Day 2 · Push · 6 exercises</div>
      </MiniCard>
    </Stage>
  );
}

function Bubble({ me, children }: { me?: boolean; children: ReactNode }) {
  return (
    <div
      className={`max-w-[80%] rounded-control px-3 py-[9px] text-xs ${
 me ? "self-end bg-ink text-paper" : "self-start border border-hairline bg-paper text-ink"
 }`}
    >
      {children}
    </div>
  );
}

// A title with one quiet line under it.
function Mini({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-control border border-hairline bg-paper px-3 py-2.5">
      <div className="text-xs font-bold text-ink">{title}</div>
      <div className="text-xs text-muted">{children}</div>
    </div>
  );
}

function FoodPicture() {
  return (
    <Stage>
      <div className="absolute inset-4 flex flex-col justify-center gap-2">
        <Bubble me>2 eggs and garlic rice</Bubble>
        <Bubble>Logged breakfast. 1,240 calories left.</Bubble>
        <div className="grid grid-cols-2 gap-2">
          <Mini title="Photo">Snap your plate</Mini>
          <Mini title="Scan">Barcode on the pack</Mini>
        </div>
        <Mini title="Your recipes">Chicken batch · log 150 g</Mini>
      </div>
    </Stage>
  );
}

function CoachPicture() {
  return (
    <Stage>
      <div className="absolute inset-4 flex flex-col justify-center gap-2">
        <Bubble me>I sprained my ankle. No running for 4 weeks.</Bubble>
        <Bubble>Save to your coach notebook?</Bubble>
        <span className="self-start rounded-control bg-green-soft px-2.5 py-1.5 text-xs font-bold text-green">Saved to your coach notebook</span>
        <Mini title="Coach notebook">No burpees · Travelling next week</Mini>
        <Mini title="Weekly review · Mondays">Your coach suggests changes, you approve</Mini>
      </div>
    </Stage>
  );
}

// A still frame of the app's own drawn goblet squat (the same figure as
// "Show move"), so the picture matches what they'll see in Train.
function SquatStill() {
  const art = useMemo(() => {
    const m = matchMotion("Goblet squat");
    return m ? { box: viewBoxOf(m), svg: poseToSvg(m, stillTime(m)) } : null;
  }, []);
  if (!art) return null;
  return (
    <svg viewBox={art.box} className="h-full" aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: art.svg }} />
    </svg>
  );
}

function TrainPicture() {
  const chip = "whitespace-nowrap rounded-control border border-control-border px-2.5 py-1.5 text-xs font-bold text-ink";
  return (
    <Stage>
      <MiniCard className="inset-x-5 top-6">
        <div className="flex justify-between">
          <b className="text-sm text-ink">Goblet squat</b>
          <span className="tnum text-xs text-muted">3 × 12 · 12 kg</span>
        </div>
        <div className="my-2 flex h-[120px] items-center justify-center overflow-hidden rounded-control bg-[var(--figure-stage)] py-1.5">
          <SquatStill />
        </div>
        <div className="flex gap-1.5 overflow-hidden">
          <span className={chip}>Follow along</span>
          <span className="tnum whitespace-nowrap rounded-control bg-green-soft px-2.5 py-1.5 text-xs font-bold text-green">12 kg × 12 ✓</span>
        </div>
      </MiniCard>
      <MiniCard className="inset-x-5 top-[262px]">
        <div className="text-xs text-ink">
          <b>Rest 1:30</b> · <b>Train at home</b> · <b>Edit this day</b>
        </div>
      </MiniCard>
    </Stage>
  );
}

function SetupPicture() {
  return (
    <Stage>
      <div className="absolute inset-4 flex flex-col justify-center gap-2.5">
        <Mini title="Reminders">Meals, today’s session, weekly review</Mini>
        <Mini title="Share your workout">Your sets on your own photo, when you finish</Mini>
        <Mini title="Watch and phone sync">Optional. Takes a few steps to set up</Mini>
      </div>
    </Stage>
  );
}

const CARDS: { title: string; body: string; picture: () => JSX.Element; next: string }[] = [
  {
    title: "Welcome to Xclr",
    body: "A 30-second tour of the basics. You can replay it any time: tap your photo or initial, top right. Prefer a light screen? That switch is there too.",
    picture: WelcomePicture,
    next: "Start",
  },
  {
    title: "Today: your day at a glance",
    body: "Calories left, protein and today’s session, all on one screen. Steps show up too once you connect a Watch or phone.",
    picture: TodayPicture,
    next: "Next",
  },
  {
    title: "Four ways to log food",
    body: "Tell your coach what you ate, snap a photo, or scan the barcode. Cooked a big batch? Save it as a recipe and log any portion.",
    picture: FoodPicture,
    next: "Next",
  },
  {
    title: "Train: follow your plan",
    body: "Tap Start workout and log each set. The rest timer starts by itself. Not sure how? Tap Follow along or Video. No gym today? Switch on Train at home.",
    picture: TrainPicture,
    next: "Next",
  },
  {
    title: "Tell your coach once",
    body: "Injured? Turn on health notes, then say it in Coach. It asks before saving, then plans around it. Travelling, or hate an exercise? Add it to your Coach notebook, at the bottom of Train.",
    picture: CoachPicture,
    next: "Next",
  },
  {
    title: "One last thing",
    body: "Turn on reminders so you don’t forget to log. You can connect a Watch later: tap your photo or initial, top right.",
    picture: SetupPicture,
    next: "Let’s go",
  },
];

// onClose runs for every way out: Skip, Escape, "Let's go", and the
// reminders button on the last card (it also navigates).
export function WelcomeTour({ onClose }: { onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const touch = useRef<{ x: number; y: number } | null>(null);

  const last = step === CARDS.length - 1;
  const goNext = () => (last ? closeRef.current() : setStep((s) => Math.min(CARDS.length - 1, s + 1)));
  const goBack = () => setStep((s) => Math.max(0, s - 1));
  const nav = useRef({ goNext, goBack });
  nav.current = { goNext, goBack };

  useEffect(() => {
    setMounted(true);
    const back = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nav.current.goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        nav.current.goBack();
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      back?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (mounted) nextRef.current?.focus({ preventScroll: true });
  }, [mounted]);
  // A small phone scrolls inside the card: each card starts at its picture.
  useEffect(() => {
    if (dialogRef.current) dialogRef.current.scrollTop = 0;
  }, [step]);

  useFocusTrap(dialogRef, mounted);

  if (!mounted) return null;
  const card = CARDS[step];
  const Picture = card.picture;

  return createPortal(
    <>
      <div aria-hidden="true" className="fixed inset-0 z-30 bg-scrim" />
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Quick tour, ${step + 1} of ${CARDS.length}`}
        tabIndex={-1}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current = t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
          // Swipe left = next (but never closes the tour); right = back.
          if (dx < 0) {
            if (!last) goNext();
          } else goBack();
        }}
        className="pop fixed inset-x-3.5 top-1/2 z-40 mx-auto flex h-[min(714px,calc(100dvh-28px))] w-auto max-w-[362px] -translate-y-1/2 flex-col gap-3.5 overflow-y-auto !rounded-card px-[18px] pb-5 pt-[18px] outline-none"
      >
        <div className="flex items-center justify-between">
          <span className="tnum text-xs font-semibold text-muted">
            Quick tour · {step + 1} of {CARDS.length}
          </span>
          <button
            type="button"
            onClick={() => closeRef.current()}
            className="-mr-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-sm font-semibold text-ink underline"
          >
            Skip
          </button>
        </div>

        <div aria-live="polite">
          <div key={step} className="tour-in flex flex-col gap-3.5">
          <Picture />
          <h2 className="font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-ink">{card.title}</h2>
          <p className="text-sm leading-normal text-muted">{card.body}</p>
          {last ? (
            <div className="flex gap-2">
              <Link
                href="/profile/notifications"
                onClick={() => closeRef.current()}
                className="btn-secondary min-h-[44px] flex-1 px-3 text-sm"
              >
                Turn on reminders
              </Link>
            </div>
          ) : null}
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between">
          <div className="flex gap-[5px]" aria-hidden="true">
            {CARDS.map((c, i) => (
              <span
                key={c.title}
                className={`h-[7px] rounded ${i === step ? "w-[18px] bg-ink" : "w-[7px] bg-tour-dot"}`}
              />
            ))}
          </div>
          <button
            ref={nextRef}
            type="button"
            onClick={goNext}
            className="btn-primary min-h-[48px] !rounded-control px-[22px] text-sm"
          >
            {card.next}
          </button>
        </div>
      </section>
    </>,
    document.body
  );
}
