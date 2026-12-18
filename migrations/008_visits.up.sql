-- Phase 2 step 3: anonymous visit counting for discovery ("trending").
-- One row per planet per day with a total; nothing about any visitor is ever stored.
-- Only adds; undo with 008_visits.down.sql.
create table if not exists planet_visit_days (
  planet_id uuid not null references planets on delete cascade,
  day       date not null,
  visits    integer not null default 0 check (visits >= 0),
  primary key (planet_id, day)
);
-- The last 7 days added up, refreshed by the server every few minutes (keeps "trending" cheap).
alter table planets add column if not exists visits_7d integer not null default 0;
create index if not exists planets_discovery_idx on planets (status, visibility, published_at desc);
