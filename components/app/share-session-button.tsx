"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import { getSessionShare } from "@/app/(app)/workout/share-actions";
import type { ShareBundle } from "@/lib/share-cards";

const ShareSheet = dynamic(() => import("@/components/app/share-sheet").then((m) => m.ShareSheet), { ssr: false });

// "Share workout" for a workout already finished. The numbers are only read
// when it is tapped, so Train stays quick to open.
export function ShareSessionButton({ sessionId, name }: { sessionId: string; name: string }) {
  const [bundle, setBundle] = useState<ShareBundle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setBundle(null);
    ref.current?.focus();
  }, []);

  const open = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await getSessionShare(sessionId);
      if (r.ok) setBundle(r.bundle);
      else setError(r.error);
    } catch {
      setError("Couldn't load it. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <>
      <button ref={ref} type="button" aria-haspopup="dialog" aria-disabled={busy} aria-label={busy ? "Loading the share card" : `Share workout: ${name}`} onClick={() => void open()} className="btn-text shrink-0 text-sm">
        {busy ? "Loading…" : "Share workout"}
      </button>
      <span role="status" className="sr-only">
        {busy ? "Loading the share card" : ""}
      </span>
      {error ? (
        <p role="alert" className="w-full text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
      {bundle ? <ShareSheet bundle={bundle} initialTab="session" onClose={close} /> : null}
    </>
  );
}
