"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserTz } from "@/lib/goal-change";
import { addDays, todayLocal } from "@/lib/time";

// Coach notebook — preferences and life/schedule notes (notebook_notes), plus the
// "How does it feel?" check on an injury whose end date has come. Own rows
// only (RLS + explicit user_id filter on every write).

type Result = { ok: true } | { ok: false; error: string };

async function me() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) || null : null;

type NoteInput = {
  kind: "preference" | "life";
  title: string;
  detail?: string | null;
  until?: string | null;
  since?: string | null;
  source?: "manual" | "skip_note" | "session_note";
  quote?: string | null;
};

function readNote(input: NoteInput, today: string): { ok: true; row: Record<string, unknown> } | { ok: false; error: string } {
  const kind = input?.kind === "life" ? "life" : input?.kind === "preference" ? "preference" : null;
  if (!kind) return { ok: false, error: "Pick a section." };
  const title = clean(input.title, 80);
  if (!title) return { ok: false, error: "Write what your coach should know." };
  const until = typeof input.until === "string" && DATE.test(input.until) ? input.until : null;
  if (until && (until < today || until > addDays(today, 730))) return { ok: false, error: "Pick an end date in the next two years." };
  const since = typeof input.since === "string" && DATE.test(input.since) && input.since <= addDays(today, 365) ? input.since : null;
  return {
    ok: true,
    row: { kind, title, detail: clean(input.detail, 300), until, since },
  };
}

export async function addNote(input: NoteInput): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  const today = todayLocal(await getUserTz(supabase, user.id));
  const r = readNote(input, today);
  if (!r.ok) return r;
  const source = input.source === "skip_note" || input.source === "session_note" ? input.source : "manual";
  const { count } = await supabase
    .from("notebook_notes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("active", true)
    .or(`until.is.null,until.gte.${today}`);
  if ((count ?? 0) >= 40) return { ok: false, error: "Your notebook is full. Remove something old first." };
  const { error } = await supabase.from("notebook_notes").insert({
    ...r.row,
    user_id: user.id,
    source,
    source_quote: source === "manual" ? null : clean(input.quote, 300),
  });
  if (error) {
    console.error(`[notebook] add failed: ${error.message}`);
    return { ok: false, error: "Couldn't save that. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function editNote(id: string, input: NoteInput): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, error: "That note is gone." };
  const today = todayLocal(await getUserTz(supabase, user.id));
  const r = readNote(input, today);
  if (!r.ok) return r;
  const { error } = await supabase
    .from("notebook_notes")
    .update({ ...r.row, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeNote(id: string): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, error: "That note is gone." };
  const { error } = await supabase.from("notebook_notes").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: "Couldn't remove that. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}

// "How does it feel?" — the injury's end date came. healed: bring the work
// back slowly. extend: still sore, two more weeks. unsure: ease in.
export async function answerInjuryCheck(id: string, answer: "healed" | "extend" | "unsure"): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, error: "That injury is gone." };
  if (answer !== "healed" && answer !== "extend" && answer !== "unsure") return { ok: false, error: "Pick an answer." };
  const { data: prof } = await supabase.from("profiles").select("health_data_consent_at").eq("id", user.id).maybeSingle();
  if (!prof?.health_data_consent_at) return { ok: false, error: "Turn on health notes first: You → Health and injuries." };
  const today = todayLocal(await getUserTz(supabase, user.id));
  const { data: row } = await supabase
    .from("medical_conditions")
    .select("until, checked_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!row?.until) return { ok: false, error: "That injury is gone." };
  // Only once, and only after the end date came (a second card is stale).
  if ((row.until as string) >= today || row.checked_at) return { ok: false, error: "Already answered — you're all set." };
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { check_answer: answer, checked_at: now, updated_at: now };
  if (answer === "extend") {
    patch.until = addDays(today, 14);
    // Ask again when the new date comes.
    patch.checked_at = null;
  }
  const { data: done, error } = await supabase
    .from("medical_conditions")
    .update(patch)
    .eq("id", id)
    .eq("user_id", user.id)
    .eq("until", row.until as string)
    .is("checked_at", null)
    .select("id");
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  if (!done?.length) return { ok: false, error: "Already answered — you're all set." };
  revalidatePath("/", "layout");
  return { ok: true };
}

// "Remove" on an injury or health note in the notebook (soft: active=false,
// same as Profile's resolve). Consent needed, like every health write.
export async function removeHealthItem(id: string): Promise<Result> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "You're signed out." };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, error: "That note is gone." };
  const { data: prof } = await supabase.from("profiles").select("health_data_consent_at").eq("id", user.id).maybeSingle();
  if (!prof?.health_data_consent_at) return { ok: false, error: "Turn on health notes first: You → Health and injuries." };
  const { error } = await supabase
    .from("medical_conditions")
    .update({ active: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Couldn't remove that. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}
