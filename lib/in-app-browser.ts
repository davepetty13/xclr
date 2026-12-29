// Apps that open links inside their own small browser. Google refuses sign-in
// there, so the login page sends people to a real browser instead. Only apps we
// can name (plus Android's own "wv" mark): a wrong guess would lock someone out,
// and Xclr opened from an iPhone Home Screen looks a lot like one of these.
export type InApp = { app: string | null; phone: "android" | "iphone" | "other" };

const APPS: [RegExp, string][] = [
  [/MicroMessenger/i, "WeChat"],
  [/MessengerForiOS|Orca-Android|MESSENGER/i, "Messenger"],
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/\bLine\//, "LINE"],
  [/Viber/i, "Viber"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Snapchat/i, "Snapchat"],
  [/Twitter for iPhone|TwitterAndroid/i, "X"],
];

export function inAppBrowser(ua: string): InApp | null {
  const phone = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/.test(ua) ? "iphone" : "other";
  const hit = APPS.find(([re]) => re.test(ua));
  if (hit) return { app: hit[1], phone };
  return phone === "android" && /; wv\)/.test(ua) ? { app: null, phone } : null;
}

// Android only: asks the phone to open the page in Chrome. Without Chrome it
// stays on this page, where "Copy link" still works.
export function chromeLink(url: string): string {
  const u = new URL(url);
  return `intent://${u.host}${u.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
}
