"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { logFromLibrary, sendChatMessage, type ChatMode, type ChatResult } from "@/app/(app)/chat/actions";
import { radioKeys } from "@/components/app/a11y";
import { Orb } from "@/components/app/ui";
import { ChatCards, type WeightUnit } from "@/components/app/chat-cards";
import type { ChatCard } from "@/lib/chat-library";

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
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<ChatMode>("log");
  const [busy, setBusy] = useState(false);
  const [totals, setTotals] = useState(initialTotals);
  const [error, setError] = useState<string | null>(null);
  // Set when the server says the limit is used up (or it already was on load).
  const [limitMsg, setLimitMsg] = useState<string | null>(coachUse?.limited ? coachUse.message : null);
  const endRef = useRef<HTMLDivElement>(null);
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
    void run(clean, () => sendChatMessage(clean, mode));
  }

  function logChip(chip: QuickChip) {
    if (busy) return;
    void run(chip.serving ? `${chip.label} ${chip.serving}` : chip.label, () => logFromLibrary(chip.id, null));
  }

  const kcalLeft = Math.round(targets.kcal - totals.kcal);
  const proteinLeft = Math.round(targets.protein - totals.protein);

  return (
    <main className="flex min-h-[calc(100dvh-5rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] flex-col">
      {/* Stays at the top while the chat scrolls, with its own glow. */}
      <header className="sticky top-0 z-10 mt-[calc(-1*env(safe-area-inset-top))] overflow-hidden bg-paper pt-[env(safe-area-inset-top)]">
        <div className="aurora !z-0 !h-full" data-tone="green" aria-hidden="true">
          <span />
          <span />
        </div>
        <div className="relative flex min-h-[72px] items-center justify-between gap-3 px-[22px] py-3">
          <h1 className="flex min-w-0 items-center gap-3 font-display text-2xl font-bold tracking-[-0.02em] text-ink">
            <Orb size={34} />
            <span className="min-w-0 break-words">{coachName}</span>
          </h1>
          <p className="tnum shrink-0 text-right text-xs text-ink">
            {kcalLeft >= 0 ? `${kcalLeft.toLocaleString("en-US")} kcal left` : `${(-kcalLeft).toLocaleString("en-US")} kcal over`}
            <br />
            {proteinLeft > 0 ? `${proteinLeft} g protein to go` : "Protein done"}
          </p>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-4 px-[22px] pb-4 pt-2">
        {messages.length === 0 ? (
          <div className="flex items-start gap-3">
            <Orb />
            <div className="min-w-0">
              <p className="text-sm text-ink">Hey {firstName}, tell me what you ate, your weight, or how you slept, in plain words.</p>
              <p className="mt-1 text-sm text-muted">
                e.g. &ldquo;weight 71.75, brunch: 1 cup adobo and 2 eggs&rdquo;. Logs save right away. Switch to Ask a question for anything
                else.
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
            <div key={i} className="flex items-start gap-3">
              <Orb />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                {m.text ? (
                  <p className="whitespace-pre-wrap pt-0.5 text-sm text-ink">
                    <span className="sr-only">{coachName}: </span>
                    {m.text}
                  </p>
                ) : null}
                <ChatCards cards={m.cards} messageId={m.id} today={today} unit={unit} />
              </div>
            </div>
          )
        )}
        {busy ? (
          <div className="flex items-center gap-3" aria-live="polite">
            <Orb />
            <p className="text-sm text-muted">{coachName} is on it…</p>
          </div>
        ) : null}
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
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {quickChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              disabled={busy}
              onClick={() => logChip(chip)}
              aria-label={`Log ${chip.label}${chip.serving ? `, ${chip.serving}` : ""}`}
              className="btn-secondary !min-h-[44px] shrink-0 whitespace-nowrap !px-3.5 text-sm"
            >
              {chip.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMode("log");
              setInput("weight ");
              inputRef.current?.focus();
            }}
            className="btn-secondary !min-h-[44px] shrink-0 whitespace-nowrap !px-3.5 text-sm"
          >
            Weight
          </button>
        </div>

        <div role="radiogroup" aria-label="Message type" className="seg" onKeyDown={radioKeys(["log", "ask"] as const, mode, setMode)}>
          {(["log", "ask"] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} tabIndex={mode === m ? 0 : -1} onClick={() => setMode(m)}>
              {m === "log" ? "Log something" : "Ask a question"}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-center gap-2"
        >
          <Link href="/photo" aria-label="Add a photo" className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-control bg-segment text-ink">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </Link>
          <label className="field flex min-h-[52px] min-w-0 flex-1 items-center gap-1 !pl-4 !pr-1 focus-within:border-green">
            <span className="sr-only">Message</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={mode === "log" ? "What did you eat?" : "Ask your coach"}
              className="tnum min-h-[44px] min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={busy || !input.trim()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-control bg-ink text-paper disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
          </label>
        </form>
      </div>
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
