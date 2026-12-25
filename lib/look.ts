// The look (v4.0): dark is the default, light and "match phone" are choices.
// The cookie lets the server paint the right colours on the first frame; the
// profile row (migration 017) carries the choice to a new phone.
export const LOOKS = ["dark", "light", "auto"] as const;
export type Look = (typeof LOOKS)[number];
export const LOOK_COOKIE = "xclr-theme";
export const LOOK_LABEL: Record<Look, string> = { dark: "Dark", light: "Light", auto: "Match phone" };

export function isLook(v: unknown): v is Look {
  return typeof v === "string" && (LOOKS as readonly string[]).includes(v);
}

// Rest timer, saved to the profile too.
export const REST_MIN = 15;
export const REST_MAX = 600;
export const REST_DEFAULT = 90;
export type RestPrefs = { auto: boolean; seconds: number };
export function toRestPrefs(row: { rest_auto?: unknown; rest_seconds?: unknown } | null | undefined): RestPrefs {
  const s = Number(row?.rest_seconds);
  return {
    auto: row?.rest_auto !== false,
    seconds: Number.isFinite(s) && s >= REST_MIN && s <= REST_MAX ? Math.round(s) : REST_DEFAULT,
  };
}
export const mmss = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, "0")}`;
