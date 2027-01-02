import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { kgToLbs } from "@/lib/units";
import { DEFAULT_TZ, hourLabel, prettyDate, todayLocal } from "@/lib/time";
import { PRIMARY_GOALS } from "@/lib/onboarding-options";
import { goalsFromProfile } from "@/lib/onboarding";
import { dayEndMode } from "@/lib/goal-change";
import { LOOK_COOKIE, isLook, mmss, toRestPrefs } from "@/lib/look";
import { getCurrentUser } from "@/lib/session";
import { getCurrentAccess } from "@/lib/access";
import { OWNER_USER_ID } from "@/lib/owner";
import { Chevron, GroupTitle, LinkRow, RowText } from "@/components/app/ui";
import { StatRow, SubPage } from "@/components/app/sub-page";
import { LookSwitch } from "@/components/app/look-switch";
import { DeleteMyData } from "@/components/app/delete-my-data";
import { TakeTourRow } from "@/components/app/tour-launchers";
import { ProfilePhoto } from "@/components/app/profile-photo";
import { LINE_LABEL, toLineMode } from "@/lib/coach-lines";
import { FIGURE_LABEL, toFigure } from "@/lib/figure";
import { focusNames, toFocus } from "@/lib/focus";
import { loadAvatar } from "@/lib/avatar";

// "You": the look, then everything from signup and the app's settings, each on
// its own page. BMI is never shown here.
export default async function ProfilePage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [{ data: p }, { data: latest }, access, { data: prefs }, avatar] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "display_name, height_cm, sex, weight_unit, timezone, coach_persona, day_end_mode, day_end_hour, primary_goal, goals, training_days_per_week, health_data_consent_at"
      )
      .eq("id", user.id)
      .single(),
    supabase.from("weights").select("kg").eq("user_id", user.id).order("measured_on", { ascending: false }).limit(1).maybeSingle(),
    getCurrentAccess().catch(() => null),
    // Own query: before migration 017 it just comes back empty (defaults).
    supabase.from("profiles").select("theme, rest_auto, rest_seconds").eq("id", user.id).maybeSingle(),
    loadAvatar(),
  ]);
  const lineMode = toLineMode(p?.coach_persona);
  const figure = toFigure(p?.coach_persona, p?.sex);
  const owner = access?.role === "owner";
  // Delete: never for the owner (by id or row), and never when the access
  // lookup failed (getCurrentAccess throws → null) — fail closed.
  const canDelete = !!access && !owner && user.id !== OWNER_USER_ID;

  // Medical data is read ONLY when consent is on.
  let healthHint = "Off. Turn it on to plan around an injury";
  if (p?.health_data_consent_at != null) {
    const { data: conds } = await supabase
      .from("medical_conditions")
      .select("condition, until")
      .eq("user_id", user.id)
      .eq("active", true)
      .order("created_at", { ascending: true });
    const today = todayLocal((p?.timezone as string | null) ?? DEFAULT_TZ);
    const live = (conds ?? []).filter((c) => !c.until || (c.until as string) >= today);
    healthHint = live.length
      ? live
          .slice(0, 2)
          .map((c) => `${c.condition as string}${c.until ? ` · until ${prettyDate(c.until as string)}` : ""}`)
          .join(", ") + (live.length > 2 ? ` and ${live.length - 2} more` : "")
      : "Nothing saved right now";
  }

  const unit: "kg" | "lbs" = p?.weight_unit === "lbs" ? "lbs" : "kg";
  const weightKg = latest?.kg != null ? Number(latest.kg) : null;
  const days = Number(p?.training_days_per_week) || 4;
  const goalNames = goalsFromProfile(p?.primary_goal, p?.goals).map((g) => PRIMARY_GOALS.find((o) => o.value === g)?.label ?? g);
  const rest = toRestPrefs(prefs);
  const mode = dayEndMode(p?.day_end_mode);
  const dayHint =
    mode === "midnight" ? `At midnight, ${((p?.timezone as string | null) ?? DEFAULT_TZ).split("/").pop()?.replace(/_/g, " ")} time` : mode === "time" ? `At ${hourLabel(Number(p?.day_end_hour) || 4)}` : "When I tap End my day";
  const cookieLook = cookies().get(LOOK_COOKIE)?.value;
  const look = isLook(prefs?.theme) ? prefs.theme : isLook(cookieLook) ? cookieLook : "dark";

  return (
    <SubPage title="You" back="/" backLabel="Back">
      <ProfilePhoto name={(p?.display_name as string | null) ?? ""} choice={avatar.choice} src={avatar.src} google={avatar.google} />
      <StatRow
        label="Body"
        items={[
          { k: "Height", v: p?.height_cm != null ? `${Math.round(Number(p.height_cm))} cm` : "—" },
          { k: "Weight", v: weightKg == null ? "—" : `${(unit === "lbs" ? kgToLbs(weightKg) : weightKg).toFixed(1)} ${unit}` },
          { k: "Trains each week", v: `${days} day${days === 1 ? "" : "s"}` },
        ]}
      />
      <div>
        <section>
          <h2 id="look-h" className="pb-2 text-xs font-semibold text-muted">
            Look
          </h2>
          <LookSwitch initial={look} />
        </section>

        <section aria-labelledby="about-h" className="pt-2">
          <GroupTitle id="about-h">About you</GroupTitle>
          <div className="rows">
            <LinkRow href="/profile/body" title="Body" hint="Name, height, birthday" />
            <LinkRow href="/profile/figure" title="Your 3D body" hint={`${figure ? FIGURE_LABEL[figure] : "Pick one"} · muscle map and exercises`} />
            <LinkRow
              href="/profile/goals"
              title="Goals"
              hint={goalNames.length > 1 ? `${goalNames[0]} · also ${goalNames.slice(1).join(", ").toLowerCase()}` : goalNames[0]}
            />
            <LinkRow href="/profile/training" title="Training and equipment" hint="Days, time, sports, gym and home gear" />
          </div>
        </section>

        <section aria-labelledby="coach-h">
          <GroupTitle id="coach-h">Your coach</GroupTitle>
          <div className="rows">
            <LinkRow href="/profile/focus" title="Focus areas" hint={focusNames(toFocus(p?.coach_persona)) || "None yet"} />
            <LinkRow href="/profile/notebook" title="Coach notebook" hint="Injuries, preferences, life" />
            <LinkRow href="/profile/health" title="Health and injuries" hint={healthHint} />
            <LinkRow href="/profile/coach-lines" title="Coach comments" hint={`After you log · ${LINE_LABEL[lineMode]}`} />
          </div>
        </section>

        <section aria-labelledby="app-h">
          <GroupTitle id="app-h">App</GroupTitle>
          <div className="rows">
            <LinkRow href="/profile/rest" title="Rest timer" hint={`${rest.auto ? "Starts after every set" : "Off"} · ${mmss(rest.seconds)}`} />
            <LinkRow href="/profile/units" title="Units and time zone" hint={`Weight in ${unit}`} />
            <LinkRow href="/profile/day" title="My day ends" hint={dayHint} />
            <LinkRow href="/profile/health-sync" title="Watch and phone sync" hint="Steps, burn, sleep" />
            <LinkRow href="/profile/notifications" title="Notifications" hint="Reminders on this phone and in the bell" />
            <TakeTourRow />
          </div>
        </section>

        {owner ? (
          <section aria-labelledby="people-h">
            <GroupTitle id="people-h">Friends</GroupTitle>
            <div className="rows">
              <LinkRow href="/profile/people" title="People" hint="Invite, see use, pause or remove" />
            </div>
          </section>
        ) : null}

        <section aria-labelledby="your-data-h">
          <GroupTitle id="your-data-h">Your data</GroupTitle>
          <div className="rows">
            <a href="/profile/export" download className="row">
              <RowText title="Download my data" hint="A file with everything you've logged" />
              <span className="text-muted">
                <Chevron dir="down" />
              </span>
            </a>
            <form action="/auth/signout" method="post" className="contents">
              <button type="submit" className="row">
                <RowText title="Sign out" />
              </button>
            </form>
            {canDelete ? <DeleteMyData /> : null}
          </div>
        </section>
      </div>
    </SubPage>
  );
}
