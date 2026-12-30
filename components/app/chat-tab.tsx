"use client";

import { Glow } from "@/components/app/aurora";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { logFromLibrary, sendChatMessage, type ChatResult } from "@/app/(app)/chat/actions";
import { wrapUpDay } from "@/app/(app)/chat/day-actions";
import { CoachPlus } from "@/components/app/coach-plus";
import { Orb } from "@/components/app/ui";
import { ChatCards, type WeightUnit } from "@/components/app/chat-cards";
import type { ChatCard } from "@/lib/chat-library";
import type { WrapUp } from "@/lib/time";

export type Msg =
  | { role: "user"; text: string }
  | { role: "coach"; id: string | null; text: string; cards: ChatCard[] };

export type QuickChip = { id: string; label: string; serving: string | null };

// This month's AI use, passed only at ≥80% of the limit (never for the owner).
export type CoachUseNote = { pct: number; limited: boolean; message: string };

export function ChatTab({
  userId,
  coachName,
  firstName,
  quickChips,
  initialMessages = [],
  today,
  initialTotals,
  targets,
  unit = "kg",
  coachUse = null,
  wrap,
  wrapDay,
  nextDay,
  undoDate,
  endedDay,
}: {
  userId: string;
  coachName: string;
  firstName: string;
  quickChips: QuickChip[];
  initialMessages?: Msg[];
  today: string;
  initialTotals: { kcal: number; protein: number };
  targets: { kcal: number; protein: number };
  unit?: WeightUnit;
  coachUse?: CoachUseNote | null;
  wrap: WrapUp | null; // End my day / Day summary, when it is time for it
  wrapDay: string;
  nextDay: string;
  undoDate: string | null;
  endedDay: string | null; // "Wed, Dec 30", just ended and nothing logged since
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [plus, setPlus] = useState(false);
  const plusRef = useRef<HTMLButtonElement>(null);
  const closePlus = useCallback(() => {
    setPlus(false);
    setTimeout(() => plusRef.current?.focus({ preventScroll: true }), 0);
  }, []);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState(""); // read out by screen readers
  const sendRef = useRef<HTMLButtonElement>(null);
  const [totals, setTotals] = useState(initialTotals);
  const [error, setError] = useState<string | null>(null);
  // Set when the server says the limit is used up (or it already was on load).
  const [limitMsg, setLimitMsg] = useState<string | null>(coachUse?.limited ? coachUse.message : null);
  const endRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null); // the newest message, when it is a day summary
  const inputRef = useRef<HTMLInputElement>(null);

  // Server totals win after a refresh (e.g. an Undo on a card).
  useEffect(() => {
    setTotals(initialTotals);
  }, [initialTotals.kcal, initialTotals.protein]); // eslint-disable-line react-hooks/exhaustive-deps

  // Composer draft survives a mobile reload / tab switch until sent.
  const draftKey = `xclr-draft-chat-${userId}`;
  const persistReady = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) setInput(raw);
    } catch {
      // ignore
    }
  }, [draftKey]);

  useEffect(() => {
    if (!persistReady.current) {
      persistReady.current = true;
      return;
    }
    try {
      if (input) localStorage.setItem(draftKey, input);
      else localStorage.removeItem(draftKey);
    } catch {
      // storage unavailable — non-fatal
    }
  }, [draftKey, input]);

  useEffect(() => {
    endRef.current?.scrollIntoView();
  }, []);

  function scrollDown() {
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth" }));
  }

  async function run(userText: string, call: () => Promise<ChatResult>) {
    setError(null);
    setMessages((m) => [...m, { role: "user", text: userText }]);
    setBusy(true);
    scrollDown();
    let result: ChatResult;
    try {
      result = await call();
    } catch (err) {
      // The server action itself failed (function timeout / 5xx / dropped
      // connection) — surface it instead of leaving the chat hanging.
      console.error("[chat] action failed", err);
      setBusy(false);
      setError(
        "That took too long and didn't finish. Check Today before resending — your entry may already be logged."
      );
      return;
    }
    setBusy(false);
    if (result.ok) {
      setMessages((m) => [
        ...m,
        { role: "coach", id: result.messageId, text: result.reply, cards: result.cards },
      ]);
      setSaid(`${coachName}: ${result.reply}`);
      setTotals({ kcal: result.kcal_today, protein: result.protein_today });
      router.refresh();
      scrollDown();
    } else if (result.limited) {
      setLimitMsg(result.error);
      scrollDown();
    } else {
      setError(result.error);
    }
  }

  function send(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput("");
    // Send turns back into the camera, so typing keeps the focus.
    if (document.activeElement === sendRef.current) inputRef.current?.focus({ preventScroll: true });
    void run(clean, () => sendChatMessage(clean, "log"));
  }

  function logChip(chip: QuickChip) {
    if (busy) return;
    void run(chip.serving ? `${chip.label} ${chip.serving}` : chip.label, () => logFromLibrary(chip.id, null));
  }

  async function wrapDayUp() {
    if (busy || !wrap) return;
    setError(null);
    setBusy(true);
    scrollDown();
    try {
      const r = await wrapUpDay(wrap);
      if (r.ok) {
        // A summary asked for again moves to the end instead of showing twice.
        setMessages((m) => [...m.filter((x) => !(x.role === "coach" && r.id && x.id === r.id)), { role: "coach", id: r.id, text: r.text, cards: r.cards }]);
        setSaid(`${coachName}: ${r.text} Your day summary is ready.`);
        router.refresh();
      } else {
        setError(r.error);
        if (r.ended || r.stale) router.refresh();
      }
    } catch (err) {
      console.error("[chat] day summary failed", err);
      setError("That didn't go through. Check your connection and try again.");
    }
    setBusy(false);
    // Show a summary from its first line; a long one would hide it.
    requestAnimationFrame(() => (lastRef.current ?? endRef.current)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const kcalLeft = Math.round(targets.kcal - totals.kcal);
  const proteinLeft = Math.round(targets.protein - totals.protein);

  return (
    <main className="flex min-h-[calc(100dvh-5rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] flex-col">
      {/* Stays at the top while the chat scrolls, with its own glow. */}
      <header className="sticky top-0 z-10 mt-[calc(-1*env(safe-area-inset-top))] overflow-hidden bg-paper pt-[env(safe-area-inset-top)]">
        <Glow tone="green" className="!z-0 !h-full" />
        <div className="relative flex min-h-[72px] items-center justify-between gap-3 px-[22px] py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Orb size={34} />
            <div className="min-w-0">
              <h1 className="break-words font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-ink">{coachName}</h1>
              <p className="tnum text-xs text-ink">
                {endedDay
                  ? `${endedDay} ended`
                  : `${kcalLeft >= 0 ? `${kcalLeft.toLocaleString("en-US")} kcal left` : `${(-kcalLeft).toLocaleString("en-US")} kcal over`} · ${
                      proteinLeft > 0 ? `${proteinLeft} g protein to go` : "protein done"
                    }`}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-4 px-[22px] pb-4 pt-2">
        {messages.length === 0 ? (
          <div className="flex items-start gap-3">
            <Orb />
            <div className="min-w-0">
              <p className="text-sm text-ink">Hey {firstName}, tell me what you ate, your weight, or how you slept, in plain words.</p>
              <p className="mt-1 text-sm text-muted">
                e.g. &ldquo;weight 71.75, brunch: 1 cup adobo and 2 eggs&rdquo;. Logs save right away. You can ask me anything here too.
              </p>
            </div>
          </div>
        ) : null}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[82%] whitespace-pre-wrap rounded-tile !rounded-br-mark bg-ink px-4 py-2.5 text-sm text-paper">
                {m.text}
              </p>
            </div>
          ) : (
            <div
              key={m.id ?? i}
              ref={i === messages.length - 1 && m.cards[0]?.kind === "day" ? lastRef : undefined}
              className="flex scroll-mt-[calc(84px+env(safe-area-inset-top))] items-start gap-3"
            >
              <Orb />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                {m.text ? (
                  <p className={`whitespace-pre-wrap text-ink ${m.cards[0]?.kind === "day" ? "font-display text-xl font-bold leading-snug tracking-[-0.02em]" : "pt-0.5 text-sm"}`}>
                    <span className="sr-only">{coachName}: </span>
                    {m.text}
                  </p>
                ) : null}
                <ChatCards cards={m.cards} messageId={m.id} today={today} unit={unit} undoDate={undoDate} />
              </div>
            </div>
          )
        )}
        {busy ? (
          <div className="flex items-center gap-3">
            <Orb />
            <p className="text-sm text-muted">{coachName} is on it…</p>
          </div>
        ) : null}
        <p role="status" className="sr-only">
          {busy ? `${coachName} is on it` : said}
        </p>
        <div ref={endRef} />

        {limitMsg ? <CoachLimit message={limitMsg} pct={Math.max(100, coachUse?.pct ?? 100)} /> : null}
        {!limitMsg && coachUse ? (
          <p className="text-xs text-muted">
            You&apos;ve used <span className="tnum font-semibold text-ink">{coachUse.pct}%</span> of this month&apos;s
            coach limit. Logging saved meals and quick logs doesn&apos;t use it.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm font-semibold text-ember-text">
            {error}
          </p>
        ) : null}
      </div>

      {/* Composer: solid bar pinned right above the bottom nav (nav is h-20 + safe area). */}
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 border-t border-hairline bg-paper px-4 pb-3 pt-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-center gap-2"
        >
          <button
            ref={plusRef}
            type="button"
            aria-label="More ways to log"
            aria-haspopup="dialog"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) setPlus(true);
            }}
            className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-control bg-segment text-ink aria-disabled:opacity-50"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <label className="field flex min-h-[52px] min-w-0 flex-1 items-center !px-3 focus-within:border-green">
            <span className="sr-only">Message</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Log food or ask me"
              enterKeyHint="send"
              className="tnum min-h-[44px] min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
            />
          </label>
          {/* One spot: Send once there is text (or a reply on its way), else the camera. */}
          {input.trim() || busy ? (
            <button
              ref={sendRef}
              type="submit"
              aria-label="Send"
              aria-disabled={busy}
              className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-control bg-ink text-paper aria-disabled:opacity-50"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
          ) : (
            <Link href="/photo" aria-label="Add a photo" className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-control bg-segment text-ink">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </Link>
          )}
        </form>
      </div>
      {plus ? (
        <CoachPlus
          foods={quickChips}
          wrap={wrap}
          wrapDay={wrapDay}
          nextDay={nextDay}
          onClose={closePlus}
          onWeight={() => {
            setPlus(false);
            setInput((x) => (/\bweight\s*$/i.test(x) ? x : x.trim() ? `${x.trim()}, weight ` : "weight "));
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
          onFood={(f) => {
            closePlus();
            logChip(f);
          }}
          onWrap={() => {
            closePlus();
            void wrapDayUp();
          }}
        />
      ) : null}
    </main>
  );
}

// "This month's coach limit is used up" + the use bar (CoachLimit mock).
function CoachLimit({ message, pct }: { message: string; pct: number }) {
  const [head, ...rest] = message.split(". ");
  return (
    <div className="flex flex-col gap-2.5" role="status">
      <section className="flex flex-col gap-1.5 rounded-tile bg-amber-soft p-4 text-amber-text">
        <h2 className="text-sm font-bold text-ink">{head}</h2>
        <p className="text-sm">{rest.join(". ")}</p>
      </section>
      <section className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Coach use this month</p>
          <p className="tnum font-display text-lg font-bold text-ink">
            {pct}%<span className="text-xs font-normal text-muted"> of your limit</span>
          </p>
        </div>
        <div className="h-2 w-[110px] shrink-0 rounded bg-track" aria-hidden="true">
          <div className="h-2 rounded bg-ember-text" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      </section>
    </div>
  );
}
