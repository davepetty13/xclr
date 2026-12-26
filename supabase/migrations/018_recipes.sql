-- Xclr — Migration 018 (018_recipes.sql)
-- Recipe builder (v4.2, Addendum F2). A batch you cook once: ingredients with
-- weights, totals, and the numbers per 100 g. "150 g of my chicken batch" is
-- then plain maths, no AI. Logs keep their own copy of the numbers, so editing
-- or deleting a recipe never changes what was logged.
--
-- RLS + policies + indexes in this same file. Safe to re-run.

create table if not exists recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- [{ name, grams, estimate, kcal, protein_g, carbs_g, fat_g, fiber_g }]; the
  -- nutrition is per 100 g of that ingredient (null fiber = unknown).
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) between 1 and 40
    and octet_length(ingredients::text) <= 20000),
  raw_g numeric not null check (raw_g > 0 and raw_g <= 100000),            -- everything that went in
  cooked_g numeric check (cooked_g is null or (cooked_g > 0 and cooked_g <= 100000)), -- weighed by the user, never guessed
  kcal numeric not null check (kcal >= 0),                                  -- whole batch
  protein_g numeric not null check (protein_g >= 0),
  carbs_g numeric not null check (carbs_g >= 0),
  fat_g numeric not null check (fat_g >= 0),
  fiber_g numeric check (fiber_g is null or fiber_g >= 0),
  -- Per 100 g of the dish as eaten: always follows the totals above.
  kcal_100g numeric generated always as (kcal * 100 / coalesce(cooked_g, raw_g)) stored,
  protein_100g numeric generated always as (protein_g * 100 / coalesce(cooked_g, raw_g)) stored,
  carbs_100g numeric generated always as (carbs_g * 100 / coalesce(cooked_g, raw_g)) stored,
  fat_100g numeric generated always as (fat_g * 100 / coalesce(cooked_g, raw_g)) stored,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table recipes enable row level security;
drop policy if exists "own recipes read" on recipes;
create policy "own recipes read" on recipes for select
  using (user_id = auth.uid());
drop policy if exists "own recipes insert" on recipes;
create policy "own recipes insert" on recipes for insert
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "own recipes update" on recipes;
create policy "own recipes update" on recipes for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own recipes delete" on recipes;
create policy "own recipes delete" on recipes for delete
  using (user_id = auth.uid());

create unique index if not exists recipes_user_name on recipes (user_id, lower(name));
create index if not exists recipes_user_used on recipes (user_id, last_used_at desc);
