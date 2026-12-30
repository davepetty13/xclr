"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import type { CardKind, ShareBundle } from "@/lib/share-cards";

const ShareSheet = dynamic(() => import("@/components/app/share-sheet").then((m) => m.ShareSheet), { ssr: false });

// A share button that reads its numbers only when tapped.
export function ShareLoadButton({
  load,
  label,
  ariaLabel,
  tab,
  className,
}: {
  load: () => Promise<{ ok: true; bundle: ShareBundle } | { ok: false; error: string }>;
  label: string;
  ariaLabel?: string;
  tab: CardKind;
  className: string;
}) {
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
      const r = await load();
      if (r.ok) setBundle(r.bundle);
      else setError(r.error);
    } catch {
      setError("Couldn't load it. Check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <>
      <button ref={ref} type="button" aria-haspopup="dialog" aria-disabled={busy} aria-label={busy ? "Loading the share card" : ariaLabel} onClick={() => void open()} className={className}>
        {busy ? "Loading…" : label}
      </button>
      <span role="status" className="sr-only">
        {busy ? "Loading the share card" : ""}
      </span>
      {error ? (
        <p role="alert" className="w-full text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
      {bundle ? <ShareSheet bundle={bundle} initialTab={tab} onClose={close} /> : null}
    </>
  );
}
