import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";
import { OWNER_USER_ID } from "@/lib/owner";
import { getWeekStatus } from "@/lib/programs";
import { getUserTz } from "@/lib/goal-change";
import { zoneOf } from "@/lib/time";
import { prepareWeekPlan, retryFailedPlan } from "@/lib/weekly-plan";

// Weekly coach plan job. Supabase pg_cron calls this every 15 minutes with
// `Authorization: Bearer ${CRON_SECRET}`. For anyone whose training week has
// ended (after 5 AM their time), it starts the next week and asks the coach
// (Sonnet) for its plan, then sends "Your Week N plan is ready". At most two
// people per run, so a run always fits in time; the rest go next run.
// Safe to repeat: a week only advances once.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const a = createHash("sha256").update(header).digest();
  const b = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(a, b);
}

function localHour(zone: string): number {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date());
  return Number(h);
}

async function handle(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  const hardStop = started + 280_000;
  // The service role, used the same way as a user session: every query in the
  // plan engine is scoped to the one user it is working on.
  const admin = createAdminClient() as unknown as ReturnType<typeof createClient>;
  const out = { checked: 0, planned: 0, other: 0, failed: 0 };
  try {
    const { data: members } = await admin.from("app_members").select("user_id").neq("status", "paused").not("user_id", "is", null);
    const ids = Array.from(new Set([OWNER_USER_ID, ...(members ?? []).map((m) => m.user_id as string)]));
    let done = 0;
    for (const userId of ids) {
      if (done >= 2 || Date.now() > hardStop - 150_000) break;
      out.checked++;
      const tz = await getUserTz(admin, userId);
      const status = await getWeekStatus(admin, userId, tz);
      if (!status || localHour(zoneOf(tz)) < 5) continue;
      if (!status.weekEnded) {
        // This week's automatic build failed earlier → one retry.
        const rr = await retryFailedPlan(admin, userId, Math.min(hardStop, Date.now() + 240_000));
        if (rr !== "none") {
          done++;
          if (rr === "planned") out.planned++;
          else out.failed++;
        }
        continue;
      }
      done++;
      const r = await prepareWeekPlan(admin, userId, { deadline: Math.min(hardStop, Date.now() + 240_000), notify: true });
      if (!r.ok) {
        out.failed++;
        console.error(`[cron:weekly-plan] user=${userId} ${r.error}`);
      } else if (r.state === "planned") out.planned++;
      else out.other++;
    }
    console.info(`[cron:weekly-plan] checked=${out.checked} planned=${out.planned} other=${out.other} failed=${out.failed}`);
    return NextResponse.json(out, { status: out.failed ? 500 : 200 });
  } catch (err) {
    console.error(`[cron:weekly-plan] ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: "weekly plan failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
