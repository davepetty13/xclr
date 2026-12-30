"use client";

import { DaySummaryCard } from "@/components/app/day-summary-card";
import { AVOID_TEXT } from "@/lib/coach-notebook";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addPastFoods,
  saveFoodToLibrary,
  undoFoodFix,
  undoFoodLogs,
  undoSleep,
  undoWeight,
} from "@/app/(app)/chat/actions";
import { approvePendingChange, rejectPendingChange } from "@/lib/pending-changes";
import { fmtInt, mealLabel, type CardFood, type CardRef, type ChatCard } from "@/lib/chat-library";
import { GOAL_LABEL } from "@/lib/goal-change";
import { addDays, prettyDate } from "@/lib/time";
import { kgToLbs } from "@/lib/units";

export type WeightUnit = "kg" | "lbs";

// Storage is always kg; show the user's unit with 2 decimals.
function showWeight(kg: number, unit: WeightUnit): string {
  return `${(unit === "lbs" ? kgToLbs(kg) : kg).toFixed(2)} ${unit}`;
}

// In-card buttons: btn-primary/btn-secondary already give the 44px minimum height.
const BTN_PRIMARY = "btn-primary !min-h-[44px] !px-3.5 text-sm";
const BTN_APPROVE = "btn-primary !min-h-[44px] !px-3.5 text-sm";
const BTN_SECONDARY = "btn-secondary !min-h-[44px] !px-3.5 text-sm";
const CARD = "panel flex w-full flex-col gap-2 p-4";
// Small saved/undone confirmation (weight, sleep).
const STATUS = "flex w-full flex-col rounded-control bg-green-soft px-3.5 py-2";
const TITLE = "text-sm font-bold text-ink";
const UNDO = "min-h-[44px] shrink-0 rounded-control px-2 text-sm font-semibold text-ink underline disabled:opacity-50";

function CheckIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 text-green"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function dayWord(date: string, today: string): string {
  if (date === today) return "today";
  if (date === addDays(today, -1)) return "yesterday";
  return prettyDate(date);
}

function signed(n: number, unit: WeightUnit = "kg"): string {
  const v = Math.abs(unit === "lbs" ? kgToLbs(n) : n).toFixed(2);
  return n < 0 ? `−${v}` : n > 0 ? `+${v}` : "±0.00";
}

function sleepText(min: number | null, quality: number | null): string {
  const parts: string[] = [];
  if (min != null) parts.push(`${Math.floor(min / 60)} h ${min % 60} m`);
  if (quality != null) parts.push(`quality ${quality}/5`);
  return parts.join(" · ") || "saved";
}

function FoodRows({ items }: { items: CardFood[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((f, i) => (
        <li key={f.id ?? i} className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-ink">
            {f.name}
            {f.serving ? <span>, {f.serving}</span> : null}
          </span>
          <span className="tnum shrink-0 text-sm text-muted">
            {f.kcal != null ? fmtInt(f.kcal) : "—"}
            {f.protein_g != null ? ` · P${Math.round(f.protein_g)}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, onOk: () => void) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r.ok) {
        onOk();
        router.refresh();
      } else setError(r.error ?? "That didn't work. Try again.");
    } catch (err) {
      console.error("[chat card action]", err);
      setError("That didn't go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function CardError({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-1 text-sm font-medium text-ember-text">
      {error}
    </p>
  ) : null;
}

function FoodCardView({ card, cref }: { card: Extract<ChatCard, { kind: "food" }>; cref: CardRef | null }) {
  const [status, setStatus] = useState(card.status);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const { busy, error, run } = useAction();
  const meal = mealLabel(card.meal);
  const estimate = card.items.some((f) => f.is_estimate);
  const ids = card.items.map((f) => f.id).filter((x): x is string => !!x);
  const toSave = card.items.filter((f) => f.is_estimate && !f.library_id && f.id);
  // One button; with several foods you tick which to keep.
  const [more, setMore] = useState(false);
  const [picking, setPicking] = useState(false);
  const [skip, setSkip] = useState<Record<string, boolean>>({});
  const goneRef = useRef<HTMLParagraphElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  // The last card sits right above the message bar: bring the menu into view.
  useEffect(() => {
    if (more) moreRef.current?.scrollIntoView({ block: "center" });
  }, [more]);
  const saveBtn = useRef<HTMLButtonElement>(null);
  const savedRef = useRef<HTMLParagraphElement>(null);
  const listRef = useRef<HTMLFieldSetElement>(null);
  const left = toSave.filter((f) => !saved[f.id!]);
  const ticked = left.filter((f) => !skip[f.id!]);
  const kept = toSave.filter((f) => saved[f.id!]);
  const savedText = kept.length ? (toSave.length > 1 ? `${kept.map((f) => f.name).join(", ")} saved to library` : "Saved to library") : "";
  const closePick = () => {
    setPicking(false);
    setMore(false);
    // Nothing left to save or undo → no ⋯ button.
    setTimeout(() => (saveBtn.current ?? savedRef.current)?.focus({ preventScroll: true }), 0);
  };
  const save = (list: string[]) =>
    run(
      async () => {
        for (const id of list) {
          const r = await saveFoodToLibrary(id);
          if (!r.ok) return r;
          setSaved((x) => ({ ...x, [id]: true })); // the ones before a failure stay saved
        }
        return { ok: true };
      },
      closePick
    );

  return (
    <section aria-label={meal ? `Logged ${meal}` : "Logged food"} className={CARD}>
      <p ref={goneRef} tabIndex={-1} role="status" className={status === "undone" ? `${TITLE} outline-none` : "sr-only"}>
        {status === "undone" ? "Removed" : ""}
      </p>
      <div className={status === "undone" ? "opacity-50 line-through" : ""}>
        <FoodRows items={card.items} />
      </div>
      {status === "logged" ? (
        <>
          {picking && left.length ? (
            <fieldset ref={listRef} className="flex flex-col border-t border-hairline pt-2">
              <legend className="sr-only">Foods to save to your library</legend>
              <p aria-hidden="true" className="text-sm font-semibold text-ink">Save to library</p>
              {left.map((f) => (
                <label key={f.id} className="flex min-h-[44px] items-center gap-3 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={!skip[f.id!]}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setSkip((x) => ({ ...x, [f.id!]: !on }));
                    }}
                    className="h-5 w-5 shrink-0 accent-green"
                  />
                  <span className="min-w-0">{f.name}</span>
                </label>
              ))}
              <div className="mt-1 flex gap-2">
                <button type="button" disabled={busy || !ticked.length} className={BTN_PRIMARY} onClick={() => void save(ticked.map((f) => f.id!))}>
                  {busy ? "Saving…" : `Save ${ticked.length}`}
                </button>
                <button type="button" disabled={busy} className={BTN_SECONDARY} onClick={closePick}>
                  Cancel
                </button>
              </div>
            </fieldset>
          ) : null}
          <p ref={savedRef} tabIndex={-1} role="status" className={savedText ? "text-sm font-semibold text-green outline-none" : "sr-only"}>
            {savedText}
          </p>
          <div className="-mb-2 flex items-center justify-between gap-2 border-t border-hairline pt-1">
            <span className="text-xs text-muted">{card.via === "library" ? "From your library" : estimate ? "Estimate" : "Your numbers"}</span>
            <div className="flex items-center">
              <Link href="/food" className="btn-text min-w-[44px] justify-center text-sm">
                Edit
              </Link>
              {left.length || ids.length ? (
                <button
                  type="button"
                  ref={saveBtn}
                  aria-expanded={more}
                  aria-label="More for this log"
                  onClick={() => setMore((m) => !m)}
                  className="-mr-2 grid h-11 w-11 place-items-center rounded-control text-ink"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <circle cx="5" cy="12" r="1.9" />
                    <circle cx="12" cy="12" r="1.9" />
                    <circle cx="19" cy="12" r="1.9" />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>
          {more ? (
            <div ref={moreRef} className="flex flex-wrap gap-2 pt-1">
              {left.length && !picking ? (
                <button
                  type="button"
                  disabled={busy}
                  className={BTN_SECONDARY}
                  onClick={() => {
                    if (left.length === 1) return void save([left[0].id!]);
                    setPicking(true);
                    setMore(false);
                    setTimeout(() => {
                      listRef.current?.querySelector("input")?.focus({ preventScroll: true });
                      listRef.current?.scrollIntoView({ block: "center" });
                    }, 0);
                  }}
                >
                  Save to library
                </button>
              ) : null}
              {ids.length ? (
                <button type="button" disabled={busy} className={BTN_SECONDARY} onClick={() => run(() => undoFoodLogs(ids, cref), () => {
                  setStatus("undone");
                  setTimeout(() => goneRef.current?.focus({ preventScroll: true }), 0);
                })}>
                  Undo this log
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
      <CardError error={error} />
    </section>
  );
}

function FixedFoodCardView({
  card,
  cref,
}: {
  card: Extract<ChatCard, { kind: "food_fixed" }>;
  cref: CardRef | null;
}) {
  const [status, setStatus] = useState(card.status);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const prev = card.previous;
  return (
    <section aria-label={`Fixed ${card.item.name}`} className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <span className={TITLE}>{status === "undone" ? "Fix undone" : "Fixed"}</span>
        <span className={`mark ${card.item.is_estimate ? "mark-amber" : "mark-neutral"}`}>
          {card.item.is_estimate ? "Updated · estimate" : "Your numbers"}
        </span>
      </div>
      <div className={status === "undone" ? "opacity-50 line-through" : ""}>
        <FoodRows items={[card.item]} />
      </div>
      <p className="tnum text-xs text-muted">
        Was: {prev.name}
        {prev.serving ? `, ${prev.serving}` : ""} · {prev.kcal != null ? fmtInt(prev.kcal) : "—"} kcal
        {prev.protein_g != null ? ` · P${Math.round(prev.protein_g)}` : ""}
      </p>
      {status === "fixed" ? (
        <>
          <p className="tnum border-t border-hairline pt-1.5 text-xs text-muted">
            Today <strong className="font-display text-ink">{fmtInt(card.kcal_today)}</strong> kcal ·{" "}
            <strong className="font-display text-ink">{fmtInt(card.protein_today)}</strong> g protein
          </p>
          <div className="mt-0.5 flex flex-wrap gap-2">
            {saved ? (
              <span className="flex min-h-[44px] items-center text-sm font-semibold text-green">Saved to library</span>
            ) : (
              <button
                type="button"
                disabled={busy}
                className={BTN_PRIMARY}
                onClick={() => run(() => saveFoodToLibrary(card.item.id), () => setSaved(true))}
              >
                Save to library
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              className={BTN_SECONDARY}
              onClick={() => run(() => undoFoodFix(card.item.id, prev, cref), () => setStatus("undone"))}
            >
              Undo
            </button>
          </div>
        </>
      ) : null}
      <CardError error={error} />
    </section>
  );
}

function PastFoodCardView({
  card,
  cref,
  today,
}: {
  card: Extract<ChatCard, { kind: "food_past" }>;
  cref: CardRef | null;
  today: string;
}) {
  const [status, setStatus] = useState(card.status);
  const [addedDate, setAddedDate] = useState(card.added_date ?? null);
  const [picking, setPicking] = useState(false);
  const [other, setOther] = useState(card.date);
  const { busy, error, run } = useAction();
  const meal = mealLabel(card.meal);

  function add(date: string) {
    void run(
      () => addPastFoods(card.items, date, card.meal, cref),
      () => {
        setStatus("added");
        setAddedDate(date);
        setPicking(false);
      }
    );
  }

  return (
    <section aria-label={`Add to ${dayWord(card.date, today)}`} className={CARD}>
      <span className={TITLE}>
        {status === "added" && addedDate ? (
          <>
            Added to <span className="mark mark-neutral">{prettyDate(addedDate)}</span>
          </>
        ) : (
          <>
            Add to <span className="mark mark-neutral">{prettyDate(card.date)}</span>
            {meal ? ` · ${meal}` : ""}
          </>
        )}
      </span>
      <FoodRows items={card.items} />
      {status === "pending" ? (
        <>
          <div className="mt-0.5 flex flex-wrap gap-2">
            <button type="button" disabled={busy} className={BTN_PRIMARY} onClick={() => add(card.date)}>
              Add to {dayWord(card.date, today)}
            </button>
            <button
              type="button"
              disabled={busy}
              className={BTN_SECONDARY}
              aria-expanded={picking}
              onClick={() => setPicking((p) => !p)}
            >
              Other day
            </button>
          </div>
          {picking ? (
            <div className="mt-1 flex flex-wrap items-end gap-2">
              <label className="flex flex-col text-xs font-semibold text-muted">
                Day
                <input
                  type="date"
                  value={other}
                  max={today}
                  min={addDays(today, -366)}
                  onChange={(e) => setOther(e.target.value)}
                  className="field mt-1 bg-card text-sm font-medium"
                />
              </label>
              <button
                type="button"
                disabled={busy || !other || other > today}
                className={BTN_PRIMARY}
                onClick={() => add(other)}
              >
                Add
              </button>
            </div>
          ) : null}
        </>
      ) : null}
      <CardError error={error} />
    </section>
  );
}

function WeightCardView({
  card,
  cref,
  today,
  unit,
}: {
  card: Extract<ChatCard, { kind: "weight" }>;
  cref: CardRef | null;
  today: string;
  unit: WeightUnit;
}) {
  const [status, setStatus] = useState(card.status);
  const { busy, error, run } = useAction();
  const when = card.date === today ? "" : ` for ${dayWord(card.date, today)}`;
  return (
    <div role="status" className={STATUS}>
      <div className="flex min-h-[44px] items-center gap-2.5">
        {status === "undone" ? (
          <span className="text-xs font-medium text-muted">Weight change undone{when}.</span>
        ) : (
          <span className="tnum flex items-center gap-2 text-sm text-ink">
            <CheckIcon />
            <span>
              Weight saved{when} · <strong className="font-display">{showWeight(card.kg, unit)}</strong>
              {card.delta != null ? (
                <span className="ml-1 font-bold text-muted">{signed(card.delta, unit)}</span>
              ) : null}
            </span>
          </span>
        )}
        {status === "saved" ? (
          <button
            type="button"
            disabled={busy}
            className={UNDO}
            onClick={() => run(() => undoWeight(card.date, card.previous_kg, cref), () => setStatus("undone"))}
          >
            Undo
          </button>
        ) : null}
      </div>
      <CardError error={error} />
    </div>
  );
}

function SleepCardView({
  card,
  cref,
  today,
}: {
  card: Extract<ChatCard, { kind: "sleep" }>;
  cref: CardRef | null;
  today: string;
}) {
  const [status, setStatus] = useState(card.status);
  const { busy, error, run } = useAction();
  const when = card.date === today ? "" : ` for ${dayWord(card.date, today)}`;
  return (
    <div role="status" className={STATUS}>
      <div className="flex min-h-[44px] items-center gap-2.5">
        {status === "undone" ? (
          <span className="text-xs font-medium text-muted">Sleep change undone{when}.</span>
        ) : (
          <span className="tnum flex items-center gap-2 text-sm text-ink">
            <CheckIcon />
            <span>
              Sleep saved{when} · <strong className="font-display">{sleepText(card.duration_min, card.quality)}</strong>
            </span>
          </span>
        )}
        {status === "saved" ? (
          <button
            type="button"
            disabled={busy}
            className={UNDO}
            onClick={() => run(() => undoSleep(card.date, card.previous, cref), () => setStatus("undone"))}
          >
            Undo
          </button>
        ) : null}
      </div>
      <CardError error={error} />
    </div>
  );
}

function GoalCardView({
  card,
  cref,
  unit,
}: {
  card: Extract<ChatCard, { kind: "goal" }>;
  cref: CardRef | null;
  unit: WeightUnit;
}) {
  const [status, setStatus] = useState(card.status);
  const { busy, error, run } = useAction();
  const { from, to, programChanges } = card.preview;
  return (
    <section
      aria-label="Goal change proposal"
      className={CARD}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={TITLE}>
          {status === "approved" ? "Goal updated" : status === "rejected" ? "Kept your current goal" : "Change goal?"}
        </span>
        {status === "pending" ? <span className="mark mark-neutral">Needs your OK</span> : null}
      </div>
      <p className="text-sm font-bold text-ink">
        {GOAL_LABEL[from.goal]} → {GOAL_LABEL[to.goal]}
      </p>
      <dl className="tnum flex flex-col gap-1 text-xs">
        <div className="flex justify-between">
          <dt className="text-ink">Calories</dt>
          <dd>
            <span className="text-muted">{fmtInt(from.kcal)} →</span> <strong className="font-display text-ink">{fmtInt(to.kcal)}</strong>
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink">Protein</dt>
          <dd>
            <span className="text-muted">{fmtInt(from.protein)} →</span>{" "}
            <strong className="font-display text-ink">{fmtInt(to.protein)} g</strong>
          </dd>
        </div>
        {card.goal_weight_kg != null ? (
          <div className="flex justify-between">
            <dt className="text-ink">Goal weight</dt>
            <dd>
              <strong className="font-display text-ink">{showWeight(card.goal_weight_kg, unit)}</strong>
            </dd>
          </div>
        ) : null}
      </dl>
      {status === "pending" ? (
        <>
          {programChanges ? (
            <p className="text-xs text-muted">A new program gets proposed next. You approve it before it starts.</p>
          ) : null}
          <div className="mt-0.5 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              className={BTN_APPROVE}
              onClick={() => run(() => approvePendingChange(card.pending_id, cref), () => setStatus("approved"))}
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              className={BTN_SECONDARY}
              onClick={() => run(() => rejectPendingChange(card.pending_id, cref), () => setStatus("rejected"))}
            >
              Not now
            </button>
            <Link href={`/goals/change?goal=${encodeURIComponent(to.goal)}`} className={BTN_SECONDARY}>
              Edit numbers
            </Link>
          </div>
        </>
      ) : null}
      {status === "approved" && programChanges ? (
        <Link href="/program" className={`${BTN_PRIMARY} mt-1 self-start`}>
          Build my new program
        </Link>
      ) : null}
      <CardError error={error} />
    </section>
  );
}

function HealthCardView({
  card,
  cref,
  today,
}: {
  card: Extract<ChatCard, { kind: "health" }>;
  cref: CardRef | null;
  today: string;
}) {
  const [status, setStatus] = useState(card.status);
  const { busy, error, run } = useAction();
  const resolve = card.action === "resolve";
  // Injury-like (something to leave out, or a time the user mentioned): the
  // USER picks how long — the coach never decides.
  const injury = !resolve && (!!card.weeks || !!(card.avoid && card.avoid.length));
  const [weeks, setWeeks] = useState<number | "date" | "ongoing" | null>(null);
  const [date, setDate] = useState(addDays(today, 28));
  const until = weeks === "date" ? date : typeof weeks === "number" ? addDays(today, weeks * 7) : null;
  const verb = resolve ? "Healed" : card.action === "update" ? "Update" : injury ? "Injury" : "New note";
  return (
    <section aria-label="Coach notebook proposal" className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <span className={TITLE} role={status === "pending" ? undefined : "status"}>
          {status === "approved"
            ? resolve
              ? "Marked as healed"
              : "Saved to your coach notebook"
            : status === "rejected"
              ? "Not saved"
              : resolve
                ? "Mark this as healed?"
                : "Save to your coach notebook?"}
        </span>
        <span className="mark mark-neutral">{verb}</span>
      </div>
      <p className="text-sm font-bold text-ink">{card.condition}</p>
      {card.notes ? <p className="text-xs text-muted">{card.notes}</p> : null}
      {card.avoid && card.avoid.length && !resolve ? (
        <p className="text-sm font-semibold text-ink">
          {card.avoid
            .map((a) => AVOID_TEXT[a] ?? a)
            .join(" · ")
            .replace(/^./, (c) => c.toUpperCase())}
        </p>
      ) : null}
      {status === "pending" && injury ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs font-semibold text-muted">
            How long? {card.weeks ? `(you said about ${card.weeks} week${card.weeks === 1 ? "" : "s"})` : "(your call — ask a physio if unsure)"}
          </legend>
          <div role="radiogroup" className="flex flex-wrap gap-1.5">
            {([2, 4, 6] as const).map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={weeks === w}
                onClick={() => setWeeks(w)}
                className={`min-h-[44px] rounded-control border px-3 text-sm ${weeks === w ? "border-ink bg-ink font-bold text-card" : "border-control-border bg-card font-semibold text-muted"}`}
              >
                {w} weeks
              </button>
            ))}
            {(["date", "ongoing"] as const).map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={weeks === w}
                onClick={() => setWeeks(w)}
                className={`min-h-[44px] rounded-control border px-3 text-sm ${weeks === w ? "border-ink bg-ink font-bold text-card" : "border-control-border bg-card font-semibold text-muted"}`}
              >
                {w === "date" ? "Pick a date" : "Ongoing"}
              </button>
            ))}
          </div>
          {weeks === "date" ? (
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
              Until
              <input
                type="date"
                value={date}
                min={addDays(today, 1)}
                max={addDays(today, 365)}
                onChange={(e) => setDate(e.target.value)}
                className="field text-sm font-normal"
              />
            </label>
          ) : null}
        </fieldset>
      ) : null}
      {status === "pending" ? (
        <div className="mt-0.5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || (injury && (weeks == null || (weeks === "date" && !(date > today))))}
            className={BTN_PRIMARY}
            onClick={() =>
              run(() => approvePendingChange(card.pending_id, cref, { until }), () => setStatus("approved"))
            }
          >
            {resolve ? "Mark as healed" : "Save to notebook"}
          </button>
          <button
            type="button"
            disabled={busy}
            className={BTN_SECONDARY}
            onClick={() => run(() => rejectPendingChange(card.pending_id, cref), () => setStatus("rejected"))}
          >
            Not now
          </button>
        </div>
      ) : null}
      <CardError error={error} />
    </section>
  );
}

export function ChatCards({
  cards,
  messageId,
  today,
  unit = "kg",
  undoDate = null,
}: {
  cards: ChatCard[];
  messageId: string | null;
  today: string;
  unit?: WeightUnit;
  undoDate?: string | null; // a day that can still be reopened
}) {
  if (!cards.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {cards.map((card) => {
        const cref: CardRef | null = messageId ? { messageId, key: card.key } : null;
        switch (card.kind) {
          case "food":
            return <FoodCardView key={card.key} card={card} cref={cref} />;
          case "food_fixed":
            return <FixedFoodCardView key={card.key} card={card} cref={cref} />;
          case "food_past":
            return <PastFoodCardView key={card.key} card={card} cref={cref} today={today} />;
          case "weight":
            return <WeightCardView key={card.key} card={card} cref={cref} today={today} unit={unit} />;
          case "sleep":
            return <SleepCardView key={card.key} card={card} cref={cref} today={today} />;
          case "goal":
            return <GoalCardView key={card.key} card={card} cref={cref} unit={unit} />;
          case "health":
            return <HealthCardView key={card.key} card={card} cref={cref} today={today} />;
          case "day":
            return <DaySummaryCard key={card.key} card={card} cref={cref} undoDate={undoDate} />;
          case "health_consent":
            return (
              <div key={card.key} className={CARD}>
                <p className="text-sm text-ink">Health notes are off, so nothing was saved.</p>
                <Link href="/profile/health" className={`${BTN_SECONDARY} mt-0.5 self-start`}>
                  Turn on health notes
                </Link>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
