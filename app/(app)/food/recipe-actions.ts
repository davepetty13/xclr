"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { generateJson } from "@/lib/ai-json";
import { MEALS } from "@/lib/parse-schema";
import {
  INGREDIENTS_SCHEMA,
  INGREDIENTS_SYSTEM,
  MAX_INGREDIENTS,
  RECIPE_FIELDS,
  cleanIngredient,
  cleanText,
  fromReading,
  gramsFrom,
  gramsLabel,
  listLines,
  portion,
  recipeTotals,
  toRecipe,
  type Ingredient,
} from "@/lib/recipes";

// Recipe builder (v4.2). One Haiku call reads the ingredients; everything
// after that (totals, per 100 g, portions) is maths from lib/recipes.ts, done
// again here from the ingredients, so the phone's sums are never trusted.

type Fail = { ok: false; error: string };
const SIGNED_OUT: Fail = { ok: false, error: "You're signed out. Sign in again." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function me() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function readIngredients(text: string): Promise<{ ok: true; items: Ingredient[] } | Fail> {
  const { supabase, user } = await me();
  if (!user) return SIGNED_OUT;
  const lines = listLines(typeof text === "string" ? text : "");
  if (!lines.length) return { ok: false, error: "Type at least one ingredient." };
  if (lines.length > MAX_INGREDIENTS) return { ok: false, error: `That's a lot. Keep it to ${MAX_INGREDIENTS} ingredients.` };
  const r = await generateJson({
    job: "parse",
    system: INGREDIENTS_SYSTEM,
    user: `<ingredients>\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}\n</ingredients>`,
    schema: INGREDIENTS_SCHEMA,
    toolName: "read_ingredients",
    maxTokens: 400 + lines.length * 160,
    deadline: Date.now() + 40_000,
    effort: "low",
    track: { supabase, userId: user.id },
  });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, items: fromReading(lines, r.data) };
}

export async function saveRecipe(input: {
  id: string | null;
  name: string;
  items: unknown[];
  cooked_g: number | null;
}): Promise<{ ok: true; id: string } | Fail> {
  const { supabase, user } = await me();
  if (!user) return SIGNED_OUT;
  const name = cleanText(input?.name, 60);
  if (!name) return { ok: false, error: "Give the recipe a name." };
  const rawItems = Array.isArray(input.items) ? input.items : [];
  const items = rawItems.map(cleanIngredient);
  if (!items.length || items.length > MAX_INGREDIENTS || items.some((i) => !i || i.kcal == null || !(i.grams > 0)))
    return { ok: false, error: "Check the ingredients: each one needs a weight." };
  const ingredients = items as Ingredient[];
  const cooked = typeof input.cooked_g !== "number" ? null : gramsFrom(String(input.cooked_g));
  if (input.cooked_g != null && cooked == null) return { ok: false, error: "Check the cooked weight." };
  const t = recipeTotals(ingredients, cooked);
  if (t.raw_g > 100000) return { ok: false, error: "That batch is too big." };
  const row = {
    name,
    ingredients,
    raw_g: t.raw_g,
    cooked_g: cooked,
    ...t.total,
    fiber_g: t.fiber_g,
    updated_at: new Date().toISOString(),
  };
  if (input.id != null && !UUID.test(input.id)) return { ok: false, error: "That recipe is gone." };
  const { data, error } = input.id
    ? await supabase.from("recipes").update(row).eq("id", input.id).eq("user_id", user.id).select("id").maybeSingle()
    : await supabase.from("recipes").insert({ user_id: user.id, ...row }).select("id").maybeSingle();
  if (error) {
    if (error.code === "23505") return { ok: false, error: "You already have a recipe with that name. Pick another one." };
    console.error(`[recipe save] ${error.message}`);
    return { ok: false, error: "Couldn't save that. Try again." };
  }
  if (!data) return { ok: false, error: "That recipe is gone." };
  revalidatePath("/food");
  return { ok: true, id: data.id as string };
}

// Past logs keep their own numbers; only the recipe goes.
export async function deleteRecipe(id: string): Promise<{ ok: true } | Fail> {
  const { supabase, user } = await me();
  if (!user) return SIGNED_OUT;
  if (!UUID.test(id)) return { ok: false, error: "That recipe is gone." };
  const { error } = await supabase.from("recipes").delete().eq("id", id).eq("user_id", user.id);
  if (error) {
    console.error(`[recipe delete] ${error.message}`);
    return { ok: false, error: "Couldn't delete that. Try again." };
  }
  revalidatePath("/food");
  return { ok: true };
}

export async function logRecipe(id: string, grams: number, meal: string | null): Promise<{ ok: true } | Fail> {
  const { supabase, user } = await me();
  if (!user) return SIGNED_OUT;
  const g = typeof grams === "number" ? gramsFrom(String(grams), 5000) : null;
  if (g == null) return { ok: false, error: "Type how many grams you ate (up to 5,000)." };
  if (!UUID.test(id)) return { ok: false, error: "That recipe is gone." };
  const { data } = await supabase.from("recipes").select(RECIPE_FIELDS).eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!data) return { ok: false, error: "That recipe is gone." };
  const r = toRecipe(data as Record<string, unknown>);
  const { error } = await supabase.from("food_logs").insert({
    user_id: user.id,
    logged_at: new Date().toISOString(),
    meal: meal && (MEALS as readonly string[]).includes(meal) ? meal : null,
    name: r.name,
    serving: gramsLabel(g),
    ...portion(r.per100, g),
    source: "recipe",
    is_estimate: false,
  });
  if (error) {
    console.error(`[recipe log] ${error.message}`);
    return { ok: false, error: "Couldn't log that. Try again." };
  }
  await supabase.from("recipes").update({ last_used_at: new Date().toISOString() }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/food");
  revalidatePath("/");
  return { ok: true };
}
