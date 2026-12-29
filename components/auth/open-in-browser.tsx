"use client";

import Link from "next/link";
import { useState } from "react";
import { XclrMark } from "@/components/auth/xclr-mark";
import { chromeLink, type InApp } from "@/lib/in-app-browser";

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older in-app browsers refuse the line above but still allow this one.
    const back = document.activeElement as HTMLElement | null;
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    box.remove();
    back?.focus({ preventScroll: true });
    return ok;
  }
}

// Shown instead of "Continue with Google" inside Facebook, Messenger and similar.
export function OpenInBrowser({ where }: { where: InApp }) {
  const [msg, setMsg] = useState<string | null>(null);
  const url = `${window.location.origin}/login`;
  const android = where.phone === "android";
  const browser = android ? "Chrome" : where.phone === "iphone" ? "Safari" : "your browser";

  const steps = [
    "Tap the menu (three dots)",
    where.phone === "iphone" ? "Tap “Open in external browser” or “Open in Safari”" : "Tap “Open in browser”",
    "Tap Continue with Google",
  ];

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-sm flex-col justify-center gap-3.5 px-[22px] py-8">
      <XclrMark />
      <h1 className="font-display text-3xl font-bold tracking-[-0.02em] text-ink">Open Xclr in {browser}</h1>
      <p className="text-base text-muted">
        You&rsquo;re inside {where.app ? `${where.app}’s browser` : "another app’s browser"}. Google doesn&rsquo;t allow sign-in here.
      </p>
      {android ? (
        <a href={chromeLink(url)} className="btn-primary btn-lg mt-2 w-full">
          Open in Chrome
        </a>
      ) : (
        <ol className="rows">
          {steps.map((s, i) => (
            <li key={s} className="row gap-3 text-base text-ink">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-ink font-display text-sm font-bold text-paper">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">{s}</span>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        onClick={async () => setMsg((await copy(url)) ? `Copied. Paste it in ${android ? "Chrome" : "Safari or Chrome"}.` : "Couldn’t copy. Press and hold the address below.")}
        className={`${android ? "btn-secondary" : "btn-primary"} btn-lg w-full`}
      >
        Copy link
      </button>
      <p role="status" className="min-h-[20px] text-sm font-semibold text-ink">
        {msg}
      </p>
      <p className="text-sm text-muted">
        {android ? "Nothing opened?" : "No menu?"} Copy the link and paste it in {android ? "Chrome" : "Safari or Chrome"}:{" "}
        <span className="select-all break-all text-ink">{url}</span>
      </p>
      <p className="text-sm text-muted">
        New here?{" "}
        <Link href="/guide" className="inline-flex min-h-[44px] items-center font-semibold text-ink underline">
          How to get started
        </Link>
      </p>
    </main>
  );
}
