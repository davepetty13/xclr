import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { RECIPE_FIELDS, toRecipe, type Recipe } from "@/lib/recipes";

export async function getRecipe(id: string): Promise<Recipe | null> {
  const user = await getCurrentUser();
  if (!user || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await createClient().from("recipes").select(RECIPE_FIELDS).eq("id", id).eq("user_id", user.id).maybeSingle();
  // A failed load is not "no such recipe": show the error screen, keep the recipe.
  if (error) throw new Error(`recipe load failed: ${error.message}`);
  return data ? toRecipe(data as Record<string, unknown>) : null;
}
