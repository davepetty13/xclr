import { RecipeBuilder } from "@/components/app/recipe-builder";
import { getCurrentUser } from "@/lib/session";

// Reading the ingredient list is one short AI call (see recipe-actions.ts).
export const maxDuration = 60;

export default async function NewRecipePage() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <RecipeBuilder recipe={null} userId={user.id} />;
}
