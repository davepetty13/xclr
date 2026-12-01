"use client";

// The 5-card welcome tour (v3.15). A centred solid sheet over a scrim:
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

const TOTAL = 5;
const SWIPE_PX = 50;

// A small frosted card inside the picture area.
function MiniCard({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`glass absolute !rounded-2xl px-3 py-2.5 ${className}`}>{children}</div>;
}

function Stage({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-[330px] shrink-0 overflow-hidden rounded-[20px]"
      style={{ background: "radial-gradient(70% 70% at 50% 30%, var(--card) 0, var(--figure-stage) 100%)" }}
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
        <div className="font-display text-[22px] font-bold tracking-[0.24em] text-ink">XCLR</div>
        <div className="text-[13px] text-muted">Your coach for food, training &amp; your Watch</div>
      </div>
    </Stage>
  );
}

function TodayPicture() {
  return (
    <Stage>
      <MiniCard className="inset-x-[22px] top-10">
        <div className="text-[11px] text-muted">Calories left</div>
        <div className="tnum font-display text-[38px] font-bold text-ink">1,240</div>
        <div className="h-1.5 rounded-[3px] bg-band-track">
          <div className="h-1.5 w-[48%] rounded-[3px] bg-green" />
        </div>
        <div className="tnum mt-2 flex gap-[18px] text-[11px] text-muted">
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
        <div className="text-xs text-muted">Day 2 · Push · 55 min</div>
      </MiniCard>
    </Stage>
  );
}

function Bubble({ me, children }: { me?: boolean; children: ReactNode }) {
  return (
    <div
      className={`max-w-[80%] rounded-2xl px-3 py-[9px] text-[13px] shadow-card ${
        me ? "self-end bg-ink text-card" : "self-start bg-card text-ink"
      }`}
    >
      {children}
    </div>
  );
}

function FoodPicture() {
  return (
    <Stage>
      <div className="absolute inset-4 flex flex-col justify-center gap-2">
        <Bubble me>2 eggs, garlic rice and longganisa</Bubble>
        <Bubble>
          Logged breakfast: 2 eggs, 1 cup garlic rice, 2 longganisa · 720 kcal · 34 g protein. <u>Undo</u>
        </Bubble>
        <Bubble me>📷 Or snap a photo of your plate</Bubble>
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
  const chip = "whitespace-nowrap rounded-lg border border-control-border px-2.5 py-1.5 text-[11px] font-bold text-ink";
  return (
    <Stage>
      <MiniCard className="inset-x-5 top-6">
        <div className="flex justify-between">
          <b className="text-sm text-ink">Goblet squat</b>
          <span className="tnum text-xs text-muted">3 × 12 · 12 kg</span>
        </div>
        <div className="my-2 flex h-[120px] items-center justify-center overflow-hidden rounded-xl bg-[var(--figure-stage)] py-1.5">
          <SquatStill />
        </div>
        <div className="flex gap-1.5 overflow-hidden">
          <span className={chip}>▶ Watch how</span>
          <span className={chip}>Show move</span>
          <span className="tnum whitespace-nowrap rounded-lg bg-green-soft px-2.5 py-1.5 text-[11px] font-bold text-green">12 kg × 12 ✓</span>
        </div>
      </MiniCard>
      <MiniCard className="inset-x-5 top-[262px]">
        <div className="text-xs text-ink">
          <b>Edit day…</b> · <b>At home today</b> · <b>+ Add activity</b>
        </div>
      </MiniCard>
    </Stage>
  );
}

function SetupPicture() {
  const rows = [
    { top: "top-10", title: "Watch & phone sync", hint: "Apple Watch · Garmin · 1 minute" },
    { top: "top-[120px]", title: "Reminders", hint: "Meals, today’s session, weekly review" },
    { top: "top-[200px]", title: "Weekly review · Sundays", hint: "Your coach suggests changes — you approve" },
  ];
  return (
    <Stage>
      {rows.map((r) => (
        <MiniCard key={r.title} className={`inset-x-[22px] ${r.top}`}>
          <div className="text-xs font-bold text-ink">{r.title}</div>
          <div className="text-xs text-muted">{r.hint}</div>
        </MiniCard>
      ))}
    </Stage>
  );
}

const CARDS: { title: string; body: string; picture: () => JSX.Element; next: string }[] = [
  {
    title: "Welcome to Xclr",
    body: "A 30-second tour of the basics. You can replay it any time from Profile.",
    picture: WelcomePicture,
    next: "Start",
  },
  {
    title: "Today: your day at a glance",
    body: "Calories left, protein, steps and today’s session — all on one screen. Tap anything to see more.",
    picture: TodayPicture,
    next: "Next",
  },
  {
    title: "Log food by just saying it",
    body: "Type what you ate in Coach — “2 eggs and garlic rice” — or snap a photo. Your usual meals become one tap.",
    picture: FoodPicture,
    next: "Next",
  },
  {
    title: "Train: follow your plan",
    body: "Log each set, see the move with Show move, or Watch how on YouTube. Change the day or train at home any time.",
    picture: TrainPicture,
    next: "Next",
  },
  {
    title: "Set it once, then relax",
    body: "Connect your Watch, turn on reminders, and get a weekly review every Sunday.",
    picture: SetupPicture,
    next: "Let’s go",
  },
];

// onClose runs for every way out: Skip, Escape, "Let's go", and the two
// shortcut buttons on the last card (those also navigate).
export function WelcomeTour({ onClose }: { onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const touch = useRef<{ x: number; y: number } | null>(null);

  const last = step === TOTAL - 1;
  const goNext = () => (last ? closeRef.current() : setStep((s) => Math.min(TOTAL - 1, s + 1)));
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
    if (mounted) nextRef.current?.focus();
  }, [mounted]);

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
        aria-label={`Quick tour, ${step + 1} of ${TOTAL}`}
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
        className="pop fixed inset-x-3.5 top-1/2 z-40 mx-auto flex h-[min(714px,calc(100dvh-28px))] w-auto max-w-[362px] -translate-y-1/2 flex-col gap-3.5 overflow-y-auto !rounded-[28px] px-[18px] pb-5 pt-[18px] outline-none"
      >
        <div className="flex items-center justify-between">
          <span className="tnum text-xs font-bold tracking-[0.08em] text-muted">
            QUICK TOUR · {step + 1} OF {TOTAL}
          </span>
          <button
            type="button"
            onClick={() => closeRef.current()}
            className="-mr-2 inline-flex min-h-[40px] min-w-[40px] items-center justify-center px-2 text-[13px] font-semibold text-ink underline"
          >
            Skip
          </button>
        </div>

        <div key={step} aria-live="polite" className="tour-in flex flex-col gap-3.5">
          <Picture />
          <h2 className="font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em] text-ink">{card.title}</h2>
          <p className="text-[15px] leading-normal text-band-secondary">{card.body}</p>
          {last ? (
            <div className="flex gap-2">
              <Link
                href="/profile/health-sync"
                onClick={() => closeRef.current()}
                className="btn-secondary min-h-[40px] flex-1 px-3 text-[13px]"
              >
                Connect Watch
              </Link>
              <Link
                href="/profile/notifications"
                onClick={() => closeRef.current()}
                className="btn-secondary min-h-[40px] flex-1 px-3 text-[13px]"
              >
                Turn on reminders
              </Link>
            </div>
          ) : null}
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
            className="btn-primary btn-primary-green min-h-[48px] !rounded-xl px-[22px] text-[15px]"
          >
            {card.next}
          </button>
        </div>
      </section>
    </>,
    document.body
  );
}
