import { SubPage } from "@/components/app/sub-page";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { readPrefs } from "@/lib/notify-prefs";
import { pushConfigured, vapidPublicKey } from "@/lib/push";
import { NotifySettingsForm } from "@/components/app/notify-settings-form";

export default async function NotificationSettingsPage() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [{ data: row }, { count }] = await Promise.all([
    supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", user.id),
  ]);

  return (
    <SubPage title="Notifications" hint="On this phone, from the Home Screen app">

      <NotifySettingsForm
        initial={readPrefs(row as Record<string, unknown> | null)}
        pushReady={pushConfigured()}
        publicKey={vapidPublicKey()}
        devices={count ?? 0}
      />
    </SubPage>
  );
}
