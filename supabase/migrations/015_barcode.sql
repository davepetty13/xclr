-- Xclr — Migration 015 (015_barcode.sql)
-- Barcode scanner (v3.18). Food → Scan barcode looks a product up in:
--   1. the user's own food library (food_library.barcode — their numbers win),
--   2. barcode_foods — products Xclr already knows (shared by the invite-only
--      group: product facts only, never who ate what),
--   3. Open Food Facts (free public database), then cached in barcode_foods.
-- Not found → one photo of the Nutrition Facts label, read by Haiku, confirmed
-- by the user, then saved to barcode_foods so the next scan is instant.
--
-- RLS + policy + indexes in this same file. Safe to re-run.

-- ============================================================
-- barcode_foods: shared product facts. Read by signed-in members; written
-- only by the server (service role): numbers from Open Food Facts, or from a
-- label photo Xclr itself read (signed, unedited). No "who added it" column.
-- ============================================================
create table if not exists barcode_foods (
  code text primary key check (code ~ '^[0-9]{8,14}$'),
  name text not null check (char_length(name) between 1 and 120),
  brand text check (brand is null or char_length(brand) <= 80),
  serving text check (serving is null or char_length(serving) <= 60),  -- "1 can (180 g)"
  serving_g numeric check (serving_g is null or (serving_g > 0 and serving_g <= 5000)),
  kcal numeric check (kcal is null or kcal between 0 and 5000),         -- per serving
  protein_g numeric check (protein_g is null or protein_g between 0 and 500),
  carbs_g numeric check (carbs_g is null or carbs_g between 0 and 1000),
  fat_g numeric check (fat_g is null or fat_g between 0 and 500),
  source text not null check (source in ('open_food_facts', 'label', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table barcode_foods enable row level security;
drop policy if exists "members read barcode_foods" on barcode_foods;
create policy "members read barcode_foods" on barcode_foods for select
  to authenticated using (public.is_member());
revoke insert, update, delete on barcode_foods from authenticated, anon;
grant select on barcode_foods to authenticated;
-- (code is the primary key, which is also the lookup index.)

-- ============================================================
-- food_library.barcode: "this is my number for that barcode". Covered by the
-- existing "own library" policy.
-- ============================================================
alter table food_library add column if not exists barcode text;
alter table food_library drop constraint if exists food_library_barcode_shape;
alter table food_library add constraint food_library_barcode_shape check (
  barcode is null or barcode ~ '^[0-9]{8,14}$'
);
create index if not exists food_library_user_barcode on food_library (user_id, barcode) where barcode is not null;
