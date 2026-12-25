"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveRest } from "@/app/(app)/profile/look-actions";
import { Switch } from "@/components/app/switch";
import { SaveRow } from "@/components/app/profile-ui";
import { REST_MAX, REST_MIN, mmss, type RestPrefs } from "@/lib/look";

const QUICK = [60, 90, 120, 180];

// You → Rest timer: start by itself after every set, and how long.
export function RestForm({ initial }: { initial: RestPrefs }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = (p: Partial<RestPrefs>) => {
    setV((x) => ({ ...x, ...p }));
    setSaved(false);
  };
  const bump = (d: number) => set({ seconds: Math.min(REST_MAX, Math.max(REST_MIN, v.seconds + d)) });
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const r = await saveRest(v);
      if (r.ok) {
        setSaved(true);
        router.refresh();
      } else setError(r.error);
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-base font-semibold text-ink">Start after every set</p>
          <p className="text-xs text-muted">Off means you go straight to the next set.</p>
        </div>
        <Switch on={v.auto} label="Start the rest timer after every set" onChange={(on) => set({ auto: on })} />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-5">
        <p className="text-base font-semibold text-ink">Default rest</p>
        <span className="flex items-center">
          <button type="button" aria-label="15 seconds less" onClick={() => bump(-15)} className="grid h-12 w-12 place-items-center rounded-control bg-segment font-display text-xl font-semibold text-ink">
            −
          </button>
          <span aria-live="polite" className="tnum w-[72px] text-center font-display text-xl font-bold text-ink">
            {mmss(v.seconds)}
          </span>
          <button type="button" aria-label="15 seconds more" onClick={() => bump(15)} className="grid h-12 w-12 place-items-center rounded-control bg-segment font-display text-xl font-semibold text-ink">
            +
          </button>
        </span>
      </div>
      <div role="group" aria-label="Common rests" className="seg">
        {QUICK.map((s) => (
          <button key={s} type="button" aria-pressed={v.seconds === s} onClick={() => set({ seconds: s })} className="tnum">
            {mmss(s)}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        It beeps when the rest is up while Xclr is open. With the phone locked it can&apos;t beep, but the time stays right.
      </p>
      <SaveRow busy={busy} error={error} saved={saved} onSave={() => void save()} />
    </div>
  );
}
