-- Xclr — Migration 016 (016_coach_notebook.sql)
-- Coach notebook (v3.20): a short, dated list of what the coach must always
-- know, read before every weekly plan, chat and program. The database
-- remembers, not the AI — cheaper than re-reading weeks of chats, and nothing
-- is forgotten between weeks.
--   • Health + injuries live in medical_conditions (consent-gated, as before).
--   • Preferences + life/schedule live in notebook_notes (new, not health data).
-- Nothing is written without the user's tap.
--
-- RLS + policy + indexes in this same file. Safe to re-run.

-- ============================================================
-- medical_conditions: when it started, and the "How does it feel?" check
-- when an injury's end date arrives.
-- ============================================================
alter table medical_conditions add column if not exists since date;
alter table medical_conditions add column if not exists check_answer text;
alter table medical_conditions add column if not exists checked_at timestamptz;
alter table medical_conditions drop constraint if exists medical_conditions_check_answer;
alter table medical_conditions add constraint medical_conditions_check_answer check (
  check_answer is null or check_answer in ('healed', 'extend', 'unsure')
);

-- ============================================================
-- notebook_notes: preferences and life/schedule facts the coach should follow.
-- ============================================================
create table if not exists notebook_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('preference', 'life')),
  title text not null check (char_length(title) between 1 and 80),
  detail text check (detail is null or char_length(detail) <= 300),
  since date,
  until date,                               -- null = ongoing
  source text not null default 'manual' check (source in ('manual', 'skip_note', 'chat', 'session_note')),
  source_quote text check (source_quote is null or char_length(source_quote) <= 300),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table notebook_notes enable row level security;
drop policy if exists "own notebook_notes" on notebook_notes;
create policy "own notebook_notes" on notebook_notes for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists notebook_notes_user_active on notebook_notes (user_id, active);
