import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { getUserTz } from "@/lib/goal-change";
import { todayLocal } from "@/lib/time";
import { loadInbox, type InboxItem } from "@/lib/inbox";
import { NotifyBell } from "@/components/app/notify-bell";

// Bell + you, top right on Today, Train, Food and Goals.
export function TopActionsView({ items, name }: { items: InboxItem[]; name: string }) {
  return (
    <div className="-mr-1.5 flex shrink-0 items-center">
      <NotifyBell items={items} />
      <Link href="/profile" aria-label="You: look, profile and settings" className="flex h-11 w-11 items-center justify-center">
        <span aria-hidden="true" className="grid h-[34px] w-[34px] place-items-center rounded-control bg-segment font-display text-sm font-bold text-ink">
          {(name.trim()[0] ?? "Y").toUpperCase()}
        </span>
      </Link>
    </div>
  );
}

export async function TopActions() {
  const supabase = createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  const tz = await getUserTz(supabase, user.id);
  const [items, { data }] = await Promise.all([
    loadInbox(supabase, user.id, tz, todayLocal(tz)).catch(() => [] as InboxItem[]),
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  return <TopActionsView items={items} name={(data?.display_name as string | null) ?? ""} />;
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
