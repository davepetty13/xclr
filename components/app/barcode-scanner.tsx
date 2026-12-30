"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBarcode, logScannedFood, readNutritionLabel } from "@/app/(app)/food/scan-actions";
import { toSmallJpeg } from "@/components/app/photo-reader";
import { SERVING_STEPS, cleanCode, type ScannedProduct } from "@/lib/barcode";
import { useFocusTrap } from "@/components/app/a11y";

// Food → Scan barcode. Camera scans by itself (EAN/UPC); found products show
// their numbers; a new product asks for one photo of the Nutrition Facts.
// Nothing is logged until the user taps Add.

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
type Stage = "camera" | "looking" | "found" | "new" | "reading";
type Draft = { name: string; brand: string; serving: string; kcal: string; protein_g: string; carbs_g: string; fat_g: string };

const toDraft = (p: ScannedProduct | null): Draft => ({
  name: p?.name ?? "",
  brand: p?.brand ?? "",
  serving: p?.serving ?? "",
  kcal: p?.kcal != null ? String(p.kcal) : "",
  protein_g: p?.protein_g != null ? String(p.protein_g) : "",
  carbs_g: p?.carbs_g != null ? String(p.carbs_g) : "",
  fat_g: p?.fat_g != null ? String(p.fat_g) : "",
});
const numOrNull = (s: string) => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? v : NaN;
};

const SOURCE_LINE: Record<ScannedProduct["source"], string> = {
  mine: "Your saved numbers",
  xclr: "Saved in Xclr",
  open_food_facts: "From Open Food Facts (public database)",
  label: "Read from your label photo, check them",
  manual: "Typed by you",
};

export function BarcodeScanner({ userId, meal: mealIn, startOpen = false }: { userId: string; meal: string; startOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!startOpen) return;
    setOpen(true);
    window.history.replaceState(window.history.state, "", "/food"); // a reload shouldn't open the camera again
  }, [startOpen]);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <div className="flex gap-2">
        <button ref={triggerRef} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} aria-label="Scan a barcode" className="btn-secondary flex-1 !px-1 text-sm">
          Scan
        </button>
        <Link href="/photo?kind=food" aria-label="Log food from a photo" className="btn-secondary flex-1 !px-1 text-sm">
          Photo
        </Link>
        <Link href="/chat" className="btn-secondary flex-1 !px-1 text-sm">
          Tell coach
        </Link>
      </div>
      {open ? (
        <ScannerFlow
          userId={userId}
          mealIn={mealIn}
          onClose={() => {
            setOpen(false);
            setTimeout(() => triggerRef.current?.focus(), 0);
          }}
        />
      ) : null}
    </>
  );
}

function ScannerFlow({ userId, mealIn, onClose }: { userId: string; mealIn: string; onClose: () => void }) {
  const router = useRouter();
  const headingId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const [stage, setStage] = useState<Stage>("camera");
  const [code, setCode] = useState("");
  const [typed, setTyped] = useState("");
  const [camError, setCamError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [product, setProduct] = useState<ScannedProduct | null>(null);
  const [sig, setSig] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState<Draft>(toDraft(null));
  const [editing, setEditing] = useState(false);
  const [servings, setServings] = useState(1);
  const [meal, setMeal] = useState<string>((MEALS as readonly string[]).includes(mealIn) ? mealIn : "snack");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const stopCamera = () => {
    stopRef.current?.();
    stopRef.current = null;
  };

  // Start the back camera and decode 1-D barcodes (EAN-13/8, UPC-A/E).
  useEffect(() => {
    if (stage !== "camera") return;
    let cancelled = false;
    (async () => {
      try {
        const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
        if (cancelled || !videoRef.current) return;
        const reader = new BrowserMultiFormatOneDReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          videoRef.current,
          (result) => {
            const c = result ? cleanCode(result.getText()) : null;
            if (c) {
              controls.stop();
              stopRef.current = null;
              if (navigator.vibrate) navigator.vibrate(40);
              void find(c);
            }
          }
        );
        if (cancelled) controls.stop();
        else stopRef.current = () => controls.stop();
      } catch (e) {
        const name = e instanceof Error ? e.name : "";
        setCamError(
          name === "NotAllowedError"
            ? "Camera is blocked for Xclr. Allow it in your phone's settings, or type the number below."
            : "Couldn't open the camera. Type the number under the barcode instead."
        );
      }
    })();
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  useEffect(() => () => stopCamera(), []);

  // Focus inside, Escape closes, no page scroll behind. Focus moves to the
  // dialog itself whenever the screen changes (camera ↔ sheet).
  useFocusTrap(dialogRef, true);
  useEffect(() => {
    dialogRef.current?.focus();
  }, [stage, done]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopCamera();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function find(c: string) {
    setCode(c);
    setSig(undefined);
    setError(null);
    setStage("looking");
    try {
      const r = await lookupBarcode(c);
      if (!r.ok) {
        setError(r.error);
        setStage("camera");
        return;
      }
      if (r.product) {
        setProduct(r.product);
        setDraft(toDraft(r.product));
        setEditing(false);
        setServings(1);
        setStage("found");
      } else setStage("new");
    } catch {
      setError("That took too long or the connection dropped. Try again.");
      setStage("camera");
    }
  }

  async function onLabel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setStage("reading");
    try {
      const blob = await toSmallJpeg(file);
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error: upErr } = await createClient().storage.from("xclr-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (upErr) throw new Error("upload");
      const r = await readNutritionLabel(path, code);
      if (!r.ok) {
        setError(r.error);
        setStage("new");
        return;
      }
      setProduct(r.product);
      setSig(r.sig);
      setDraft(toDraft(r.product));
      setEditing(true); // a label read is always checked by the user
      setServings(1);
      setStage("found");
    } catch {
      setError("Couldn't send the photo. Check your connection and try again.");
      setStage("new");
    }
  }

  function typeMyself() {
    setSig(undefined);
    setProduct({ code, name: "", brand: null, serving: null, serving_g: null, kcal: null, protein_g: null, carbs_g: null, fat_g: null, source: "manual" });
    setDraft(toDraft(null));
    setEditing(true);
    setServings(1);
    setStage("found");
  }

  async function add() {
    if (!product) return;
    const nums = { kcal: numOrNull(draft.kcal), protein_g: numOrNull(draft.protein_g), carbs_g: numOrNull(draft.carbs_g), fat_g: numOrNull(draft.fat_g) };
    if (!draft.name.trim() || nums.kcal == null || Object.values(nums).some((v) => Number.isNaN(v))) {
      setError("Add a name and the calories (numbers only).");
      setEditing(true);
      return;
    }
    const edited =
      draft.name !== (product.name ?? "") ||
      nums.kcal !== product.kcal ||
      nums.protein_g !== product.protein_g ||
      nums.carbs_g !== product.carbs_g ||
      nums.fat_g !== product.fat_g ||
      draft.serving !== (product.serving ?? "");
    setBusy(true);
    setError(null);
    try {
      const r = await logScannedFood({
        code,
        product: { name: draft.name, brand: draft.brand || null, serving: draft.serving || null, serving_g: product.serving_g, ...nums },
        source: product.source,
        servings,
        meal,
        edited,
        sig,
      });
      if (!r.ok) setError(r.error);
      else {
        setDone(r.message);
        router.refresh();
      }
    } catch {
      setError("That didn't go through. Try again.");
    }
    setBusy(false);
  }

  const close = () => {
    stopCamera();
    onClose();
  };
  const kcalTotal = (() => {
    const k = numOrNull(draft.kcal);
    return k != null && !Number.isNaN(k) ? Math.round(k * servings) : null;
  })();

  const field = "field w-full text-sm";
  const label = "flex min-w-0 flex-col gap-1 text-xs font-bold text-muted";

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      className={`fixed inset-0 z-40 outline-none ${stage === "camera" || stage === "looking" ? "bg-night" : ""}`}
    >
      {/* Camera stays behind everything while scanning */}
      {stage === "camera" || stage === "looking" ? (
        <div className="absolute inset-0 flex flex-col text-night-text">
          <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-[36%] h-40 rounded-[22px] border-[3px] border-night-text shadow-[0_0_0_999px_var(--camera-shade)]">
            <span className="absolute inset-x-4 top-1/2 h-0.5 bg-ember" />
          </div>
          <div className="relative flex items-center justify-between px-4 pt-[calc(14px+env(safe-area-inset-top))]">
            <button type="button" onClick={close} aria-label="Close scanner" className="btn-camera w-11 !px-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            <h2 id={headingId} className="text-sm font-bold">
              Scan barcode
            </h2>
            <span className="h-11 w-11" />
          </div>
          <p aria-live="polite" className="relative mt-auto px-6 text-center text-sm font-semibold">
            {stage === "looking" ? "Looking it up…" : camError ?? "Point at the barcode, it scans by itself"}
          </p>
          {error ? (
            <p role="alert" className="relative mx-6 mt-2 rounded-control bg-night px-3 py-2 text-center text-sm font-semibold text-night-text">
              {error}
            </p>
          ) : null}
          <form
            className="relative flex gap-2 px-4 pb-[calc(18px+env(safe-area-inset-bottom))] pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const c = cleanCode(typed);
              if (!c) setError("Type the 8–14 digits under the barcode.");
              else {
                stopCamera();
                void find(c);
              }
            }}
          >
            <label className="sr-only" htmlFor="barcode-typed">
              Barcode number
            </label>
            <input
              id="barcode-typed"
              inputMode="numeric"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Or type the number"
              className="min-h-[48px] min-w-0 flex-1 rounded-control bg-night-text px-3 text-base text-night placeholder:text-night placeholder:opacity-70"
            />
            <button type="submit" disabled={stage === "looking"} className="btn-camera">
              Look up
            </button>
          </form>
        </div>
      ) : (
        <>
          <div aria-hidden="true" onClick={close} className="absolute inset-0 bg-scrim" />
          <section className="pop absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto !rounded-b-none px-4 pb-[calc(18px+env(safe-area-inset-bottom))] pt-3">
            <span aria-hidden className="h-1 w-10 shrink-0 self-center rounded-sm bg-line" />
            {done ? (
              <>
                <h2 id={headingId} className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
                  Added ✓
                </h2>
                <p role="status" className="text-sm text-ink">
                  {done}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={close} className="btn-secondary text-sm">
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDone(null);
                      setTyped("");
                      setError(null);
                      setCamError(null);
                      setStage("camera");
                    }}
                    className="btn-primary text-sm"
                  >
                    Scan another
                  </button>
                </div>
              </>
            ) : stage === "new" || stage === "reading" ? (
              <>
                <p className="tnum text-xs text-muted">Barcode {code}</p>
                <h2 id={headingId} className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
                  New one! Snap the nutrition label
                </h2>
                <p className="text-sm text-muted">
                  This product isn&apos;t in the database yet. Take one photo of the <strong className="text-ink">Nutrition Facts</strong> on the pack.
                  Xclr reads it and remembers this barcode, so next time it&apos;s instant (for your friends too).
                </p>
                <label className={`btn-primary focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-green flex w-full cursor-pointer items-center justify-center text-sm ${stage === "reading" ? "pointer-events-none opacity-60" : ""}`}>
                  {stage === "reading" ? "Reading the label…" : "Snap the label"}
                  <input type="file" accept="image/*" capture="environment" onChange={onLabel} className="sr-only" disabled={stage === "reading"} />
                </label>
                <button type="button" onClick={typeMyself} disabled={stage === "reading"} className="btn-secondary w-full text-sm">
                  Type the numbers myself
                </button>
                {error ? (
                  <p role="alert" className="text-xs font-semibold text-ember-text">
                    {error}
                  </p>
                ) : null}
                <p className="text-center text-xs text-muted">The photo is read and deleted. Only the numbers you confirm are kept.</p>
              </>
            ) : product ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 id={headingId} className="font-display text-lg font-bold leading-tight tracking-[-0.01em] text-ink">
                      {draft.name || "New product"}
                    </h2>
                    <p className="text-xs text-muted">
                      {[draft.brand, draft.serving ? `1 serving = ${draft.serving}` : null].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-muted">{SOURCE_LINE[product.source]}</p>
                  </div>
                  <button type="button" onClick={close} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-segment text-ink">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>

                {editing ? (
                  <div className="grid grid-cols-2 gap-2">
                    <label className={`${label} col-span-2`}>
                      Name
                      <input value={draft.name} maxLength={100} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={field} />
                    </label>
                    <label className={label}>
                      1 serving is
                      <input value={draft.serving} maxLength={60} placeholder="1 can (180 g)" onChange={(e) => setDraft({ ...draft, serving: e.target.value })} className={field} />
                    </label>
                    <label className={label}>
                      Calories (kcal)
                      <input inputMode="decimal" value={draft.kcal} onChange={(e) => setDraft({ ...draft, kcal: e.target.value })} className={field} />
                    </label>
                    {(["protein_g", "carbs_g", "fat_g"] as const).map((k) => (
                      <label key={k} className={label}>
                        {k === "protein_g" ? "Protein (g)" : k === "carbs_g" ? "Carbs (g)" : "Fat (g)"}
                        <input inputMode="decimal" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} className={field} />
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2 rounded-tile bg-segment px-3 py-2.5">
                    {[
                      ["Calories", draft.kcal, ""],
                      ["Protein", draft.protein_g, " g"],
                      ["Carbs", draft.carbs_g, " g"],
                      ["Fat", draft.fat_g, " g"],
                    ].map(([l, v, u]) => (
                      <div key={l}>
                        <p className="text-xs font-bold text-muted">{l}</p>
                        <p className="tnum font-display text-lg font-bold text-ink">
                          {v === "" ? "—" : v}
                          <span className="text-xs text-muted">{u}</span>
                        </p>
                      </div>
                    ))}
                    <p className="col-span-4 text-xs text-muted">Per serving</p>
                  </div>
                )}

                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1 text-xs font-bold text-muted">How much?</legend>
                  <div className="flex flex-wrap gap-2">
                    {SERVING_STEPS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={servings === s}
                        onClick={() => setServings(s)}
                        className={`min-h-[44px] rounded-control px-3.5 text-sm font-bold ${servings === s ? "bg-ink text-paper" : "bg-segment text-ink"}`}
                      >
                        {s === 0.5 ? "½" : s === 1.5 ? "1½" : s} serving{s === 1 || s === 0.5 ? "" : "s"}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <label className={label}>
                  Meal
                  <select value={meal} onChange={(e) => setMeal(e.target.value)} className={`${field} capitalize`}>
                    {MEALS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                {error ? (
                  <p role="alert" className="text-xs font-semibold text-ember-text">
                    {error}
                  </p>
                ) : null}
                <button type="button" disabled={busy} onClick={() => void add()} className="btn-primary tnum w-full text-sm">
                  {busy ? "Adding…" : `Add to ${meal}${kcalTotal != null ? ` · ${kcalTotal.toLocaleString("en-US")} kcal` : ""}`}
                </button>
                {!editing ? (
                  <button type="button" onClick={() => setEditing(true)} className="min-h-[44px] text-xs font-bold text-ink underline">
                    Numbers look off? Fix them — saved for next time
                  </button>
                ) : null}
              </>
            ) : null}
          </section>
        </>
      )}
    </div>,
    document.body
  );
}
