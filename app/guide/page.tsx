import type { Metadata } from "next";
import type { ReactNode } from "react";
import { XclrMark } from "@/components/auth/xclr-mark";

// Public "Get started" page (no sign-in: see middleware.ts). Static — send the
// link with an invite. Link previews use the root opengraph-image poster.
export const metadata: Metadata = {
  title: "Get started · Xclr",
  description: "Set up Xclr in 5 minutes: sign in, add to Home Screen, reminders, and everything it can do.",
};

export const dynamic = "force-static";

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex min-h-8 items-center self-start rounded-control bg-segment px-2.5 text-xs font-semibold text-ink">
      {children}
    </span>
  );
}

const STEPS: { title: string; body: ReactNode; extra?: ReactNode }[] = [
  {
    title: "Get invited",
    body: <>Send Dave the Gmail you’ll sign in with. He adds you to the list.</>,
  },
  {
    title: "Open Xclr in Safari or Chrome",
    body: (
      <>
        Go to <b>xclr.vercel.app</b> and tap <b>Continue with Google</b>. Not inside Facebook or Messenger: Google
        doesn’t allow sign-in there.
      </>
    ),
    extra: (
      <div className="flex flex-wrap gap-1.5">
        <Chip>iPhone: Safari</Chip>
        <Chip>Android: Chrome</Chip>
      </div>
    ),
  },
  {
    title: "Add it to your Home Screen",
    body: (
      <>
        Tap <b>Share</b> (the square with the arrow) → <b>Add to Home Screen</b> → <b>Add</b>. Open Xclr from that
        icon from now on. Reminders only work this way.
      </>
    ),
    extra: (
      <div className="flex flex-wrap gap-1.5">
        <Chip>Share</Chip>
        <Chip>Add to Home Screen</Chip>
        <Chip>Add</Chip>
      </div>
    ),
  },
  {
    title: "Answer a few questions",
    body: (
      <>
        About 3 minutes: your goals, body, sports, schedule and equipment. Your coach then builds your first
        program, which takes about a minute.
      </>
    ),
  },
  {
    title: "Turn on reminders",
    body: (
      <>
        <b>Your photo or initial (top right) → Notifications</b> → switch on <b>Allow on this phone</b> → <b>Allow</b>.
      </>
    ),
  },
];

const CAN_DO: { title: string; body: ReactNode }[] = [
  { title: "Log food", body: <>Type it in <b>Coach</b>, like “adobo and 1 cup rice”, or snap a photo.</> },
  { title: "Scan a barcode", body: <><b>Food → Scan</b>, for packed food. If a product isn’t found, type it instead.</> },
  { title: "Save a recipe", body: <><b>Food → New recipe</b>. List what went in once, then log any portion by weight.</> },
  { title: "Train", body: <>Tap <b>Start workout</b> and log your sets. The rest timer starts by itself.</> },
  { title: "Stuck on a move?", body: <><b>Follow along</b>, <b>Show move</b> or <b>Video</b>.</> },
  { title: "No gym today?", body: <><b>Train → Train at home</b> swaps in home versions, just for that day.</> },
  { title: "Injured?", body: <>Turn on health notes (your photo or initial → <b>Health and injuries</b>), then tell <b>Coach</b>. It asks before saving, then plans around it.</> },
  { title: "Travelling, or hate an exercise?", body: <>Add it in <b>Train → Coach notebook</b>. Your coach reads it before every plan.</> },
  { title: "Share it", body: <>Finish a workout, then tap <b>Share workout</b> in <b>Train</b>. Older ones are in <b>Train → History</b>.</> },
  { title: "Mondays", body: <>Check your weekly review. Nothing changes until you approve.</> },
];

export default function GuidePage() {
  return (
    <div className="pb-10">
      <header className="relative overflow-hidden bg-night text-night-text">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-[60px] h-[280px] w-[280px]"
          style={{ background: "radial-gradient(closest-side, var(--guide-glow), transparent)" }}
        />
        <div className="relative mx-auto w-full max-w-md px-[22px] pb-[26px] pt-7">
          <div className="flex items-center gap-2.5">
            <XclrMark size={34} />
            <span className="font-display font-bold tracking-[0.24em]">XCLR</span>
          </div>
          <h1 className="mb-1.5 mt-[22px] font-display text-3xl font-extrabold leading-none tracking-[-0.04em]">
            Get started
            <br />
            <span className="text-[var(--orb-mid)]">in 5 minutes.</span>
          </h1>
          <p className="text-sm text-night-muted">
            Everything you need, step by step. Xclr is invite-only, so ask Dave first.
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-col gap-3 px-[22px] py-[18px]">
        <ol className="flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid grid-cols-[40px_1fr] gap-3 border-t border-hairline py-4 first:border-t-0">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-control bg-ink font-display text-lg font-bold text-paper"
              >
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-col gap-1.5">
                <h2 className="text-base font-bold text-ink">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                </h2>
                <p className="text-sm leading-normal text-muted [&_b]:text-ink">{s.body}</p>
                {s.extra}
              </div>
            </li>
          ))}
        </ol>

        <section aria-labelledby="can-do-h" className="mt-1.5">
          <h2 id="can-do-h" className="pb-2 font-display text-xl font-bold tracking-[-0.02em] text-ink">
            What you can do
          </h2>
          <ul>
            {CAN_DO.map((x) => (
              <li key={x.title} className="border-t border-hairline py-3.5">
                <h3 className="text-base font-bold text-ink">{x.title}</h3>
                <p className="mt-0.5 text-sm leading-normal text-muted [&_b]:text-ink">{x.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="later-h" className="flex flex-col gap-1.5 rounded-tile bg-segment p-4">
          <h2 id="later-h" className="font-display text-lg font-bold text-ink">
            Later, if you want: your Watch
          </h2>
          <p className="text-sm leading-normal text-muted [&_b]:text-ink">
            Skip this on day one. It brings in steps, sleep and calories burned, but takes a few steps to set up. When
            you’re ready: <b>your photo or initial (top right) → Watch and phone sync</b>. Garmin? Turn on Apple Health
            in Garmin Connect first.
          </p>
        </section>

        <p className="mt-1.5 text-center text-xs text-muted">Questions? Message Dave. Xclr isn’t a medical service.</p>
      </main>
    </div>
  );
}
