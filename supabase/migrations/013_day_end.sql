-- Xclr — Migration 013 (013_day_end.sql)
-- "My day ends" setting (Profile). A user's day can end:
--   midnight — at 12 AM (default, as before)
--   time     — at a set hour after midnight (1–6 AM)
--   tap      — when they tap "End my day" on Today, or at the set hour at the
--              latest, so a forgotten tap never leaves a day open.
-- Today, food totals, weeks, reminders and the coach follow the user's day.
-- Watch steps and sleep stay on the calendar date (as Apple counts them).
--
-- RLS + policy + indexes in this same file. Safe to re-run.

alter table profiles add column if not exists day_end_mode text not null default 'midnight';
alter table profiles add column if not exists day_end_hour smallint not null default 0;
alter table profiles drop constraint if exists profiles_day_end_shape;
alter table profiles add constraint profiles_day_end_shape check (
  (day_end_mode = 'midnight' and day_end_hour = 0)
  or (day_end_mode in ('time', 'tap') and day_end_hour between 1 and 6)
);

-- day_ends: one row per day the user ended with "End my day".
create table if not exists day_ends (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,              -- the day that was ended
  ended_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, local_date),     -- also the lookup index
  -- The tap belongs to that evening or the early morning after it; the app
  -- also ignores any tap outside 6 PM → the latest end hour.
  constraint day_ends_sane check (
    (ended_at at time zone 'UTC')::date between local_date - 1 and local_date + 2
  )
);
alter table day_ends enable row level security;
drop policy if exists "own day_ends" on day_ends;
create policy "own day_ends" on day_ends for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
