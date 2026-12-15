-- Phase 2 step 1: galaxies and interests, so planets can be discovered.
-- Only adds; undo with 005_discovery.down.sql.

-- Galaxies: big neighbourhoods of the universe. Staff create and edit them in Mission Control.
create table if not exists galaxies (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9](-?[a-z0-9]){1,31}$'),
  name        text not null,
  emoji       text not null default '🌌',
  description text not null default '',
  theme       text not null default 'dreamy',          -- a planet style id: the galaxy's colours on the map
  is_official boolean not null default false,          -- only staff can put planets in an official galaxy
  sort        integer not null default 0,
  created_at  timestamptz not null default now()
);

-- A starting set (staff can rename, reorder or add to these).
insert into galaxies (slug, name, emoji, description, theme, is_official, sort) values
  ('official',  'Official Worlds',  '⭐', 'Planets made by the Brynn.World team.',        'celestial', true,  0),
  ('streamers', 'Streamers',        '🎥', 'Creators who stream and their communities.',   'dreamy',    false, 1),
  ('art',       'Art & Making',     '🎨', 'Artists, crafters and makers.',                'candy',     false, 2),
  ('gaming',    'Gaming',           '🎮', 'Players, speedrunners and game lovers.',       'cyberpunk', false, 3),
  ('music',     'Music',            '🎵', 'Musicians, singers and playlist people.',      'gothic',    false, 4),
  ('cozy',      'Cozy Corners',     '🍵', 'Calm little worlds to hang out in.',           'woodland',  false, 5),
  ('learning',  'Learning & Ideas', '📚', 'Teachers, writers, makers of ideas.',          'earth',     false, 6)
on conflict (slug) do nothing;

alter table planets add column if not exists galaxy_id uuid references galaxies on delete set null;
alter table planets add column if not exists interests text[] not null default '{}';
alter table planets add column if not exists featured_at timestamptz;    -- set by staff: shown in "Featured"
create index if not exists planets_galaxy_idx on planets (galaxy_id);
create index if not exists planets_featured_idx on planets (featured_at) where featured_at is not null;
create index if not exists planets_interests_idx on planets using gin (interests);

-- Brynn.World starts in the official galaxy.
update planets set galaxy_id = (select id from galaxies where slug = 'official')
 where lower(slug) = 'brynn' and galaxy_id is null;
