-- Mountain Photo Gallery: verified, credited mountain photographs managed in the Admin
-- Portal and displayed in the mobile app's Explore gallery and Mountain Detail views.
--
-- Additive only. Older mobile clients keep working unchanged (they simply ignore this table).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mountain-photos',
  'mountain-photos',
  true,
  10485760,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Team members can upload, update, list, and delete mountain photos in Storage.
-- Public downloads go through plain GET /storage/v1/object/public/mountain-photos/<path>.
drop policy if exists "Team members can upload mountain photos" on storage.objects;
create policy "Team members can upload mountain photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'mountain-photos' and (select public.is_team_member()));

drop policy if exists "Team members can update mountain photos" on storage.objects;
create policy "Team members can update mountain photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'mountain-photos' and (select public.is_team_member()))
  with check (bucket_id = 'mountain-photos' and (select public.is_team_member()));

drop policy if exists "Team members can list mountain photos" on storage.objects;
create policy "Team members can list mountain photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'mountain-photos' and (select public.is_team_member()));

drop policy if exists "Team members can delete mountain photos" on storage.objects;
create policy "Team members can delete mountain photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'mountain-photos' and (select public.is_team_member()));

create table if not exists public.mountain_photos (
  id uuid primary key default gen_random_uuid(),
  mountain_id text not null references public.mountains (id) on delete cascade,
  storage_path text not null unique,
  caption text,
  credit text not null check (length(trim(credit)) > 0),
  license text not null check (length(trim(license)) > 0),
  source_url text,
  position integer not null default 0 check (position >= 0),
  is_cover boolean not null default false,
  width integer check (width > 0),
  height integer check (height > 0),
  bytes integer check (bytes > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mountain_photos_mountain_order_idx
  on public.mountain_photos (mountain_id, is_cover desc, position asc, created_at asc);

create unique index if not exists mountain_photos_one_cover_idx
  on public.mountain_photos (mountain_id)
  where is_cover;

alter table public.mountain_photos enable row level security;

revoke all on public.mountain_photos from anon, authenticated;
grant select on public.mountain_photos to anon, authenticated;
grant insert, update, delete on public.mountain_photos to authenticated;

drop policy if exists "Anyone can read mountain photos" on public.mountain_photos;
create policy "Anyone can read mountain photos" on public.mountain_photos
  for select to anon, authenticated using (true);

drop policy if exists "Team members can add mountain photos" on public.mountain_photos;
create policy "Team members can add mountain photos" on public.mountain_photos
  for insert to authenticated with check ((select public.is_team_member()));

drop policy if exists "Team members can edit mountain photos" on public.mountain_photos;
create policy "Team members can edit mountain photos" on public.mountain_photos
  for update to authenticated
  using ((select public.is_team_member()))
  with check ((select public.is_team_member()));

drop policy if exists "Team members can delete mountain photos" on public.mountain_photos;
create policy "Team members can delete mountain photos" on public.mountain_photos
  for delete to authenticated using ((select public.is_team_member()));
