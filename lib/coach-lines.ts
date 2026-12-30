// One short line from the coach after a log: good jobs, and (Honest only) a
// heads-up about the FOOD, never the person. Plain rules on saved numbers, no AI.
// Never comments on eating little, on the day's calorie total, or on which way
// a single weigh-in went. Sugar has no number in Xclr, so it never gets one here.

export const LINE_MODES = ["honest", "cheer", "off"] as const;
export type LineMode = (typeof LINE_MODES)[number];
export const LINE_LABEL: Record<LineMode, string> = { honest: "Honest", cheer: "Cheer only", off: "Off" };

// Saved in profiles.coach_persona.lines; nothing saved = Cheer only.
export function toLineMode(persona: unknown): LineMode {
  const v = persona && typeof persona === "object" ? (persona as Record<string, unknown>).lines : null;
  return (LINE_MODES as readonly unknown[]).includes(v) ? (v as LineMode) : "cheer";
}

export type LineFood = {
  name: string;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  is_estimate: boolean;
};

const pick = (list: string[], turn: number) => list[Math.abs(Math.round(turn)) % list.length];
const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0]?.slice(0, 20) ?? "";
const hey = (name: string | null | undefined) => (first(name) ? `, ${first(name)}` : "");

// "Coke Zero", "unsweetened", "protein bar" are not the sweet kind.
const NOT_SWEET = /\b(zero|diet|sugar[- ]?free|unsweetened|no sugar|(?:less|low|half|reduced) sugar|(?:less|not|half) sweet|(?:0|25|30|50)% (?:sugar|sweet)|stevia|protein)\b/i;
const NOT_CAKE = /\b(crab|fish|rice|corn|potato|radish|tofu)[- ]?cakes?\b|\b(lemon|lime|calamansi|kalamansi)[- ]juice\b/gi;
const SWEET_DRINK =
  /\b(spanish latte|(?:caramel|vanilla|hazelnut|white chocolate|matcha|brown sugar)\b.*\b(?:latte|macchiato|frappe)|mocha|frapp(?:e|uccino)s?|milk ?teas?|boba|sodas?|soft ?drinks?|coke|coca[- ]?cola|pepsi|sprite|mountain dew|iced tea|juice|lemonade|milk ?shakes?|gulaman|energy drink|red bull|hot chocolate|milo)\b/i;
const SWEET_FOOD =
  /\b(cakes?|cheesecakes?|cupcakes?|dough?nuts?|ice ?cream|halo[- ]?halo|leche flan|brownies?|cookies?|cand(?:y|ies)|chocolates?|pastr(?:y|ies)|cinnamon rolls?|turon|banana ?cue|kamote ?cue|halaya|maja blanca|buko pandan|ensaymada|condensed milk|polvoron|taho)\b/i;
const AIR_FRIED = /\bair[- ]?fr(?:y|ied|yer)\b/i;
const NOT_FRIED = /\bstir[- ]?fried\b|\b(fresh|sariwang?) lumpia\w*|\blumpia(?:ng)? (sariwa|fresh|ubod|hubad)\b|\bfried (rice|eggs?)\b|\b(no|not|without)\s+(deep[- ]?)?(fried|fries)\b/gi;
const FRIED =
  /\b(fried|crispy|kawali|chicharr?on|tempura|\w*katsu(?:don|\s?curry)?|karaage|kakiage|calamares|okoy|ukoy|tokneneng|prito(?:ng)?|tokwa.?t baboy|fish and chips|buffalo wings|fries|chicken ?joy|nuggets?|lumpia(?:ng)?|onion rings?|kwek[- ]?kwek)\b/i;

export function sweetKind(f: LineFood): "drink" | "food" | null {
  if (NOT_SWEET.test(f.name)) return null;
  const n = f.name.replace(NOT_CAKE, " ");
  const kind = SWEET_DRINK.test(n) ? "drink" : SWEET_FOOD.test(n) ? "food" : null;
  if (!kind) return null;
  // The saved numbers have to agree: a sweet thing has carbs.
  return f.carbs_g != null ? (f.carbs_g >= 15 ? kind : null) : (f.kcal ?? 0) >= 80 ? kind : null;
}

export function isFried(f: LineFood): boolean {
  if (AIR_FRIED.test(f.name) || !FRIED.test(f.name.replace(NOT_FRIED, " "))) return false;
  return f.fat_g != null ? f.fat_g >= 10 : (f.kcal ?? 0) >= 200;
}

const label = (f: LineFood) => {
  const n = f.name.split(",")[0].trim();
  return n && n.length <= 40 ? n : "That one";
};
const sum = (items: LineFood[], k: "kcal" | "protein_g" | "fat_g") => items.reduce((s, f) => s + (f[k] ?? 0), 0);
const known = (items: LineFood[], k: "kcal" | "protein_g" | "fat_g") => items.every((f) => f[k] != null);

function headsUp(items: LineFood[], turn: number, praisedProtein: boolean): string | null {
  const sweet = items.find((f) => sweetKind(f));
  if (sweet)
    return sweetKind(sweet) === "drink"
      ? pick([`${label(sweet)} is on the sweet side. Ask for less sweet next time.`, `${label(sweet)} is a sweet one. A smaller cup next time helps.`], turn)
      : pick([`${label(sweet)} is on the sweet side. Enjoy it, and make fruit the next sweet thing.`, `${label(sweet)} is a sweet one. Sharing it next time works too.`], turn);
  const fried = items.find(isFried);
  if (fried)
    return pick([`${label(fried)}: the fried part adds up on fat. Steamed or grilled is the lighter pick.`, `${label(fried)}: fried means extra fat. Try grilled next time.`], turn);
  const kcal = sum(items, "kcal");
  const fat = sum(items, "fat_g");
  const about = items.some((f) => f.is_estimate) ? "About " : "";
  if (known(items, "kcal") && known(items, "fat_g") && kcal >= 300 && fat >= 25 && (fat * 9) / kcal >= 0.4)
    return pick([`${about}${Math.round(fat)} g of fat in that. Go lean on the next one.`, `Heavy on fat, ${about.toLowerCase()}${Math.round(fat)} g. Make the next one lean.`], turn);
  // Never "good protein" and "light on protein" in one breath.
  const protein = sum(items, "protein_g");
  if (!praisedProtein && known(items, "kcal") && known(items, "protein_g") && kcal >= 400 && (protein * 4) / kcal < 0.12)
    return pick([`Light on protein for its size, ${about.toLowerCase()}${Math.round(protein)} g. Add some to the next one.`, `Only ${about.toLowerCase()}${Math.round(protein)} g of protein there. Get more in next time.`], turn);
  return null;
}

export function foodLine(o: {
  mode: LineMode;
  name: string | null;
  items: LineFood[];
  proteinToday: number; // after this log
  proteinTarget: number | null;
  turn: number; // how many foods are logged today, so the wording moves on
}): string | null {
  if (o.mode === "off" || !o.items.length) return null;
  const { items, turn } = o;
  const p = sum(items, "protein_g");
  const before = o.proteinToday - p;
  const today = Math.round(o.proteinToday);
  const goal = o.proteinTarget && o.proteinTarget > 0 ? o.proteinTarget : null;
  const about = items.some((f) => f.is_estimate) ? "About " : "";
  const passed = (mark: number) => goal != null && p > 0 && before < goal * mark && o.proteinToday >= goal * mark;

  // [on its own, short enough to go before a heads-up]
  let big: [string, string] | null = null;
  if (passed(1)) big = [pick([`${today} g of protein. That's your goal for today${hey(o.name)}. Great job.`, `Protein goal done, ${today} g${hey(o.name)}. That's how it's built.`], turn), `Protein goal done, ${today} g. Great job.`];
  else if (passed(0.5)) big = [pick([`${today} g of protein already${hey(o.name)}. More than halfway. Good job.`, `Past halfway on protein, ${today} g. Keep it rolling${hey(o.name)}.`], turn), `${today} g of protein today, past halfway. Good job.`];
  else if (p >= 25) big = [pick([`${about}${Math.round(p)} g of protein in one go. Strong pick${hey(o.name)}.`, `Good protein there, ${about.toLowerCase()}${Math.round(p)} g. Nice work.`], turn), `Good protein, ${about.toLowerCase()}${Math.round(p)} g.`];

  const heads = o.mode === "honest" ? headsUp(items, turn, big != null) : null;
  if (big) return heads ? `${big[1]} ${heads}` : big[0];
  if (heads) return heads;

  const kcal = sum(items, "kcal");
  const fat = sum(items, "fat_g");
  if (known(items, "kcal") && known(items, "fat_g") && kcal >= 200 && p >= 15 && (fat * 9) / kcal <= 0.2)
    return pick([`${about || "Only "}${Math.round(fat)} g of fat in that. Nice and lean${hey(o.name)}.`, `Lean and with protein in it. Good pick${hey(o.name)}.`], turn);
  return pick(
    [`Logged. Good job keeping track${hey(o.name)}.`, `Got it. Every log makes your plan smarter.`, `Logged. You're staying on top of it${hey(o.name)}.`, `Noted. This is the habit that works.`],
    turn
  );
}

export function weightLine(mode: LineMode, name: string | null, turn: number): string | null {
  if (mode === "off") return null;
  return pick([`Good job checking in${hey(name)}. The trend matters, not one reading.`, `Nice, that's one more dot on the line.`, `Good habit${hey(name)}. Look at the weeks, not the day.`], turn);
}

export function sleepLine(mode: LineMode, name: string | null, minutes: number | null, turn: number): string | null {
  if (mode === "off") return null;
  const t = minutes == null ? "" : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} m` : ""}`;
  if (minutes != null && minutes >= 420) return pick([`${t}. Great recovery${hey(name)}.`, `${t} of sleep. Your muscles thank you.`], turn);
  if (mode === "honest" && minutes != null && minutes < 360) return pick([`${t} is short. Try to get to bed earlier tonight.`, `Only ${t}. Take it easier today if you feel it.`], turn);
  return pick([`Good job tracking your sleep${hey(name)}.`, `Thanks for logging it${hey(name)}. Good habit.`], turn);
}

export function workoutLine(o: { mode: LineMode; name: string | null; sets: number; planned?: number; turn: number }): string | null {
  if (o.mode === "off" || o.sets < 1) return null;
  const s = `${o.sets} set${o.sets === 1 ? "" : "s"}`;
  if (o.mode === "honest" && o.planned && o.sets < o.planned / 2)
    return pick([`${o.sets} of ${o.planned} sets. A short one, but you showed up${hey(o.name)}.`, `${o.sets} of ${o.planned} sets today. Short beats skipped. Get the rest next time.`], o.turn);
  return pick([`${s} done, and you showed up. Good job${hey(o.name)}.`, `${s} in the book. That's how it's built${hey(o.name)}.`, `${s} done. Strong work${hey(o.name)}.`], o.turn);
}
