"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Switch } from "@/components/app/switch";
import { radioKeys, useFocusTrap } from "@/components/app/a11y";
import {
  cardToBlob,
  clampView,
  COMPARE_OPTIONS,
  drawCard,
  loadCardFonts,
  SHOW_MODES,
  type CardBackground,
  type CardFonts,
  type CardKind,
  type CompareTo,
  type GainUnit,
  type PhotoView,
  type ShareBundle,
  type ShowMode,
} from "@/lib/share-cards";
import { CARD_H, CARD_W } from "@/lib/share-card-theme";
import { bodyPicture, type BodyPicture } from "@/lib/body3d/picture";
import type { CleanLayout, CleanPos } from "@/lib/clean-card";

// Share sheet (v3.8, ShareSheetV2 mock). The card is drawn right here on the
// phone from the user's own numbers. A chosen photo is only drawn into the
// canvas — never uploaded, never stored — and is released when the sheet closes.

const TAB_NAME: Record<CardKind, string> = { session: "Workout", day: "My day", week: "Week", pr: "PR" };
const HEADING: Record<CardKind, string> = {
  session: "Share your workout",
  day: "Share your day",
  week: "Share your week",
  pr: "Share your PR",
};
const NAME_LABEL: Record<CardKind, string> = {
  session: "Workout name on the card",
  day: "Day name on the card",
  week: "Week name on the card",
  pr: "Exercise name on the card",
};
const SHARE_TITLE: Record<CardKind, string> = {
  session: "My Xclr workout",
  day: "My day on Xclr",
  week: "My Xclr week",
  pr: "My new PR on Xclr",
};
const STYLES: { value: CardBackground; label: string }[] = [
  { value: "photo", label: "Photo" },
  { value: "dark", label: "Black" },
  { value: "paper", label: "Paper" },
];
const GAIN_UNITS: { value: GainUnit; label: string }[] = [
  { value: "pct", label: "%" },
  { value: "kg", label: "kg" },
];

type Layout = CleanLayout | "stats";
const LAYOUTS: { value: Layout; label: string }[] = [
  { value: "list", label: "List" },
  { value: "big", label: "Big" },
  { value: "small", label: "Small" },
  { value: "stats", label: "Stats" },
];
const PLACES: { value: CleanPos; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "bottom", label: "Bottom" },
];
const NO_MOVE: PhotoView = { zoom: 1, x: 0, y: 0 };

// The session card's Show / gains / compare choices, remembered on this phone.
const PREFS_KEY = "xclr.share.session.v2";
type Prefs = {
  show: ShowMode;
  gainUnit: GainUnit;
  compareTo: CompareTo;
  layout: Layout;
  pos: CleanPos;
  gym: string; // typed by you, kept on this phone only (never location)
  showGym: boolean;
  numbers: boolean;
};
const DEFAULT_PREFS: Prefs = {
  show: "wins",
  gainUnit: "pct",
  compareTo: "last",
  layout: "list",
  pos: "top",
  gym: "",
  showGym: false,
  numbers: false,
};

function readPrefs(): Prefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const v = JSON.parse(raw) as Partial<Prefs>;
    return {
      show: SHOW_MODES.some((m) => m.value === v.show) ? (v.show as ShowMode) : DEFAULT_PREFS.show,
      gainUnit: v.gainUnit === "kg" || v.gainUnit === "pct" ? v.gainUnit : DEFAULT_PREFS.gainUnit,
      compareTo: v.compareTo === "week1" || v.compareTo === "last" ? v.compareTo : DEFAULT_PREFS.compareTo,
      layout: LAYOUTS.some((l) => l.value === v.layout) ? (v.layout as Layout) : DEFAULT_PREFS.layout,
      pos: v.pos === "bottom" ? "bottom" : "top",
      gym: typeof v.gym === "string" ? v.gym.slice(0, 40) : "",
      showGym: v.showGym === true,
      numbers: v.numbers === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(p: Prefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // private mode / storage off: the choice just isn't remembered
  }
}

function saveFile(file: File): boolean {
  try {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    if ("download" in a) {
      a.href = url;
      a.download = file.name;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      window.open(url, "_blank", "noopener");
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch {
    return false;
  }
}

// One row of choices, all the same shape.
function Choice<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onPick: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-xs font-semibold text-muted">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="seg"
        onKeyDown={radioKeys(
          options.map((o) => o.value),
          value,
          onPick
        )}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            tabIndex={value === o.value ? 0 : -1}
            onClick={() => onPick(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SwitchRow({ label, hint, on, set }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-hairline py-1.5">
      <span className="min-w-0 text-sm font-semibold text-ink">
        {label}
        {hint ? <span className="block text-xs font-normal text-muted">{hint}</span> : null}
      </span>
      <Switch on={on} label={label} onChange={set} />
    </div>
  );
}

export function ShareSheet({
  bundle,
  initialTab = "session",
  onClose,
}: {
  bundle: ShareBundle;
  initialTab?: CardKind;
  onClose: () => void;
}) {
  const tabs = (["session", "day", "week", "pr"] as CardKind[]).filter((k) => bundle[k] != null);
  const [tab, setTab] = useState<CardKind>(tabs.includes(initialTab) ? initialTab : tabs[0] ?? "session");
  const [background, setBackground] = useState<CardBackground>(initialTab === "week" ? "paper" : "dark");
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [view, setView] = useState<PhotoView>(NO_MOVE);
  const [titles, setTitles] = useState<Partial<Record<CardKind, string>>>({});
  const title = titles[tab] ?? "";
  const pick = useRef(0);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [showNotes, setShowNotes] = useState(false); // off by default (privacy)
  const [showWeight, setShowWeight] = useState(false); // off by default (privacy)
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [fonts, setFonts] = useState<CardFonts | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const photoUrlRef = useRef<string | null>(null);
  const drawGen = useRef(0);
  const headingId = useId();
  const previewId = useId();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setPrefs(readPrefs());
  }, []);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      writePrefs(next);
      return next;
    });
  }, []);

  // Fonts first (Sora 600/700/800 + Hanken Grotesk), then draw.
  useEffect(() => {
    let alive = true;
    void loadCardFonts().then((f) => {
      if (alive) setFonts(f);
    });
    return () => {
      alive = false;
    };
  }, []);

  useFocusTrap(sheetRef, mounted);

  // Focus, Escape, and no page scroll behind the sheet.
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, mounted]);

  // Release the photo when the sheet closes.
  useEffect(
    () => () => {
      pick.current = -1;
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
    },
    []
  );

  // The day card has no Stats view.
  const layout: Layout = tab === "day" && prefs.layout === "stats" ? "list" : prefs.layout;
  const cleanKind = tab === "session" || tab === "day";
  const clean = cleanKind && layout !== "stats";

  // The lit-up 3D body for the workout card. Drawn once per sheet; until it is
  // in (or has failed), Share waits, so a card never goes out half made.
  const done = bundle.session;
  const wantBody = tab === "session" && (layout === "list" || layout === "small") && !!done?.figure && done.lifts.some((l) => l.muscles.length);
  const [body, setBody] = useState<BodyPicture | null | undefined>(undefined);
  useEffect(() => {
    if (!wantBody || body !== undefined || !done?.figure) return;
    let alive = true;
    void bodyPicture(done.figure, Array.from(new Set(done.lifts.flatMap((l) => l.muscles)))).then((b) => {
      if (alive) setBody(b);
    });
    return () => {
      alive = false;
    };
  }, [wantBody, body, done]);
  const bodyLoading = wantBody && body === undefined;

  // Draw the card, then pre-make the picture so "Share" can call navigator.share
  // straight from the tap (iPhone needs that).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !fonts) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const gen = ++drawGen.current;
    setReady(false);
    fileRef.current = null;
    if (bodyLoading) return;
    drawCard(ctx, tab, bundle, {
      background,
      photo,
      showNotes,
      showWeight,
      fonts,
      show: prefs.show,
      gainUnit: prefs.gainUnit,
      compareTo: prefs.compareTo,
      view,
      title: title.trim(),
      clean:
        cleanKind && layout !== "stats"
          ? {
              layout,
              pos: prefs.pos,
              title: title.trim(),
              gym: prefs.showGym ? prefs.gym.trim() || null : null,
              numbers: tab === "session" && prefs.numbers,
              body: body ?? null,
            }
          : null,
    });
    // A photo saves as JPEG (a PNG photo is 5× bigger). Wait for the finger to
    // stop: making the file on every step of a drag would stutter.
    const asPhoto = background === "photo" && !!photo;
    const wait = window.setTimeout(() => {
      void cardToBlob(canvas, asPhoto).then((blob) => {
        if (gen !== drawGen.current) return;
        if (!blob) {
          setStatus("Couldn't make the image. Close this and try again.");
          return;
        }
        fileRef.current = new File([blob], `xclr-${tab}.${asPhoto ? "jpg" : "png"}`, { type: blob.type });
        setReady(true);
      });
    }, 180);
    return () => window.clearTimeout(wait);
  }, [tab, background, photo, view, title, showNotes, showWeight, prefs, layout, cleanKind, fonts, bundle, mounted, body, bodyLoading]);

  // Drag the photo under the words. Finger distance → card pixels.
  const movable = background === "photo" && !!photo;
  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const from = drag.current;
    if (!from || !photo) return;
    const k = CARD_W / e.currentTarget.getBoundingClientRect().width;
    const dx = (e.clientX - from.x) * k;
    const dy = (e.clientY - from.y) * k;
    drag.current = { x: e.clientX, y: e.clientY };
    setView((v) => clampView(photo, { ...v, x: v.x + dx, y: v.y + dy }));
  }

  function chooseStyle(v: CardBackground) {
    setBackground(v); // "Choose a photo" shows right under it
  }

  function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // allow picking the same photo again
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setStatus("That file isn't a photo.");
      return;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    const n = ++pick.current;
    img.onload = () => {
      // A later pick, or the sheet closed while this one was opening.
      if (n !== pick.current) {
        URL.revokeObjectURL(url);
        return;
      }
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = url;
      setPhoto(img);
      setView(NO_MOVE);
      setBackground("photo");
      setStatus(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setStatus("Couldn't open that photo. Try another one.");
    };
    img.src = url;
  }

  function share() {
    const file = fileRef.current;
    if (!file) return;
    const nav = typeof navigator !== "undefined" ? navigator : null;
    if (nav?.share && nav.canShare?.({ files: [file] })) {
      nav.share({ files: [file], title: SHARE_TITLE[tab] }).then(
        () => setStatus(null),
        (err: unknown) => {
          if (err instanceof Error && err.name === "AbortError") return; // closed the share sheet
          setStatus(saveFile(file) ? "Sharing isn't available here, so the image was saved instead." : "Couldn't share the image.");
        }
      );
      return;
    }
    setStatus(
      saveFile(file)
        ? "Sharing isn't available in this browser — the image was saved so you can post it."
        : "Couldn't save the image."
    );
  }

  function save() {
    const file = fileRef.current;
    if (!file) return;
    setStatus(saveFile(file) ? "Image saved." : "Couldn't save the image.");
  }

  const session = bundle.session;
  const onSession = tab === "session" && !!session && layout === "stats";
  const hasLifts = onSession && session.lifts.length > 0;
  const canCompare = hasLifts && (session.compare.last != null || session.compare.week1 != null);
  const showGains = canCompare && prefs.show !== "every";
  const realName =
    tab === "day" ? bundle.day?.name : tab === "week" ? `Week ${bundle.week?.week}` : tab === "pr" ? bundle.pr?.exercise : session?.name;
  const noteToggle = onSession && !!session.note;
  const weightToggle = tab === "week" && !!bundle.week?.bodyWeight;

  if (!mounted) return null;

  const selectClass = "field w-full bg-card text-sm font-semibold";
  const labelClass = "flex min-w-0 flex-col gap-1 text-xs font-bold text-muted";

  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-30 bg-scrim" />
      <section
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="pop fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto !rounded-b-none px-4 pb-[calc(18px+env(safe-area-inset-bottom))] pt-2.5"
      >
        <span aria-hidden className="h-1 w-10 shrink-0 self-center rounded-sm bg-line" />
        <div className="flex items-center justify-between gap-3">
          <h2 id={headingId} className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
            {HEADING[tab]}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 items-center justify-center rounded-control bg-segment text-ink"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {tabs.length > 1 ? (
          <div role="tablist" aria-label="Card" className="flex gap-5 border-b border-hairline">
            {tabs.map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                aria-controls={previewId}
                onClick={() => setTab(k)}
                className="tab min-w-[44px]"
              >
                {TAB_NAME[k]}
              </button>
            ))}
          </div>
        ) : null}

        <div className="share-preview">
          <div className="relative h-[320px] w-[180px] overflow-hidden rounded-control bg-segment shadow-pop">
            <canvas
              id={previewId}
              ref={canvasRef}
              width={CARD_W}
              height={CARD_H}
              role="img"
              aria-label={`Preview of the ${TAB_NAME[tab].toLowerCase()} card`}
              className={`h-full w-full ${movable ? "cursor-grab touch-none" : ""}`}
              onPointerDown={(e) => {
                if (!movable) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={onMove}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              tabIndex={movable ? 0 : undefined}
              onKeyDown={(e) => {
                const d = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[e.key];
                if (!d || !photo || !movable) return;
                e.preventDefault();
                setView((v) => clampView(photo, { ...v, x: v.x + d[0], y: v.y + d[1] }));
              }}
            />
            {bodyLoading ? <p role="status" className="absolute inset-0 grid place-items-center bg-segment text-xs font-semibold text-muted">Making your card…</p> : null}
            {!fonts ? (
              <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-muted">
                Drawing…
              </span>
            ) : null}
          </div>
          {movable ? <p className="text-xs text-muted">Drag the photo to move it</p> : null}
        </div>

        <Choice label="Background" options={STYLES} value={background} onPick={chooseStyle} />
        {background === "photo" ? (
          <button type="button" onClick={() => inputRef.current?.click()} className={`${photo ? "btn-secondary" : "btn-primary"} w-full`}>
            {photo ? "Change photo" : "Choose a photo"}
          </button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={onPhoto}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />
        {movable ? (
          <label className="flex flex-col text-xs font-semibold text-muted">
            Photo size
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={view.zoom}
              onChange={(e) => {
                const zoom = Number(e.target.value);
                if (photo) setView((v) => clampView(photo, { x: (v.x * zoom) / v.zoom, y: (v.y * zoom) / v.zoom, zoom }));
              }}
              className="h-11 w-full accent-green"
            />
          </label>
        ) : null}

        {cleanKind ? (
          <Choice
            label="Layout"
            options={tab === "day" ? LAYOUTS.filter((l) => l.value !== "stats") : LAYOUTS}
            value={layout}
            onPick={(v) => updatePrefs({ layout: v })}
          />
        ) : null}
        <label className={labelClass}>
          {NAME_LABEL[tab]}
          <input
            type="text"
            value={title}
            onChange={(e) => {
              const v = e.target.value;
              setTitles((t) => ({ ...t, [tab]: v }));
            }}
            maxLength={40}
            placeholder={realName}
            autoComplete="off"
            className="field w-full text-base font-medium"
          />
        </label>
        {clean ? (
          <>
            <Choice label="Where the words go" options={PLACES} value={prefs.pos} onPick={(v) => updatePrefs({ pos: v })} />
              <div className="flex flex-col">
                <SwitchRow label="Show my gym" hint="Off by default. You type it, we never use your location." on={prefs.showGym} set={(v) => updatePrefs({ showGym: v })} />
                {prefs.showGym ? (
                  <input
                    type="text"
                    aria-label="Gym name"
                    value={prefs.gym}
                    onChange={(e) => updatePrefs({ gym: e.target.value })}
                    maxLength={40}
                    placeholder="Your gym's name"
                    className="field mb-2 w-full text-base font-medium"
                  />
                ) : null}
                {tab === "session" && layout !== "small" ? (
                  <SwitchRow label="Show weights" hint="Your best set, beside each exercise" on={prefs.numbers} set={(v) => updatePrefs({ numbers: v })} />
                ) : null}
              </div>
          </>
        ) : null}

        {hasLifts ? (
          <label className={labelClass}>
            Show
            <select
              value={prefs.show}
              onChange={(e) => updatePrefs({ show: e.target.value as ShowMode })}
              className={selectClass}
            >
              {SHOW_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.value === "wins" && canCompare && prefs.compareTo === "week1" ? "Wins vs Week 1" : m.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {showGains ? (
          <Choice label="Show gains as" options={GAIN_UNITS} value={prefs.gainUnit} onPick={(v) => updatePrefs({ gainUnit: v })} />
        ) : null}

        {canCompare ? (
          <label className={labelClass}>
            Compare to
            <select
              value={prefs.compareTo}
              onChange={(e) => updatePrefs({ compareTo: e.target.value as CompareTo })}
              className={selectClass}
            >
              {COMPARE_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {noteToggle || weightToggle ? (
          <div className="flex flex-col">
            {noteToggle ? <SwitchRow label="Show my notes" on={showNotes} set={setShowNotes} /> : null}
            {weightToggle ? <SwitchRow label="Show body weight" on={showWeight} set={setShowWeight} /> : null}
          </div>
        ) : null}

        <p className="text-xs leading-[1.4] text-muted">
          Body weight and notes stay off the card unless you switch them on.
          {background === "photo" ? " Your photo never leaves this phone until you share it." : ""}
        </p>
        {status ? (
          <p role="status" className="text-xs font-medium text-ink">
            {status}
          </p>
        ) : null}
        <div className="share-actions grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={save}
            disabled={!ready}
            className="btn-secondary min-h-[48px] rounded-control text-sm"
          >
            Save image
          </button>
          <button
            type="button"
            onClick={share}
            disabled={!ready}
            aria-label={`Share the ${TAB_NAME[tab].toLowerCase()} card`}
            className="btn-primary min-h-[48px] rounded-control text-sm"
          >
            Share
          </button>
        </div>
      </section>
    </>,
    document.body
  );
}

// A button that opens the sheet (for server-rendered pages: pass plain data).
export function ShareButton({
  bundle,
  initialTab = "session",
  label,
  ariaLabel,
  className = "btn-secondary text-sm",
}: {
  bundle: ShareBundle;
  initialTab?: CardKind;
  label: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    ref.current?.focus();
  }, []);
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
        className={className}
      >
        {label}
      </button>
      {open ? <ShareSheet bundle={bundle} initialTab={initialTab} onClose={close} /> : null}
    </>
  );
}
