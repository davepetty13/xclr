-- Xclr — Migration 012: in-app tour (v3.15).
--   profiles.tour_seen_at — when the person finished or skipped the 5-card
--                           welcome tour. Null = show it once on Today. Kept on
--                           the server so it doesn't come back on another phone.
-- Replays from Profile → "Take the tour" don't touch this column.
-- The existing "own profile" policy (001) already limits reads and writes to
-- the person's own row, so no new policy is needed.
-- Safe to re-run.

alter table profiles add column if not exists tour_seen_at timestamptz;

-- People who were already using Xclr don't need the tour. Anyone who signed up
-- in the last 7 days still gets it. profiles.created_at exists since 001.
update profiles
set tour_seen_at = now()
where tour_seen_at is null
  and created_at < now() - interval '7 days';
