"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { logRecipe } from "@/app/(app)/food/recipe-actions";
import { StatRow } from "@/components/app/sub-page";
import { gramsFrom, portion, type Macros, type Recipe } from "@/lib/recipes";

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export function MacroRow({ label, m }: { label: string; m: Macros }) {
  return (
    <StatRow
      label={label}
      items={[
        { k: "kcal", v: fmt(m.kcal) },
        { k: "Protein", v: fmt(m.protein_g), of: " g" },
        { k: "Carbs", v: fmt(m.carbs_g), of: " g" },
        { k: "Fat", v: fmt(m.fat_g), of: " g" },
      ]}
    />
  );
}

// "How much did you eat?" Grams in, numbers shown before anything is logged.
export function RecipePortion({ recipe, defaultMeal, justSaved }: { recipe: Recipe; defaultMeal: string; justSaved: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("150");
  const [meal, setMeal] = useState(defaultMeal);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // Said once, not again on a reload.
    if (justSaved) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [justSaved]);
  const grams = gramsFrom(text, 5000);
  const tooMuch = grams == null && gramsFrom(text) != null;
  const quarter = Math.round((recipe.cooked_g ?? recipe.raw_g) / 4);
  const quick = [
    { g: 100, label: "100 g" },
    { g: 150, label: "150 g" },
    { g: 200, label: "200 g" },
    ...(quarter > 0 && quarter <= 5000 && ![100, 150, 200].includes(quarter) ? [{ g: quarter, label: "¼ of it" }] : []),
  ];

  async function log() {
    if (grams == null || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await logRecipe(recipe.id, grams, meal);
      if (r.ok) {
        router.replace("/food?logged=1");
        return; // stays busy until the next screen, so a second tap can't log twice
      }
      setError(r.error);
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <>
      {justSaved ? (
        <p role="status" className="text-sm font-semibold text-green">
          Recipe saved.
        </p>
      ) : null}
      <div>
        <label htmlFor="grams" className="block text-center text-xs font-semibold text-muted">
          How much did you eat?
        </label>
        <div className="flex items-baseline justify-center gap-1.5 pt-1">
          <input
            id="grams"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 7))}
            onFocus={(e) => e.target.select()}
            style={{ width: `${Math.max(2, text.length) + 0.5}ch` }}
            className="tnum border-b-2 border-control-border bg-transparent text-right font-display text-hero font-bold tracking-[-0.03em] text-ink outline-none focus:border-green"
          />
          <span className="text-xl text-muted">g</span>
        </div>
      </div>
      <div role="group" aria-label="Quick amounts" className="seg">
        {quick.map((q) => (
          <button key={q.label} type="button" aria-pressed={grams === q.g} onClick={() => setText(String(q.g))} className="max-[350px]:!text-xs">
            {q.label}
          </button>
        ))}
      </div>
      <div className="border-t border-hairline pt-3.5" aria-live="polite">
        <MacroRow label="This portion" m={portion(recipe.per100, grams ?? 0)} />
      </div>
      {recipe.cooked_g == null ? (
        <p className="text-xs text-muted">
          This recipe uses raw weight. Cooked food weighs less, so add the cooked weight in Edit recipe to get your plate right.
        </p>
      ) : null}
      <div role="group" aria-label="Which meal to add to" className="seg">
        {MEALS.map((m) => (
          <button key={m} type="button" aria-pressed={meal === m} onClick={() => setMeal(m)} className="capitalize max-[350px]:!text-xs">
            {m}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}
      <button type="button" onClick={() => void log()} disabled={grams == null || busy} className="btn-primary btn-lg w-full">
        {busy ? "Logging…" : tooMuch ? "Up to 5,000 g at a time" : grams == null ? "Type how many grams" : `Log ${grams.toLocaleString("en-US")} g to ${meal}`}
      </button>
      <Link href={`/food/recipe/${recipe.id}/edit`} className="btn-text self-center">
        Edit recipe
      </Link>
    </>
  );
}
