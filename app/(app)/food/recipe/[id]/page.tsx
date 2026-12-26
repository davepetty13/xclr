import { redirect } from "next/navigation";
import { SubPage } from "@/components/app/sub-page";
import { RecipePortion } from "@/components/app/recipe-portion";
import { getRecipe } from "@/lib/recipe-data";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getUserTz } from "@/lib/goal-change";
import { mealForLocalTime } from "@/lib/time";

export default async function RecipePage({ params, searchParams }: { params: { id: string }; searchParams: { meal?: string; saved?: string } }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const recipe = await getRecipe(params.id);
  if (!recipe) redirect("/food");
  const tz = await getUserTz(createClient(), user.id);
  const asked = searchParams.meal ?? "";
  const meal = ["breakfast", "lunch", "dinner", "snack"].includes(asked) ? asked : mealForLocalTime(new Date(), tz);
  return (
    <SubPage title={recipe.name} back="/food" backLabel="Back to Food">
      <RecipePortion recipe={recipe} defaultMeal={meal} justSaved={searchParams.saved === "1"} />
    </SubPage>
  );
}
