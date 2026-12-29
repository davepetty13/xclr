-- 019: profile photo (v4.5).
--
-- One small row per person: which picture shows on their own button and You page.
-- 'google' (default, also when there is no row) uses the link Google gives at
-- sign-in; nothing is copied. 'upload' keeps one small square JPEG here, made on
-- the phone (256 px, no location). It is erased when they switch away, change it
-- or delete their account. This is the only picture Xclr keeps.
--
-- RLS + policies in this same file. The primary key is the only index needed.
-- Safe to re-run.

create table if not exists profile_photos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  choice text not null default 'google' check (choice in ('google', 'upload', 'none')),
  image text check (image is null or char_length(image) <= 90000), -- base64 JPEG
  updated_at timestamptz not null default now(),
  constraint profile_photos_image_only_for_upload check ((choice = 'upload') = (image is not null))
);

alter table profile_photos enable row level security;
drop policy if exists "own photo read" on profile_photos;
create policy "own photo read" on profile_photos for select
  using (user_id = auth.uid());
drop policy if exists "own photo insert" on profile_photos;
create policy "own photo insert" on profile_photos for insert
  with check (user_id = auth.uid() and public.is_member());
drop policy if exists "own photo update" on profile_photos;
create policy "own photo update" on profile_photos for update
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member());
drop policy if exists "own photo delete" on profile_photos;
create policy "own photo delete" on profile_photos for delete
  using (user_id = auth.uid());

grant select, insert, update, delete on profile_photos to authenticated;
