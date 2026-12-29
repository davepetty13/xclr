import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getUserTz } from "@/lib/goal-change";
import { todayLocal } from "@/lib/time";
import { loadInbox, type InboxItem } from "@/lib/inbox";
import { NotifyBell } from "@/components/app/notify-bell";
import { Avatar } from "@/components/app/avatar";
import { loadAvatar } from "@/lib/avatar";

// Bell + you, top right on Today, Train, Food and Goals.
export function TopActionsView({ items, name, photo }: { items: InboxItem[]; name: string; photo: string | null }) {
  return (
    <div className="-mr-1.5 flex shrink-0 items-center">
      <NotifyBell items={items} />
      <Link href="/profile" aria-label="You: look, profile and settings" className="flex h-11 w-11 items-center justify-center">
        <Avatar src={photo} name={name} className="h-[34px] w-[34px] rounded-control text-sm" />
      </Link>
    </div>
  );
}

export async function TopActions() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const tz = await getUserTz(supabase, user.id);
  const [items, { data }, avatar] = await Promise.all([
    loadInbox(supabase, user.id, tz, todayLocal(tz)).catch(() => [] as InboxItem[]),
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    loadAvatar(),
  ]);
  return <TopActionsView items={items} name={(data?.display_name as string | null) ?? ""} photo={avatar.src} />;
}

// The title line of a main screen.
export function ScreenHeader({ title }: { title: string }) {
  return (
    <header className="flex min-h-[44px] items-center justify-between gap-3">
      <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">{title}</h1>
      <TopActions />
    </header>
  );
}
