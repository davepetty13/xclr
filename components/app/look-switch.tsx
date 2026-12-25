"use client";

import { useState, useTransition } from "react";
import { saveLook } from "@/app/(app)/profile/look-actions";
import { radioKeys } from "@/components/app/a11y";
import { LOOKS, LOOK_LABEL, type Look } from "@/lib/look";

// Dark / Light / Match phone. Changes the screen at once, then saves it to the account.
export function LookSwitch({ initial }: { initial: Look }) {
  const [look, setLook] = useState<Look>(initial);
  const [error, setError] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const [, start] = useTransition();
  const pick = (next: Look) => {
    if (next === look) return;
    setLook(next);
    setError(null);
    // The Home Screen app only re-reads the clock's colour when it opens.
    setMoved(window.matchMedia("(display-mode: standalone)").matches);
    document.documentElement.dataset.theme = next;
    start(async () => {
      try {
        const r = await saveLook(next);
        if (!r.ok) setError(r.error);
      } catch {
        setError("That didn't save. Check your connection and try again.");
      }
    });
  };
  return (
    <div>
      <div role="radiogroup" aria-labelledby="look-h" className="seg" onKeyDown={radioKeys(LOOKS, look, pick)}>
        {LOOKS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={look === l} tabIndex={look === l ? 0 : -1} onClick={() => pick(l)}>
            {LOOK_LABEL[l]}
          </button>
        ))}
      </div>
      {moved && !error ? (
        <p role="status" className="pt-2 text-xs text-muted">
          If the clock at the top of your phone looks off, close Xclr and open it again.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="pt-2 text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
