"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveLineMode } from "@/app/(app)/profile/coach-lines/actions";
import { radioKeys } from "@/components/app/a11y";
import { Orb } from "@/components/app/ui";
import { SaveRow } from "@/components/app/profile-ui";
import { LINE_LABEL, LINE_MODES, type LineMode } from "@/lib/coach-lines";

const ABOUT: Record<LineMode, { text: string; say: string | null }> = {
  honest: {
    text: "Good jobs, plus a heads-up when a food is sweet, fried, heavy on fat or low on protein, or your sleep was short.",
    say: "Good protein, 30 g. Iced Spanish latte is on the sweet side. Ask for less sweet next time.",
  },
  cheer: { text: "Good jobs only. No comments on what was in your food.", say: "30 g of protein in one go. Strong pick." },
  off: { text: "Just the log, no comments.", say: null },
};

export function CoachLinesForm({ initial }: { initial: LineMode }) {
  const router = useRouter();
  const [mode, setMode] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = (m: LineMode) => {
    if (busy) return;
    setMode(m);
    setSaved(false);
  };
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const r = await saveLineMode(mode);
      if (r.ok) {
        setSaved(true);
        router.refresh();
      } else setError(r.error);
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    }
    setBusy(false);
  }
  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" aria-label="Coach comments" className="seg" onKeyDown={radioKeys(LINE_MODES, mode, choose)}>
        {LINE_MODES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} tabIndex={mode === m ? 0 : -1} onClick={() => choose(m)}>
            {LINE_LABEL[m]}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="flex flex-col gap-4">
        <p className="text-base text-ink">{ABOUT[mode].text}</p>
        {ABOUT[mode].say ? (
          <div className="flex items-start gap-3 border-t border-hairline pt-4">
            <Orb />
            <p className="min-w-0 pt-0.5 text-sm text-ink">
              <span className="sr-only">Example: </span>
              {ABOUT[mode].say}
            </p>
          </div>
        ) : null}
      </div>
      <p className="text-xs text-muted">Your coach never comments on eating less, or on one weigh-in going up or down.</p>
      <SaveRow busy={busy} error={error} saved={saved} onSave={() => void save()} />
    </div>
  );
}
