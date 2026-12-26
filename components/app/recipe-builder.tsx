"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteRecipe, readIngredients, saveRecipe } from "@/app/(app)/food/recipe-actions";
import { MacroRow } from "@/components/app/recipe-portion";
import { SubPage } from "@/components/app/sub-page";
import { BackLink } from "@/components/app/back-link";
import { Chevron } from "@/components/app/ui";
import { MAX_INGREDIENTS, MAX_LIST_CHARS, cleanIngredient, gramsFrom, listLines, recipeTotals, type Ingredient, type Recipe } from "@/lib/recipes";

// New recipe: 1. type what went in, 2. check the weights, save.
// Editing opens straight on step 2. Weights change without AI; only a new
// ingredient is read.

type Row = { key: number; ing: Ingredient; grams: string; line: string }; // line = the text it was read from
type Draft = { name?: unknown; text?: unknown; cooked?: unknown; rows?: unknown };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const OFFLINE = "That didn't go through. Check your connection and try again.";

export function RecipeBuilder({ recipe, userId }: { recipe: Recipe | null; userId: string }) {
  const router = useRouter();
  const nextKey = useRef(0);
  const toRow = (ing: Ingredient, line: string, grams = ing.grams > 0 ? String(ing.grams) : ""): Row => ({ key: nextKey.current++, ing, line, grams });
  // This phone, this visit, this person: leaving or a reload must not eat a long list.
  const draftKey = `xclr.recipe.draft.${userId}`;

  const [step, setStep] = useState<"write" | "check">(recipe ? "check" : "write");
  const [name, setName] = useState(recipe?.name ?? "");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>(() => (recipe?.ingredients ?? []).map((x) => toRow(x, "")));
  const [cooked, setCooked] = useState(recipe?.cooked_g != null ? String(recipe.cooked_g) : "");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState<null | "read" | "add" | "save" | "delete">(null);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState("");
  const [loaded, setLoaded] = useState(false);
  const heading = useRef<HTMLDivElement>(null);
  const addBox = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (recipe) return;
    try {
      const d = JSON.parse(window.sessionStorage.getItem(draftKey) ?? "null") as Draft | null;
      if (typeof d?.name === "string") setName(d.name.slice(0, 60));
      if (typeof d?.text === "string") setText(d.text.slice(0, MAX_LIST_CHARS));
      if (typeof d?.cooked === "string") setCooked(d.cooked.slice(0, 8));
      if (Array.isArray(d?.rows))
        setRows(
          (d.rows as Partial<Row>[]).slice(0, MAX_INGREDIENTS).flatMap((r) => {
            const ing = cleanIngredient(r?.ing);
            return ing && typeof r.line === "string" ? [toRow(ing, r.line, typeof r.grams === "string" ? r.grams.slice(0, 7) : undefined)] : [];
          })
        );
    } catch {}
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (recipe || !loaded) return;
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify({ name, text, cooked, rows } satisfies Draft));
    } catch {}
  }, [recipe, loaded, draftKey, name, text, cooked, rows]);
  // "Tap again to delete" goes back to normal by itself.
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 5000);
    return () => window.clearTimeout(t);
  }, [sure]);

  function show(next: "write" | "check") {
    setError(null);
    setStep(next);
    window.scrollTo(0, 0);
    setTimeout(() => heading.current?.focus(), 0);
  }

  // Only lines that are new or changed are read; the rest keep your fixes.
  async function read() {
    setError(null);
    if (!name.trim()) return setError("Give the recipe a name.");
    const lines = listLines(text);
    if (!lines.length) return setError("Type what went in, with the weights.");
    if (lines.length > MAX_INGREDIENTS) return setError(`Keep it to ${MAX_INGREDIENTS} ingredients.`);
    const left = [...rows];
    const kept = lines.map((l) => {
      const i = left.findIndex((r) => r.line === l);
      return i < 0 ? null : left.splice(i, 1)[0];
    });
    const fresh = lines.filter((_, i) => !kept[i]);
    let items: Ingredient[] = [];
    if (fresh.length) {
      setBusy("read");
      try {
        const r = await readIngredients(fresh.join("\n"));
        if (!r.ok) {
          setBusy(null);
          return setError(r.error);
        }
        items = r.items;
      } catch {
        setBusy(null);
        return setError(OFFLINE);
      }
      setBusy(null);
    }
    let n = 0;
    setRows(kept.flatMap((k, i) => (k ? [k] : items[n] ? [toRow(items[n++], lines[i])] : [])));
    show("check");
  }

  async function add() {
    const lines = listLines(extra);
    if (!lines.length || busy) return;
    if (rows.length + lines.length > MAX_INGREDIENTS) return setError(`Keep it to ${MAX_INGREDIENTS} ingredients.`);
    setError(null);
    setBusy("add");
    try {
      const r = await readIngredients(extra);
      if (r.ok) {
        setRows((x) => [...x, ...r.items.map((ing, i) => toRow(ing, lines[i] ?? ""))]);
        setText((t) => [t.trimEnd(), ...lines].filter(Boolean).join("\n")); // step 1 stays the same list
        setExtra("");
        setSaid(`Added ${r.items.map((i) => i.name).join(", ")}`);
      } else setError(r.error);
    } catch {
      setError(OFFLINE);
    }
    setBusy(null);
  }

  function removeRow(row: Row) {
    setRows((x) => x.filter((y) => y.key !== row.key));
    setText((t) => {
      const all = t.split("\n");
      const i = all.findIndex((l) => listLines(l)[0] === row.line);
      return i < 0 ? t : all.filter((_, k) => k !== i).join("\n");
    });
    setError(null);
    setSaid(`Removed ${row.ing.name}`);
    setTimeout(() => addBox.current?.focus({ preventScroll: true }), 0);
  }

  const items: Ingredient[] = rows.map((r) => ({ ...r.ing, grams: gramsFrom(r.grams, 50000) ?? 0 }));
  const cookedG = cooked.trim() ? gramsFrom(cooked) : null;
  const cookedBad = !!cooked.trim() && cookedG == null;
  const t = recipeTotals(items, cookedG);
  const unread = items.some((i) => i.kcal == null);
  const noWeight = items.some((i) => i.kcal != null && !(i.grams > 0));
  const blocker = !rows.length
    ? "Add an ingredient first."
    : unread
      ? "Remove the ingredient we couldn't read, then add it again in other words."
      : noWeight
        ? "Every ingredient needs a weight."
        : cookedBad
          ? "Check the cooked weight."
          : null;
  // Heavier than what went in is possible (water you didn't list), but worth a look.
  const heavier = cookedG != null && t.raw_g > 0 && cookedG > t.raw_g * 1.02;

  async function save() {
    if (blocker || busy) return;
    setError(null);
    if (!name.trim()) return setError("Give the recipe a name.");
    setBusy("save");
    try {
      const r = await saveRecipe({ id: recipe?.id ?? null, name, items, cooked_g: cookedG });
      if (r.ok) {
        try {
          window.sessionStorage.removeItem(draftKey);
        } catch {}
        // Editing came from the portion page: go back to it, don't stack a second one.
        if (recipe && window.history.length > 1) router.back();
        else router.replace(`/food/recipe/${r.id}?saved=1`);
        router.refresh();
        return;
      }
      setError(r.error);
    } catch {
      setError(OFFLINE);
    }
    setBusy(null);
  }

  async function remove() {
    if (!recipe || busy) return;
    if (!sure) return setSure(true);
    setBusy("delete");
    try {
      const r = await deleteRecipe(recipe.id);
      if (r.ok) {
        router.replace("/food");
        router.refresh();
        return;
      }
      setError(r.error);
    } catch {
      setError(OFFLINE);
    }
    setBusy(null);
  }

  const problem = error ? (
    <p role="alert" className="text-sm font-semibold text-ember-text">
      {error}
    </p>
  ) : null;
  const nameField = (
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
      Name
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        placeholder="Honey garlic chicken"
        className="field w-full text-base font-medium text-ink placeholder:text-muted"
      />
    </label>
  );

  if (step === "write")
    return (
      <SubPage title="New recipe" back="/food" backLabel="Back to Food">
        {nameField}
        <div>
          <label htmlFor="list" className="mb-1.5 block text-xs font-semibold text-muted">
            What went in, one per line
          </label>
          <textarea
            id="list"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_LIST_CHARS}
            rows={7}
            placeholder={"600 g raw chicken breast\n2 tbsp honey\n30 g soy sauce"}
            aria-describedby="list-help"
            className="field block w-full !py-3 text-base leading-relaxed text-ink placeholder:text-muted"
          />
          <p id="list-help" className="pt-2 text-xs text-muted">
            Grams are best. Spoons and cups work too, we&apos;ll mark them as estimates.
          </p>
        </div>
        {problem}
        <button type="button" onClick={() => void read()} disabled={busy != null} className="btn-primary btn-lg w-full">
          {busy === "read" ? "Working it out…" : "Work it out"}
        </button>
      </SubPage>
    );

  return (
    <main className="flex flex-col gap-4 px-[22px] pb-8 pt-3.5">
      <header className="flex min-h-[44px] items-center gap-1">
        {recipe ? (
          <BackLink fallback={`/food/recipe/${recipe.id}`} label="Back" />
        ) : (
          <button type="button" onClick={() => show("write")} aria-label="Back to the list" className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-ink">
            <Chevron dir="left" />
          </button>
        )}
        <div ref={heading} tabIndex={-1} className="min-w-0 outline-none">
          <h1 className="break-words font-display text-2xl font-bold tracking-[-0.02em] text-ink">{recipe ? "Edit recipe" : name}</h1>
        </div>
      </header>
      {recipe ? nameField : null}

      <section aria-labelledby="ing-h">
        <h2 id="ing-h" className="text-xs font-semibold text-muted">
          Check the weights
        </h2>
        <ul className="rows">
          {rows.map((r, i) => {
            const g = items[i].grams;
            const ok = r.ing.kcal != null;
            return (
              <li key={r.key} className="flex min-h-[64px] items-center gap-2 border-t border-hairline py-2 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">{r.ing.name}</span>
                  {ok ? (
                    <span className="tnum block text-xs text-muted">
                      {fmt(((r.ing.kcal ?? 0) * g) / 100)} kcal · {fmt((r.ing.protein_g * g) / 100)} g protein
                      {r.ing.estimate ? (
                        <>
                          {" · "}
                          <strong className="font-semibold text-amber-text">estimate</strong>
                        </>
                      ) : null}
                    </span>
                  ) : (
                    <span className="block text-xs font-semibold text-ember-text">Couldn&apos;t read this one</span>
                  )}
                </span>
                {ok ? (
                  <span className="flex shrink-0 items-center gap-1.5">
                    <input
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={`${r.ing.name}, grams`}
                      value={r.grams}
                      onChange={(e) => {
                        const v = e.target.value.slice(0, 7);
                        // Typed by you: no longer our estimate.
                        setRows((x) => x.map((y) => (y.key === r.key ? { ...y, grams: v, ing: { ...y.ing, estimate: false } } : y)));
                      }}
                      className="field tnum !min-h-[44px] w-[72px] !px-2.5 text-right font-semibold"
                    />
                    <span className="text-xs text-muted">g</span>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => removeRow(r)}
                  aria-label={`Remove ${r.ing.name}`}
                  className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-muted"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
        {rows.length < MAX_INGREDIENTS ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
            className="flex gap-2 border-t border-hairline pt-3"
          >
            <input
              ref={addBox}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              maxLength={160}
              aria-label="Add an ingredient"
              placeholder="Add: 10 g garlic"
              className="field min-w-0 flex-1 text-base text-ink placeholder:text-muted"
            />
            <button type="submit" disabled={!extra.trim() || busy != null} className="btn-secondary shrink-0">
              {busy === "add" ? "Adding…" : "Add"}
            </button>
          </form>
        ) : null}
      </section>

      <section className="border-t border-hairline pt-3.5">
        <label htmlFor="cooked" className="mb-1.5 block text-xs font-semibold text-muted">
          Cooked weight of the whole dish <span className="font-normal">(optional)</span>
        </label>
        <span className="flex items-center gap-2">
          <input
            id="cooked"
            inputMode="decimal"
            autoComplete="off"
            value={cooked}
            onChange={(e) => setCooked(e.target.value.slice(0, 8))}
            aria-describedby="cooked-help"
            className="field tnum w-[120px] text-right font-semibold"
          />
          <span className="text-sm text-muted">g</span>
        </span>
        <p id="cooked-help" className="tnum pt-2 text-xs text-muted">
          {heavier
            ? `That's more than the ${fmt(t.raw_g)} g that went in. Fine if you added water, but check you took off the pot's weight.`
            : cookedG != null
              ? `Raw it was ${fmt(t.raw_g)} g. We use your cooked weight, so weigh your plate cooked.`
              : `Meat loses water when it cooks. Weigh the finished dish once, without the pot, and your portions come out right. Without it we use the raw ${fmt(t.raw_g)} g.`}
        </p>
      </section>

      {unread ? null : (
        <section aria-live="polite" className="flex flex-col gap-2.5 border-t border-hairline pt-3.5">
          <h2 className="text-xs font-semibold text-muted">Per 100 g</h2>
          <MacroRow label="Per 100 g" m={t.per100} />
          <p className="tnum text-xs text-muted">
            Whole dish: {fmt(t.total.kcal)} kcal, {fmt(t.total.protein_g)} g protein, {fmt(t.weight)}&nbsp;g
          </p>
          <p className="text-xs text-muted">
            Nutrition is our estimate for each ingredient. Got the label? Add it like this: 30 g whey, 400 kcal and 80 g protein per 100 g.
          </p>
        </section>
      )}

      {problem}
      <p id="blocker" role="status" className="text-sm font-semibold text-ember-text empty:hidden">
        {!error ? blocker : null}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      <button type="button" onClick={() => void save()} disabled={!!blocker || busy != null} aria-describedby="blocker" className="btn-primary btn-lg w-full">
        {busy === "save" ? "Saving…" : recipe ? "Save changes" : "Save recipe"}
      </button>
      {recipe ? (
        <button type="button" onClick={() => void remove()} disabled={busy != null} className="btn-text self-center !text-ember-text">
          {busy === "delete" ? "Deleting…" : sure ? "Tap again to delete. Past logs stay." : "Delete recipe"}
        </button>
      ) : null}
    </main>
  );
}
