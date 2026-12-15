-- Personalization step P1: planet versions. Every publish keeps a copy of the planet, and a team can
-- save named layouts. Copies are only ever added (restoring one makes it the draft, never straight
-- to live). Only adds a table; undo with 006_versions.down.sql.
create table if not exists planet_versions (
  id          bigint generated always as identity primary key,
  planet_id   uuid not null references planets on delete cascade,
  kind        text not null check (kind in ('publish', 'named')),
  name        text not null default '',
  snapshot    jsonb not null,
  created_by  uuid references users on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists planet_versions_planet_idx on planet_versions (planet_id, created_at desc);
