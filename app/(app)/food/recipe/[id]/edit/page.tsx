import { redirect } from "next/navigation";
import { RecipeBuilder } from "@/components/app/recipe-builder";
import { getCurrentUser } from "@/lib/session";
import { getRecipe } from "@/lib/recipe-data";

export const maxDuration = 60; // adding an ingredient is one short AI call

export default async function EditRecipePage({ params }: { params: { id: string } }) {
  const recipe = await getRecipe(params.id);
  if (!recipe) redirect("/food");
  const user = await getCurrentUser();
  return <RecipeBuilder recipe={recipe} userId={user?.id ?? ""} />;
}
