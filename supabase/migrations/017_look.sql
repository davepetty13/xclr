-- Xclr — Migration 017 (017_look.sql)
-- v4.0 "Black Aurora": the look (dark / light / match phone) and the rest timer
-- follow the person, not the phone. Plain preferences on their own profile row,
-- covered by the existing "own profile" RLS policy. No new table, so no new
-- policy or index is needed. Safe to re-run.

alter table profiles add column if not exists theme text;              -- null = dark (the default)
alter table profiles add column if not exists rest_auto boolean not null default true;
alter table profiles add column if not exists rest_seconds integer not null default 90;

alter table profiles drop constraint if exists profiles_theme_known;
alter table profiles add constraint profiles_theme_known check (theme is null or theme in ('dark', 'light', 'auto'));
alter table profiles drop constraint if exists profiles_rest_seconds_range;
alter table profiles add constraint profiles_rest_seconds_range check (rest_seconds between 15 and 600);
