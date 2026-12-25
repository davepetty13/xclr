import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { DEFAULT_TZ, addDays, localDate, prettyDate, todayLocal } from "@/lib/time";
import { AVOID_OPTIONS } from "@/lib/injury";
import { AddInjury } from "@/components/app/injury-prompt";
import { ProfileHealth, type HealthItem } from "@/components/app/profile-health";

const SOURCE_LABEL: Record<string, string> = {
  chat: "Added from chat",
  photo: "Added from a photo",
  manual: "Added by you",
};

export default async function HealthPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const { data: p } = await supabase.from("profiles").select("timezone, health_data_consent_at").eq("id", user.id).single();
  const tz = (p?.timezone as string | null) ?? DEFAULT_TZ;
  const consentOn = p?.health_data_consent_at != null;

  // Medical data is read ONLY when consent is on.
  let items: HealthItem[] = [];
  if (consentOn) {
    const { data: conds } = await supabase
      .from("medical_conditions")
      .select("id, condition, notes, source, created_at, until, avoid")
      .eq("user_id", user.id)
      .eq("active", true)
      .order("created_at", { ascending: true });
    items = (conds ?? []).map((c) => {
      const src = SOURCE_LABEL[(c.source as string | null) ?? "manual"] ?? SOURCE_LABEL.manual;
      const when = c.created_at ? prettyDate(localDate(tz, new Date(c.created_at as string))) : null;
      return {
        id: c.id as string,
        condition: c.condition as string,
        notes: (c.notes as string | null) ?? null,
        // Short-term injuries say until when (or that they ended).
        sourceLine: [
          c.until
            ? (c.until as string) >= todayLocal(tz)
              ? `Short-term · until ${prettyDate(c.until as string)}${
 Array.isArray(c.avoid) && c.avoid.length
 ? ` · ${(c.avoid as string[]).map((a) => AVOID_OPTIONS.find((o) => o.value === a)?.label ?? a).join(", ")}`
 : ""
 }`
              : `Ended ${prettyDate(c.until as string)}`
            : null,
          when ? `${src} · ${when}` : src,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    });
  }

  return (
    <SubPage title="Health and injuries">
      <ProfileHealth consentOn={consentOn} items={items} />
      <AddInjury today={todayLocal(tz)} hasConsent={consentOn} defaultUntil={addDays(todayLocal(tz), 14)} />
    </SubPage>
  );
}
