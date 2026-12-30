// Local-calendar "today" for Xclr. The app used UTC days before v3, which made
// "today" reset at 8:00 AM in Manila. Every day boundary now goes through here.
// Stored data is unchanged: timestamps stay full timestamptz values.

export const DEFAULT_TZ = "Asia/Manila";

// "My day ends" (v3.16). A user's day can end at midnight (default), at a
// fixed early-morning hour, or when they tap "End my day" (with `hour` as the
// latest it can run to, so a forgotten tap never leaves a day open). Pass a
// DayClock anywhere a tz is taken and the helpers below follow the user's
// day; pass a plain tz string and they follow the calendar (Watch data).
export type DayEndMode = "midnight" | "time" | "tap";
export const DAY_END_HOURS = [1, 2, 3, 4, 5, 6] as const;
export const TAP_EARLIEST_HOUR = 18; // "End my day" works from 6 PM
export type DayClock = {
  tz: string;
  mode: DayEndMode;
  hour: number; // 1–6: the end time ("time") or the latest end ("tap")
  ends?: Record<string, string>; // tap mode: local date ended → ISO instant
};
export type TzLike = string | DayClock | null | undefined;

export function isDayClock(t: TzLike): t is DayClock {
  return typeof t === "object" && t !== null;
}

// The IANA zone of a tz or DayClock.
export function zoneOf(t: TzLike): string {
  return safeTz(isDayClock(t) ? t.tz : t);
}

function safeTz(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

// Minutes the zone is ahead of UTC at the given instant (Manila → 480).
function offsetMinutes(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

// The calendar date (YYYY-MM-DD) of an instant in a zone.
function calendarDate(zone: string, at: Date): string {
  const shifted = new Date(at.getTime() + offsetMinutes(zone, at) * 60_000);
  return shifted.toISOString().slice(0, 10);
}

// The UTC instant when a calendar date starts (local midnight) in a zone.
function calendarStart(dateISO: string, zone: string): Date {
  const guess = new Date(`${dateISO}T00:00:00Z`);
  const off = offsetMinutes(zone, guess);
  return new Date(guess.getTime() - off * 60_000);
}

// The date (YYYY-MM-DD) an instant belongs to: the user's day for a DayClock,
// the calendar day for a plain tz.
export function localDate(tz?: TzLike, at: Date = new Date()): string {
  const zone = zoneOf(tz);
  const cal = calendarDate(zone, at);
  if (!isDayClock(tz) || tz.mode === "midnight") return cal;
  const t = at.getTime();
  if (t < new Date(localDayStartISO(cal, tz)).getTime()) return addDays(cal, -1);
  // Tap mode: ended early (e.g. 10 PM) → the rest of the evening is tomorrow.
  if (t >= new Date(localDayStartISO(addDays(cal, 1), tz)).getTime()) return addDays(cal, 1);
  return cal;
}

// Today's date (YYYY-MM-DD) — the user's day for a DayClock. Always worked
// out from the clock, so after days away it is simply the real day again.
export function todayLocal(tz?: TzLike): string {
  return localDate(tz);
}

// Add whole days to a YYYY-MM-DD date.
export function addDays(dateISO: string, days: number): string {
  const d = new Date(`${dateISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The UTC instant (ISO string) when a local date starts — e.g. midnight in
// Manila on 2026-11-26 → "2026-11-25T16:00:00.000Z". Use for logged_at >= ...
// With a DayClock: when that user's day starts (e.g. 3 AM, or when they
// tapped "End my day" on the day before).
export function localDayStartISO(dateISO: string, tz?: TzLike): string {
  const zone = zoneOf(tz);
  const mid = calendarStart(dateISO, zone);
  if (!isDayClock(tz) || tz.mode === "midnight" || !(tz.hour >= 1 && tz.hour <= 6)) return mid.toISOString();
  const latest = mid.getTime() + tz.hour * 3_600_000;
  if (tz.mode === "tap") {
    const tapped = tz.ends?.[addDays(dateISO, -1)];
    const at = tapped ? new Date(tapped).getTime() : NaN;
    // Only a tap between 6 PM the evening before and the latest end counts.
    const earliest = mid.getTime() - (24 - TAP_EARLIEST_HOUR) * 3_600_000;
    if (Number.isFinite(at) && at >= earliest && at <= latest) return new Date(at).toISOString();
  }
  return new Date(latest).toISOString();
}

// Start of today and start of tomorrow (local), as UTC ISO strings.
export function todayWindow(tz?: TzLike): { start: string; end: string; date: string } {
  const date = todayLocal(tz);
  return { date, start: localDayStartISO(date, tz), end: localDayStartISO(addDays(date, 1), tz) };
}

// A timestamp to store for something eaten on a past local date (noon local,
// so it lands safely inside that day).
// Calendar noon is inside the user's day in every mode.
export function noonOnLocalDateISO(dateISO: string, tz?: TzLike): string {
  const start = calendarStart(dateISO, zoneOf(tz));
  return new Date(start.getTime() + 12 * 3_600_000).toISOString();
}

// "Wed, Nov 25" style label for a local date.
export function prettyDate(dateISO: string): string {
  const d = new Date(`${dateISO}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

// A sensible meal when the user didn't say one, from the local clock:
// 5:00–10:29 breakfast, 10:30–15:29 lunch, 15:30–17:29 snack,
// 17:30–21:59 dinner, otherwise snack.
export function mealForLocalTime(at: Date = new Date(), tz?: TzLike): "breakfast" | "lunch" | "snack" | "dinner" {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zoneOf(tz),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const t = h * 60 + m;
  if (t >= 300 && t < 630) return "breakfast";
  if (t >= 630 && t < 930) return "lunch";
  if (t >= 930 && t < 1050) return "snack";
  if (t >= 1050 && t < 1320) return "dinner";
  return "snack";
}

// "3 AM" style label for an hour 0–23.
export function hourLabel(h: number): string {
  const hr = ((h % 24) + 24) % 24;
  const suffix = hr < 12 ? "AM" : "PM";
  return `${hr % 12 === 0 ? 12 : hr % 12} ${suffix}`;
}

// What Today needs to show the "My day ends" state.
export function dayEndInfo(clock: DayClock, now: Date = new Date()) {
  const today = localDate(clock, now);
  const calToday = calendarDate(zoneOf(clock), now);
  const mid = calendarStart(today, zoneOf(clock)).getTime();
  const t = now.getTime();
  const tapMode = clock.mode === "tap" && clock.hour >= 1;
  // The latest moment today can run to (tomorrow at the set hour).
  const latestEnd = mid + 24 * 3_600_000 + clock.hour * 3_600_000;
  // A tap on the day before that actually started today.
  const prev = addDays(today, -1);
  const tapped = tapMode ? clock.ends?.[prev] : undefined;
  const endedPrevAt = tapped && localDayStartISO(today, clock) === new Date(tapped).toISOString() ? tapped : null;
  return {
    today,
    calToday,
    // Past midnight but the user's day hasn't ended yet.
    stillPrevious: today < calToday,
    canEnd: tapMode && t >= mid + TAP_EARLIEST_HOUR * 3_600_000 && t < latestEnd,
    endedPrevAt,
    canUndo: !!endedPrevAt && t < mid + clock.hour * 3_600_000,
    label:
      clock.mode === "midnight" || clock.hour < 1
        ? "resets 12 AM"
        : clock.mode === "time"
          ? `resets ${hourLabel(clock.hour)}`
          : "resets when you tap",
  };
}

// What the coach can wrap up right now (null = too early).
//  end     — tap mode, from 6 PM: ends today and gives its summary
//  summary — other modes from 6 PM: today so far; and in the first 5 hours of
//            a new day: the day that just ended
export type WrapUp = { action: "end" | "summary"; date: string };
export function wrapUp(clock: DayClock, now: Date = new Date()): WrapUp | null {
  const info = dayEndInfo(clock, now);
  const t = now.getTime();
  if (info.canEnd) return { action: "end", date: info.today };
  if (clock.mode !== "tap" && t >= calendarStart(info.today, zoneOf(clock)).getTime() + TAP_EARLIEST_HOUR * 3_600_000)
    return { action: "summary", date: info.today };
  if (t - new Date(localDayStartISO(info.today, clock)).getTime() < 5 * 3_600_000)
    return { action: "summary", date: addDays(info.today, -1) };
  return null;
}

// "Dec 14–20", or "Dec 28 – Jan 3" across months.
export function dateRange(fromISO: string, toISO: string): string {
  const f = new Date(`${fromISO}T12:00:00Z`);
  const t = new Date(`${toISO}T12:00:00Z`);
  const md = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  if (fromISO === toISO) return md(f);
  return f.getUTCMonth() === t.getUTCMonth() ? `${md(f)}–${t.getUTCDate()}` : `${md(f)} – ${md(t)}`;
}
