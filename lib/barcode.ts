// Barcode scanner helpers (v3.18). Client-safe: no server imports.

export type ScannedProduct = {
  code: string;
  name: string;
  brand: string | null;
  serving: string | null; // "1 can (180 g)"
  serving_g: number | null;
  // Per ONE serving. null = unknown (never guessed).
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source: "mine" | "xclr" | "open_food_facts" | "label" | "manual";
};

// EAN-8 / EAN-13 / UPC-A / UPC-E / GTIN-14: digits only, 8–14 long.
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const d = raw.replace(/\D/g, "");
  return d.length >= 8 && d.length <= 14 ? d : null;
}

// GS1 check digit (EAN/UPC/GTIN). UPC-E (8 digits) passes as EAN-8 shape only.
export function validCheckDigit(code: string): boolean {
  if (!/^\d{8,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop() as number;
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

const num = (v: unknown, max: number): number | null => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 10) / 10 : null;
};
const text = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};

// Open Food Facts product JSON → per-serving numbers. Uses the label's own
// per-serving values when present, else per-100 g × serving grams. If neither
// gives calories, the product is treated as "not found" (nothing invented).
export function fromOpenFoodFacts(code: string, json: unknown): ScannedProduct | null {
  if (!json || typeof json !== "object") return null;
  const root = json as Record<string, unknown>;
  if (root.status !== 1 && root.status !== "success") return null;
  const p = root.product as Record<string, unknown> | undefined;
  if (!p) return null;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const name = text(p.product_name_en, 100) ?? text(p.product_name, 100);
  if (!name) return null;
  const brand = text(typeof p.brands === "string" ? p.brands.split(",")[0] : null, 60);
  const servingG = num(p.serving_quantity, 5000);
  const per = (key: string, max: number) => {
    const s = num(n[`${key}_serving`], max);
    if (s != null) return s;
    const h = num(n[`${key}_100g`], max);
    return h != null && servingG ? Math.round(((h * servingG) / 100) * 10) / 10 : null;
  };
  let kcal = per("energy-kcal", 5000);
  if (kcal == null) {
    const kj = per("energy-kj", 21000) ?? per("energy", 21000);
    kcal = kj != null ? Math.round(kj / 4.184) : null;
  }
  const servingText = text(p.serving_size, 60) ?? (servingG ? `${servingG} g` : null);
  // No serving size and no per-serving numbers → fall back to 100 g as "1 serving".
  if (kcal == null && !servingG) {
    const k100 = num(n["energy-kcal_100g"], 5000);
    if (k100 == null) return null;
    return {
      code,
      name,
      brand,
      serving: "100 g",
      serving_g: 100,
      kcal: k100,
      protein_g: num(n.proteins_100g, 500),
      carbs_g: num(n.carbohydrates_100g, 1000),
      fat_g: num(n.fat_100g, 500),
      source: "open_food_facts",
    };
  }
  if (kcal == null) return null;
  return {
    code,
    name,
    brand,
    serving: servingText,
    serving_g: servingG,
    kcal: Math.round(kcal),
    protein_g: per("proteins", 500),
    carbs_g: per("carbohydrates", 1000),
    fat_g: per("fat", 500),
    source: "open_food_facts",
  };
}

// Numbers the user (or the label photo) gives: sane ranges only.
export function cleanProduct(code: string, raw: unknown, source: ScannedProduct["source"]): ScannedProduct | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = text(r.name, 100);
  if (!name) return null;
  const kcal = num(r.kcal, 5000);
  if (kcal == null) return null;
  return {
    code,
    name,
    brand: text(r.brand, 60),
    serving: text(r.serving, 60),
    serving_g: num(r.serving_g, 5000),
    kcal,
    protein_g: num(r.protein_g, 500),
    carbs_g: num(r.carbs_g, 1000),
    fat_g: num(r.fat_g, 500),
    source,
  };
}

// The label-photo contract (Haiku vision, forced tool).
export const LABEL_SYSTEM = `You read a photo of a packaged food's Nutrition Facts label (Philippine, Asian or international packaging; English or Filipino). Return the numbers PER ONE SERVING exactly as printed.
- If the label only shows per 100 g/ml, set serving to "100 g" (or "100 ml") and give those numbers.
- kcal: use the Calories/Energy (kcal) line; if only kJ is printed, convert (kJ ÷ 4.184) and round.
- protein_g, carbs_g (total carbohydrate), fat_g (total fat): grams as printed; null if not printed.
- name: the product name if visible on the photo, else a short plain description ("Tuna flakes in oil").
- Never guess a number that isn't printed. If this isn't a nutrition label or it's unreadable, set needs_clarification to one short sentence and leave the numbers null.`;

export const LABEL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: ["string", "null"] },
    brand: { type: ["string", "null"] },
    serving: { type: ["string", "null"] },
    serving_g: { type: ["number", "null"] },
    kcal: { type: ["number", "null"] },
    protein_g: { type: ["number", "null"] },
    carbs_g: { type: ["number", "null"] },
    fat_g: { type: ["number", "null"] },
    needs_clarification: { type: ["string", "null"] },
  },
  required: ["name", "brand", "serving", "serving_g", "kcal", "protein_g", "carbs_g", "fat_g", "needs_clarification"],
} as const;

export const SERVING_STEPS = [0.5, 1, 1.5, 2, 3] as const;
