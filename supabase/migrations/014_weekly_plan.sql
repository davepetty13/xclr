-- Xclr — Migration 014 (014_weekly_plan.sql)
-- Weekly coach plan (v3.17). When a training week ends, Xclr starts the next
-- week and the coach (Sonnet) builds its plan from last week's sets, notes,
-- skips, Watch workouts and saved injuries. It may now change whole days for
-- that week (swap a run for a walk, pause leg work), not only loads. Nothing
-- changes until the user approves.
--
-- RLS + policy + indexes in this same file. Safe to re-run.

-- ============================================================
-- medical_conditions: short-term injuries ("pelvic sprain, no running until
-- Jan 4"). until = null means ongoing (scoliosis). avoid = what every plan
-- leaves out until then. Covered by the existing "own medical" policy and
-- consent-gated like every other health row.
-- ============================================================
alter table medical_conditions add column if not exists until date;
alter table medical_conditions add column if not exists avoid text[] not null default '{}';
alter table medical_conditions drop constraint if exists medical_conditions_avoid_known;
alter table medical_conditions add constraint medical_conditions_avoid_known check (
  avoid <@ array['running', 'leg_work', 'jumping', 'heavy_lifting', 'upper_body']::text[]
);

-- ============================================================
-- progression_proposals: which week the plan is for, and a plain recap of
-- what the coach looked at (built by the server from real rows, not the AI).
-- ============================================================
alter table progression_proposals add column if not exists plan_week_start date;
alter table progression_proposals add column if not exists recap jsonb;
alter table progression_proposals drop constraint if exists progression_proposals_recap_size;
alter table progression_proposals add constraint progression_proposals_recap_size check (
  recap is null or pg_column_size(recap) <= 8192
);
create index if not exists progression_proposals_user_pending
  on progression_proposals (user_id, program_id) where status = 'pending';

-- ============================================================
-- day_edits: who made the "this week only" change, and an optional title
-- for the day that week ("Arms & core").
-- ============================================================
alter table day_edits add column if not exists label text;
alter table day_edits add column if not exists source text not null default 'user';
alter table day_edits drop constraint if exists day_edits_label_source;
alter table day_edits add constraint day_edits_label_source check (
  (label is null or char_length(label) between 1 and 60)
  and source in ('user', 'coach')
);

-- ============================================================
-- proposal_days: a coach-proposed day for the planned week (the FULL
-- exercise list, same shape as day_edits.edits; [] = rest day). Approving
-- writes it into day_edits for that week only.
-- ============================================================
create table if not exists proposal_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  proposal_id uuid not null references progression_proposals(id) on delete cascade,
  program_day_id uuid not null references program_days(id) on delete cascade,
  label text check (label is null or char_length(label) between 1 and 60),
  what text not null check (char_length(what) between 1 and 200),
  rationale text check (rationale is null or char_length(rationale) <= 400),
  edits jsonb not null,
  created_at timestamptz not null default now(),
  unique (proposal_id, program_day_id),
  constraint proposal_days_shape check (
    jsonb_typeof(edits) = 'array'
    and jsonb_array_length(edits) <= 20
    and pg_column_size(edits) <= 16384
  )
);
alter table proposal_days enable row level security;
drop policy if exists "own proposal_days" on proposal_days;
create policy "own proposal_days" on proposal_days for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create index if not exists proposal_days_proposal on proposal_days (proposal_id);
