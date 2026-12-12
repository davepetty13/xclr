"use server";

import { createHmac, timingSafeEqual } from "crypto";
import { revalidatePath } from "next/cache";
import { OWNER_USER_ID } from "@/lib/owner";
import type Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateJson } from "@/lib/ai-json";
import { AI_BUDGET_SECONDS } from "@/lib/anthropic";
import { deadlineAfter } from "@/lib/ai-call";
import { PHOTO_BUCKET, removeUpload } from "@/lib/photos";
import { MEALS } from "@/lib/parse-schema";
import {
  LABEL_SCHEMA,
  LABEL_SYSTEM,
  cleanCode,
  cleanProduct,
  fromOpenFoodFacts,
  validCheckDigit,
  type ScannedProduct,
} from "@/lib/barcode";

// Barcode scanner (v3.18). Lookup order: the user's own library → products
// Xclr already knows (barcode_foods, shared facts only) → Open Food Facts.
// Not found → one Nutrition Facts photo, read by Haiku and deleted at once.
// The service role is used ONLY to write product facts into barcode_foods
// (users can't insert there), never for anyone's food log.

type Lookup = { ok: true; product: ScannedProduct | null } | { ok: false; error: string };

const MAX_LABEL_BYTES = 4 * 1024 * 1024;

async function me() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

const n = (v: unknown) => (v == null ? null : Number(v));

// A label read is signed by the server, so only numbers Xclr itself read from
// a photo (and the user didn't change) can be shared with the group.
function labelSig(p: ScannedProduct): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const payload = [p.code, p.name, p.kcal, p.protein_g, p.carbs_g, p.fat_g, p.serving ?? ""].join("|");
  return createHmac("sha256", `xclr-label:${key}`).update(payload).digest("hex");
}
function sigOk(p: ScannedProduct, sig: unknown): boolean {
  if (typeof sig !== "string" || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const a = Buffer.from(labelSig(p), "hex");
  const b = Buffer.from(sig, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

// Service-role writes skip RLS, so check membership here too (not only in middleware).
async function isMember(supabase: ReturnType<typeof createClient>): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_member");
  return !error && data === true;
}

export async function lookupBarcode(raw: string): Promise<Lookup> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const code = cleanCode(raw);
  if (!code) return { ok: false, error: "That doesn't look like a barcode number (8–14 digits)." };

  // 1. My own numbers for this barcode.
  const { data: mine } = await supabase
    .from("food_library")
    .select("name, serving, kcal, protein_g, carbs_g, fat_g")
    .eq("user_id", user.id)
    .eq("barcode", code)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (mine && mine.kcal != null) {
    return {
      ok: true,
      product: {
        code,
        name: mine.name as string,
        brand: null,
        serving: (mine.serving as string | null) ?? null,
        serving_g: null,
        kcal: n(mine.kcal),
        protein_g: n(mine.protein_g),
        carbs_g: n(mine.carbs_g),
        fat_g: n(mine.fat_g),
        source: "mine",
      },
    };
  }

  // 2. A product Xclr already knows.
  const { data: known } = await supabase
    .from("barcode_foods")
    .select("name, brand, serving, serving_g, kcal, protein_g, carbs_g, fat_g")
    .eq("code", code)
    .maybeSingle();
  if (known) {
    return {
      ok: true,
      product: {
        code,
        name: known.name as string,
        brand: (known.brand as string | null) ?? null,
        serving: (known.serving as string | null) ?? null,
        serving_g: n(known.serving_g),
        kcal: n(known.kcal),
        protein_g: n(known.protein_g),
        carbs_g: n(known.carbs_g),
        fat_g: n(known.fat_g),
        source: "xclr",
      },
    };
  }

  // 3. Open Food Facts (free). A slow or failed lookup is just "not found".
  let product: ScannedProduct | null = null;
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,brands,serving_size,serving_quantity,nutriments`,
      {
        headers: { "User-Agent": "Xclr/1.0 (personal fitness app; xclr.vercel.app)" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (res.ok) product = fromOpenFoodFacts(code, await res.json());
  } catch (e) {
    console.error(`[barcode] open food facts lookup failed: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (product && (await isMember(supabase))) {
    // Remember it so the next scan (anyone's) skips the outside lookup.
    const { error } = await createAdminClient()
      .from("barcode_foods")
      .upsert(
        {
          code,
          name: product.name,
          brand: product.brand,
          serving: product.serving,
          serving_g: product.serving_g,
          kcal: product.kcal,
          protein_g: product.protein_g,
          carbs_g: product.carbs_g,
          fat_g: product.fat_g,
          source: "open_food_facts",
        },
        { onConflict: "code", ignoreDuplicates: true }
      );
    if (error) console.error(`[barcode] cache failed: ${error.message}`);
  }
  return { ok: true, product };
}

// One photo of the Nutrition Facts label → per-serving numbers for the user to
// check. The photo is deleted as soon as it's read (never kept).
export async function readNutritionLabel(
  storagePath: string,
  rawCode: string
): Promise<{ ok: true; product: ScannedProduct; sig: string } | { ok: false; error: string }> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof storagePath !== "string" || !new RegExp(`^${user.id}/[0-9a-f-]{36}\\.jpg$`).test(storagePath))
    return { ok: false, error: "That upload doesn't look right. Try again." };
  const code = cleanCode(rawCode);
  if (!code) {
    await removeUpload(supabase, storagePath);
    return { ok: false, error: "Scan the barcode again first." };
  }
  let base64: string;
  try {
    const { data: blob, error } = await supabase.storage.from(PHOTO_BUCKET).download(storagePath);
    if (error || !blob) return { ok: false, error: "Couldn't open the photo. Try again." };
    if (blob.size > MAX_LABEL_BYTES) return { ok: false, error: "That photo is too large. Try again." };
    base64 = Buffer.from(await blob.arrayBuffer()).toString("base64"); // never logged
  } finally {
    await removeUpload(supabase, storagePath);
  }

  const user_content: Anthropic.ContentBlockParam[] = [
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64 } },
    { type: "text", text: "Read this Nutrition Facts label." },
  ];
  const ai = await generateJson({
    job: "vision",
    system: LABEL_SYSTEM,
    user: user_content,
    schema: LABEL_SCHEMA,
    toolName: "read_label",
    maxTokens: 800,
    deadline: deadlineAfter(AI_BUDGET_SECONDS.chat),
    track: { supabase, userId: user.id },
  });
  if (!ai.ok) return { ok: false, error: ai.error };
  const d = ai.data as Record<string, unknown>;
  if (typeof d.needs_clarification === "string" && d.needs_clarification.trim())
    return { ok: false, error: `${d.needs_clarification.trim().slice(0, 200)} Try another photo of the label.` };
  const product = cleanProduct(code, d, "label");
  if (!product) return { ok: false, error: "Couldn't read the calories on that label. Try a closer, straighter photo." };
  return { ok: true, product, sig: labelSig(product) };
}

// Add the scanned food to today's log, remember it in my library (with the
// barcode), and — for a product Xclr didn't know — save its facts for
// everyone's next scan.
export async function logScannedFood(input: {
  code: string;
  product: unknown;
  source: string;
  servings: number;
  meal: string | null;
  edited: boolean;
  sig?: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const code = cleanCode(input?.code);
  if (!code) return { ok: false, error: "Scan the barcode again." };
  const src = ["mine", "xclr", "open_food_facts", "label", "manual"].includes(input.source)
    ? (input.source as ScannedProduct["source"])
    : "manual";
  const p = cleanProduct(code, input.product, src);
  if (!p) return { ok: false, error: "Add a name and the calories first." };
  const servings = Number(input.servings);
  if (!Number.isFinite(servings) || servings < 0.25 || servings > 10)
    return { ok: false, error: "Pick how much you had (¼ to 10 servings)." };
  const meal = input.meal && (MEALS as readonly string[]).includes(input.meal) ? input.meal : null;
  const times = (v: number | null) => (v == null ? null : Math.round(v * servings * 10) / 10);
  const name = p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name;
  const servingLabel = p.serving
    ? servings === 1
      ? p.serving
      : `${servings} × ${p.serving}`
    : `${servings} serving${servings === 1 ? "" : "s"}`;

  const { error } = await supabase.from("food_logs").insert({
    user_id: user.id,
    logged_at: new Date().toISOString(),
    meal,
    name: name.slice(0, 120),
    serving: servingLabel.slice(0, 80),
    kcal: times(p.kcal),
    protein_g: times(p.protein_g),
    carbs_g: times(p.carbs_g),
    fat_g: times(p.fat_g),
    source: "barcode",
    is_estimate: false,
  });
  if (error) {
    console.error(`[barcode] log failed: ${error.message}`);
    return { ok: false, error: "Couldn't add that. Try again." };
  }

  // My library: one serving, tagged with the barcode (quick-add next time).
  const pattern = name.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data: existing } = await supabase
    .from("food_library")
    .select("id, times_logged")
    .eq("user_id", user.id)
    .ilike("name", pattern)
    .maybeSingle();
  const libRow = {
    serving: p.serving,
    kcal: p.kcal,
    protein_g: p.protein_g,
    carbs_g: p.carbs_g,
    fat_g: p.fat_g,
    barcode: code,
    updated_at: new Date().toISOString(),
  };
  if (existing) {
    await supabase
      .from("food_library")
      .update({ ...libRow, times_logged: (Number(existing.times_logged) || 1) + 1 })
      .eq("id", existing.id as string)
      .eq("user_id", user.id);
  } else {
    await supabase.from("food_library").insert({ user_id: user.id, name, ...libRow, times_logged: 1 });
  }

  // Share with the group only numbers Xclr read from a label itself (signed,
  // unchanged) for a valid barcode nobody had yet. Typed or edited numbers stay
  // in the user's own library. The owner's corrections replace shared facts.
  let shared = false;
  const isOwner = user.id === OWNER_USER_ID;
  const fromLabel = src === "label" && !input.edited && sigOk(p, input.sig);
  if ((fromLabel || (isOwner && input.edited)) && validCheckDigit(code) && (await isMember(supabase))) {
    const { data: ins, error: shErr } = await createAdminClient()
      .from("barcode_foods")
      .upsert(
        {
          code,
          name: p.name,
          brand: p.brand,
          serving: p.serving,
          serving_g: p.serving_g,
          kcal: p.kcal,
          protein_g: p.protein_g,
          carbs_g: p.carbs_g,
          fat_g: p.fat_g,
          source: fromLabel ? "label" : "manual",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "code", ignoreDuplicates: !isOwner }
      )
      .select("code");
    if (shErr) console.error(`[barcode] share failed: ${shErr.message}`);
    shared = !!ins?.length;
  }

  revalidatePath("/food");
  revalidatePath("/");
  return {
    ok: true,
    message: `Added ${name}${meal ? ` to ${meal}` : ""}.${shared ? " Saved — the next scan of this barcode is instant." : ""}`,
  };
}
