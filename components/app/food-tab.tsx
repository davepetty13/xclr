"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  saveFoodEdit,
  removeFoodLog,
  quickAddFromLibrary,
} from "@/app/(app)/food/actions";
import { Chevron, Ring } from "@/components/app/ui";
import { BarcodeScanner } from "@/components/app/barcode-scanner";

type FoodRow = {
  id: string;
  name: string;
  serving: string | null;
  meal: string | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  is_estimate: boolean;
};
type LibRow = {
  id: string;
  name: string;
  serving: string | null;
  kcal: number | null;
  protein_g: number | null;
};

type RecipeRow = { id: string; name: string; kcal: number; protein_g: number }; // per 100 g

const SELECT_MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export function FoodTab({
  foods,
  library,
  dateLabel,
  defaultMeal,
  calTarget,
  proteinTarget,
  loadError = false,
  justLogged = false,
  scan = false,
  recipes,
  userId,
  topActions,
}: {
  foods: FoodRow[];
  library: LibRow[];
  dateLabel: string;
  defaultMeal: string; // from the time of day
  calTarget: number;
  proteinTarget: number;
  loadError?: boolean;
  scan?: boolean; // opened from Coach → Scan a barcode
  justLogged?: boolean; // back from logging a recipe portion
  recipes: RecipeRow[] | null; // null = couldn't load
  userId: string;
  topActions: React.ReactNode;
}) {
  const router = useRouter();
  const [meal, setMeal] = useState<string>(defaultMeal);
  const [added, setAdded] = useState<string | null>(justLogged && foods.length ? `Logged ${foods[foods.length - 1].name}, ${foods[foods.length - 1].serving ?? ""}.` : null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<FoodRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    // Said once, not again on a reload.
    if (justLogged) window.history.replaceState(window.history.state, "", "/food");
  }, [justLogged]);

  const kcalEaten = foods.reduce((s, f) => s + (Number(f.kcal) || 0), 0);
  const proteinNow = foods.reduce((s, f) => s + (Number(f.protein_g) || 0), 0);
  const left = calTarget - kcalEaten;

  const q = query.trim().toLowerCase();
  const shownRecipes = (recipes ?? []).filter((r) => !q || r.name.toLowerCase().includes(q));
  const shown = q ? library.filter((l) => l.name.toLowerCase().includes(q)) : library;

  async function run(fn: () => Promise<{ ok: boolean; error?: string; note?: string }>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r.ok) {
        setEditing(null);
        if (r.note) setAdded(r.note);
        router.refresh();
      } else {
        setError(r.error ?? "Something went wrong.");
      }
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-col gap-4 px-[22px] pb-8 pt-3.5">
      <header className="flex min-h-[44px] items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">Food</h1>
          <p className="text-xs text-muted">{dateLabel}</p>
        </div>
        {topActions}
      </header>

      <section aria-label="Today's food totals" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-display text-hero font-bold tracking-[-0.03em] text-ink">{fmt(Math.abs(left))}</p>
            <p className="text-base text-muted">{left >= 0 ? "calories left" : "calories over"}</p>
          </div>
          <Ring
            arcs={[
              { pct: kcalEaten / calTarget, color: "green" },
              { pct: proteinNow / proteinTarget, color: "amber" },
            ]}
            label={`Eaten ${fmt(kcalEaten)} of ${fmt(calTarget)} kcal, protein ${fmt(proteinNow)} of ${proteinTarget} g`}
          />
        </div>
        <dl className="flex gap-9">
          {[
            { k: "Eaten", v: fmt(kcalEaten), of: fmt(calTarget), dot: "bg-green" },
            { k: "Protein", v: fmt(proteinNow), of: `${proteinTarget} g`, dot: "bg-amber" },
          ].map((x) => (
            <div key={x.k}>
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${x.dot}`} />
                {x.k}
              </dt>
              <dd className="tnum whitespace-nowrap font-display text-lg font-bold text-ink">
                {x.v}
                <span className="font-sans text-xs font-normal text-muted"> / {x.of}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <BarcodeScanner userId={userId} meal={meal} startOpen={scan} />

      {error ? (
        <p role="alert" className="text-sm font-semibold text-ember-text">
          {error}
        </p>
      ) : null}

      {library.length || recipes?.length ? (
        <label className="field flex items-center gap-2.5 text-muted">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="shrink-0">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <span className="sr-only">Search your foods</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your foods"
            className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted"
          />
        </label>
      ) : null}

      <div role="group" aria-label="Which meal to add to" className="seg">
        {SELECT_MEALS.map((m) => (
          <button key={m} type="button" aria-pressed={meal === m} onClick={() => setMeal(m)} className="capitalize max-[350px]:!text-xs">
            {m}
          </button>
        ))}
      </div>

      <p role="status" className="text-sm font-semibold text-green empty:hidden">
        {added}
      </p>

      <section aria-labelledby="rec-h">
        <div className="flex min-h-[44px] items-center justify-between gap-3">
          <h2 id="rec-h" className="text-xs font-semibold text-muted">
            Your recipes
          </h2>
          <Link href="/food/recipe/new" className="btn-text">
            New recipe
          </Link>
        </div>
        {recipes == null ? (
          <p className="text-sm text-muted">Couldn&apos;t load your recipes. Try again in a moment.</p>
        ) : recipes.length === 0 ? (
          <p className="text-sm text-muted">Cooked a batch? List what went in once, then log any portion by weight.</p>
        ) : shownRecipes.length === 0 ? (
          <p className="text-sm text-muted">No recipe matches “{query}”.</p>
        ) : (
          <ul className="rows">
            {shownRecipes.map((r) => (
              <li key={r.id}>
                <Link href={`/food/recipe/${r.id}?meal=${meal}`} className="row">
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-ink">{r.name}</span>
                    <span className="tnum block text-xs text-muted">
                      Per 100 g · {fmt(r.kcal)} kcal · {fmt(r.protein_g)} g protein
                    </span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="lib-h">
        <h2 id="lib-h" className="text-xs font-semibold text-muted">
          Your library{library.length ? <> · tap to add to <span className="capitalize">{meal}</span></> : null}
        </h2>
        {library.length === 0 ? (
          <div className="flex flex-col gap-3 pt-2">
            <p className="text-sm text-muted">
              No saved dishes yet. When you log food in Coach, tap <strong className="text-ink">Save to library</strong> on it (or fix an
              estimate in Logged today) and it shows up here for one-tap adding.
            </p>
            <Link href="/chat" className="btn-primary self-start">
              Log a dish in Coach
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <p className="pt-2 text-sm text-muted">No dish in your library matches “{query}”.</p>
        ) : (
          <ul className="rows">
            {shown.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      setAdded(null);
                      const r = await quickAddFromLibrary(l.id, meal);
                      if (r.ok) setAdded(`Added ${l.name} to ${meal}.`);
                      return r;
                    })
                  }
                  aria-label={`Add ${l.name} to ${meal}${l.kcal != null ? `, ${Math.round(l.kcal)} calories` : ""}`}
                  className="row disabled:opacity-55"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-ink">{l.name}</span>
                    <span className="tnum block text-xs text-muted">
                      {[l.serving, l.protein_g != null ? `${Math.round(l.protein_g)} g protein` : null].filter(Boolean).join(" · ") || "\u00a0"}
                    </span>
                  </span>
                  <span className="tnum font-display text-lg font-bold text-ink">{l.kcal != null ? fmt(l.kcal) : "—"}</span>
                  <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-segment text-xl font-semibold leading-none text-green">
                    +
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="logged-h">
        <h2 id="logged-h" className="text-xs font-semibold text-muted">
          Logged today
        </h2>
        {loadError ? (
          <p role="alert" className="pt-2 text-sm text-muted">
            Couldn&apos;t load today&apos;s food. Try again in a moment.
          </p>
        ) : foods.length === 0 ? (
          <p className="pt-2 text-sm text-muted">
            {library.length ? "Nothing yet. Tap a dish above, or tell your coach." : "Nothing yet. Tell your coach what you ate."}
          </p>
        ) : (
          <>
            <ul className="rows">
              {foods.map((f) => (
                <li key={f.id}>
                  {editing?.id === f.id ? (
                    <div className="border-t border-hairline py-3">
                      <EditForm
                        food={editing}
                        busy={busy}
                        onChange={setEditing}
                        onCancel={() => setEditing(null)}
                        onRemove={() => void run(() => removeFoodLog(f.id))}
                        onSave={() =>
                          void run(() =>
                            saveFoodEdit(f.id, {
                              name: editing.name,
                              serving: editing.serving,
                              meal: editing.meal,
                              kcal: editing.kcal,
                              protein_g: editing.protein_g,
                              carbs_g: editing.carbs_g,
                              fat_g: editing.fat_g,
                            })
                          )
                        }
                      />
                    </div>
                  ) : (
                    <button type="button" onClick={() => setEditing(f)} aria-label={`Fix or remove ${f.name}`} className="row">
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold text-ink">
                          {f.name}
                          {f.serving ? <span className="font-normal text-muted">, {f.serving}</span> : null}
                        </span>
                        <span className="tnum block text-xs text-muted">
                          {f.meal ? <span className="capitalize">{f.meal}</span> : null}
                          {f.protein_g != null ? `${f.meal ? " · " : ""}${Math.round(f.protein_g)} g protein` : ""}
                          {f.is_estimate ? (
                            <>
                              {" · "}
                              <strong className="font-semibold text-amber-text">estimate</strong>
                            </>
                          ) : null}
                        </span>
                      </span>
                      <span className="tnum shrink-0 text-base text-muted">{f.kcal != null ? fmt(f.kcal) : "—"}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="border-t border-hairline pt-3 text-xs text-muted">Tap a food to fix or remove it. Xclr remembers the fix.</p>
          </>
        )}
      </section>
    </main>
  );
}

function EditForm({
  food,
  busy,
  onChange,
  onSave,
  onCancel,
  onRemove,
}: {
  food: FoodRow;
  busy: boolean;
  onChange: (f: FoodRow) => void;
  onSave: () => void;
  onCancel: () => void;
  onRemove: () => void;
}) {
  const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v) || null);
  const cell = "field tnum w-full text-sm font-medium outline-none placeholder:text-muted focus:border-green";
  return (
    <div className="space-y-2">
      <input
        className={cell}
        value={food.name}
        onChange={(e) => onChange({ ...food, name: e.target.value })}
        placeholder="Name"
        aria-label="Food name"
      />
      <input
        className={cell}
        value={food.serving ?? ""}
        onChange={(e) => onChange({ ...food, serving: e.target.value || null })}
        placeholder="Serving (e.g. 1 cup)"
        aria-label="Serving"
      />
      <div className="grid grid-cols-2 gap-2">
        <input
          className={cell}
          inputMode="decimal"
          value={food.kcal != null ? String(food.kcal) : ""}
          onChange={(e) => onChange({ ...food, kcal: numOrNull(e.target.value) })}
          placeholder="kcal"
          aria-label="Calories"
        />
        <input
          className={cell}
          inputMode="decimal"
          value={food.protein_g != null ? String(food.protein_g) : ""}
          onChange={(e) => onChange({ ...food, protein_g: numOrNull(e.target.value) })}
          placeholder="protein g"
          aria-label="Protein grams"
        />
        <input
          className={cell}
          inputMode="decimal"
          value={food.carbs_g != null ? String(food.carbs_g) : ""}
          onChange={(e) => onChange({ ...food, carbs_g: numOrNull(e.target.value) })}
          placeholder="carbs g"
          aria-label="Carbs grams"
        />
        <input
          className={cell}
          inputMode="decimal"
          value={food.fat_g != null ? String(food.fat_g) : ""}
          onChange={(e) => onChange({ ...food, fat_g: numOrNull(e.target.value) })}
          placeholder="fat g"
          aria-label="Fat grams"
        />
      </div>
      <button type="button" onClick={onSave} disabled={busy} className="btn-primary w-full">
        {busy ? "Saving…" : "Save and remember"}
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">
          Cancel
        </button>
        <button type="button" onClick={onRemove} disabled={busy} className="btn-secondary !text-ember-text">
          Remove
        </button>
      </div>
    </div>
  );
}
