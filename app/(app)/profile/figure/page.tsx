import { SubPage } from "@/components/app/sub-page";
import { FigureForm } from "@/components/app/figure-form";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { toFigure } from "@/lib/figure";

export default async function FigurePage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await createClient().from("profiles").select("coach_persona, sex").eq("id", user.id).maybeSingle();
  return (
    <SubPage title="Your 3D body" hint="Shown in your muscle map and exercises">
      {error || !data ? (
        <p role="alert" className="text-base text-ink">Couldn&apos;t load this. Go back and try again.</p>
      ) : (
        <FigureForm initial={toFigure(data.coach_persona, data.sex)} />
      )}
      <p className="text-sm text-muted">It starts from your answer in Body. Changing it here only changes the figure, not your plan or calories.</p>
      {/* Required by the licence (CC BY 4.0). Keep it on a page people can open. */}
      <p className="text-xs text-muted">
        3D body: human-muscle-rig © 2026 Robin Neubauer, licensed under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">
          CC BY 4.0
        </a>
        . Adapted from BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International. Reshaped for Xclr.
      </p>
    </SubPage>
  );
}
