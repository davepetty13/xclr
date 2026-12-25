import type { Metadata } from "next";
import type { ReactNode } from "react";
import { XclrMark } from "@/components/auth/xclr-mark";

// Public "Get started" page (no sign-in: see middleware.ts). Static — send the
// link with an invite. Link previews use the root opengraph-image poster.
export const metadata: Metadata = {
  title: "Get started · Xclr",
  description: "Set up Xclr in 5 minutes — sign in, add to Home Screen, reminders and Watch sync.",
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
    title: "Open Xclr in Safari",
    body: (
      <>
        Go to <b>xclr.vercel.app</b> and tap <b>Continue with Google</b>.
      </>
    ),
    extra: <Chip>Use Safari on iPhone</Chip>,
  },
  {
    title: "Add it to your Home Screen",
    body: (
      <>
        Tap <b>Share</b> (the square with the arrow) → <b>Add to Home Screen</b> → <b>Add</b>. Open Xclr from that
        icon from now on — reminders only work this way.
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
        About 3 minutes: your goals, body, sports, schedule and equipment. Your coach builds your first program — it
        takes about a minute.
      </>
    ),
  },
  {
    title: "Turn on reminders",
    body: (
      <>
        <b>Your initial (top right) → Notifications</b> → switch on <b>Allow on this phone</b> → <b>Allow</b>.
      </>
    ),
  },
  {
    title: "Connect your Watch (optional)",
    body: (
      <>
        <b>Your initial (top right) → Watch and phone sync</b> → <b>Copy my key</b> → <b>Add the shortcut</b>, paste the key,
        run it once and tap <b>Allow</b>. Then add 3 automations.
      </>
    ),
    extra: <Chip>Garmin? Turn on Apple Health in Garmin Connect first</Chip>,
  },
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
            Everything you need, step by step. Xclr is invite-only — ask Dave first.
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
                <p className="text-sm leading-normal text-muted">{s.body}</p>
                {s.extra}
              </div>
            </li>
          ))}
        </ol>

        <section aria-labelledby="every-day-h" className="mt-1.5 flex flex-col gap-2 rounded-tile bg-segment p-4 text-ink">
          <h2 id="every-day-h" className="font-display text-lg font-bold">
            Every day
          </h2>
          <ul className="text-sm leading-[1.6] text-ink">
            <li>
              • <b>Food:</b> type it in Coach — “adobo and 1 cup rice”
            </li>
            <li>
              • <b>Train:</b> open today’s session, log your sets
            </li>
            <li>
              • <b>Stuck on a move?</b> Show move or Video
            </li>
            <li>
              • <b>Sundays:</b> check your weekly review
            </li>
          </ul>
        </section>

        <p className="mt-1.5 text-center text-xs text-muted">Questions? Message Dave. Xclr isn’t a medical service.</p>
      </main>
    </div>
  );
}
