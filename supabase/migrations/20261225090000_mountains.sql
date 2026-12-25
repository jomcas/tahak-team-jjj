-- Every Philippine mountain Tahak knows about, for Explore's search and filters.
--
-- Additive only. A separate table, not more rows in destinations: phones already running Tahak
-- list every destinations row as downloadable, and most mountains have no Trail or map.
-- A mountain with a Destination Pack points at it through destination_id.
--
--   level          'trail'  has a Destination Pack
--                  'facts'  has published hike facts, no pack
--                  'listed' name and place only
--   status         'closed' or 'unclear' only when a source reports it; otherwise
--                  'not_confirmed'. Nothing here means "open".
--   published      [{title, url, date, hours_to_summit, days, difficulty_of_9, jump_off_text}]
create table public.mountains (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null,
  alt_names jsonb not null default '[]' check (jsonb_typeof(alt_names) = 'array'),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  elevation_m integer,
  municipality text,
  province text,
  region text,
  island_group text check (island_group in ('Luzon', 'Visayas', 'Mindanao')),
  level text not null check (level in ('trail', 'facts', 'listed')),
  destination_id text references public.destinations (id) on delete set null,
  status text not null default 'not_confirmed' check (status in ('closed', 'unclear', 'not_confirmed')),
  status_note text,
  status_source text,
  status_as_of text,
  published jsonb not null default '[]' check (jsonb_typeof(published) = 'array'),
  sources jsonb not null check (jsonb_typeof(sources) = 'array'),
  updated_at timestamptz not null default now()
);

create index mountains_destination_id_idx on public.mountains (destination_id);

alter table public.mountains enable row level security;
create policy "Anyone can read mountains" on public.mountains
  for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.mountains from anon, authenticated;
grant select on public.mountains to anon, authenticated;

-- For the turn-back time (docs/research/turn-back-pace.md). Nullable: older packs have neither,
-- and phones already running Tahak ignore fields they don't know.
alter table public.trails add column ascent_m integer check (ascent_m >= 0);
alter table public.trails add column descent_minutes integer check (descent_minutes > 0);
