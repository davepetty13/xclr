import { StatRow, SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { DEFAULT_TZ, localDate, todayLocal } from "@/lib/time";
import { readHealthFields, readShareWithCoach } from "@/lib/health";
import { HealthSyncPanel } from "@/components/app/health-sync-panel";

function clock(iso: string, tz: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz });
}

export default async function HealthSyncPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, health_sync_fields")
    .eq("id", user.id)
    .maybeSingle();
  const tz = (profile?.timezone as string | null) ?? DEFAULT_TZ;
  const today = todayLocal(tz);

  const [{ data: tok }, { data: day }] = await Promise.all([
    supabase
      .from("health_sync_tokens")
      .select("created_at, last_used_at, sync_day, sync_count_today")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("health_daily")
      .select("source")
      .eq("user_id", user.id)
      .eq("local_date", today)
      .maybeSingle(),
  ]);

  // From config, never from request headers (a forged Host can't change the
  // link the user copies into their shortcut).
  const origin = (process.env.APP_URL || "https://xclr.vercel.app").replace(/\/+$/, "");
  const endpoint = `${origin}/api/health/sync`;

  const lastSync = tok?.last_used_at ? (tok.last_used_at as string) : null;
  const syncsToday = tok?.sync_day === today ? Number(tok.sync_count_today) || 0 : 0;
  const lastLabel = lastSync
    ? localDate(tz, new Date(lastSync)) === today
      ? clock(lastSync, tz)
      : new Date(lastSync).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: tz })
    : "Never";
  const from = day?.source === "health_connect" ? "Android" : day?.source === "other" ? "Other app" : day ? "Watch" : null;

  const band: { label: string; value: string; suffix?: string }[] = [
    { label: "Last sync", value: lastLabel },
    { label: "Syncs today", value: String(syncsToday), suffix: " of 3" },
    { label: "From", value: from ?? "—" },
  ];

  // Local minute of day, for ticking off sync times that have passed.
  const nowMin = (() => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .format(new Date())
      .split(":")
      .map(Number);
    return p[0] * 60 + p[1];
  })();

  return (
    <SubPage title="Watch and phone sync" hint="Apple Watch, Garmin and more · free">

      <StatRow label="Sync status" items={band.map((b) => ({ k: b.label, v: b.value, of: b.suffix }))} />

      <HealthSyncPanel
        endpoint={endpoint}
        hasLink={!!tok}
        fields={readHealthFields(profile?.health_sync_fields)}
        shareWithCoach={readShareWithCoach(profile?.health_sync_fields)}
        syncsToday={syncsToday}
        nowMin={nowMin}
      />
    </SubPage>
  );
}
