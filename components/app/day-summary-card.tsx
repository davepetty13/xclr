"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { reopenDay } from "@/app/(app)/chat/day-actions";
import { getDayShare } from "@/app/(app)/workout/share-actions";
import { ShareLoadButton } from "@/components/app/share-load-button";
import type { CardRef, ChatCard } from "@/lib/chat-library";
import { prettyDate } from "@/lib/time";

export function DaySummaryCard({ card, cref, undoDate }: { card: Extract<ChatCard, { kind: "day" }>; cref: CardRef | null; undoDate: string | null }) {
  const router = useRouter();
  const [status, setStatus] = useState(card.status);
  // "is open again" shows only right after this Undo, not on every later visit.
  const [undone, setUndone] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  // Ended again with the same numbers: the same card comes back, ended.
  useEffect(() => {
    setStatus(card.status);
    setUndone(false);
  }, [card]);
  useEffect(() => {
    if (undoDate === card.date) setUndone(false);
  }, [undoDate, card.date]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const day = prettyDate(card.date);

  async function undo() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await reopenDay(cref);
      if (r.ok) {
        setStatus("reopened");
        setUndone(true);
        setTimeout(() => note.current?.focus({ preventScroll: true }), 0);
        router.refresh();
      } else setError(r.error);
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <section aria-label={`Summary of ${day}`} className="panel flex w-full flex-col gap-4 p-4">
      <p className="text-sm font-bold text-ink">{day}</p>
      {card.stats.length ? (
        <dl className="grid grid-cols-2 gap-3">
          {card.stats.map((s) => (
            <div key={s.k} className="flex min-w-0 flex-col-reverse justify-end">
              <dt className="text-xs text-muted">{s.k}</dt>
              <dd className="tnum font-display text-2xl font-bold tracking-[-0.02em] text-ink">{s.v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {card.good.length ? <List title="What went well" tone="text-green" items={card.good} /> : null}
      {card.watch.length ? <List title="What to watch" tone="text-amber-text" items={card.watch} /> : null}
      {card.tomorrow ? (
        <div className="border-t border-hairline pt-3">
          <p className="text-xs text-muted">For the next day</p>
          <p className="text-base font-semibold text-ink">{card.tomorrow}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <ShareLoadButton load={() => getDayShare(card.date)} label="Share my day" tab="day" className="btn-primary btn-lg min-w-[130px] flex-1 !px-3.5" />
        {status === "ended" && undoDate === card.date ? (
          <button type="button" aria-disabled={busy} onClick={() => void undo()} className="btn-secondary btn-lg min-w-[90px] flex-1 !px-3.5">
            {busy ? "Opening…" : "Undo"}
          </button>
        ) : null}
      </div>
      <p ref={note} tabIndex={-1} role="status" className={undone ? "text-sm font-semibold text-ink outline-none" : "sr-only"}>
        {undone ? `${day} is open again.` : ""}
      </p>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function List({ title, tone, items }: { title: string; tone: string; items: string[] }) {
  return (
    <div>
      <h3 className={`text-sm font-bold ${tone}`}>{title}</h3>
      <ul className="mt-1 list-disc pl-[18px] text-sm text-ink marker:text-muted">
        {items.map((t, i) => (
          <li key={i} className="py-0.5">
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
