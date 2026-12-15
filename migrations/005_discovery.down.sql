drop index if exists planets_interests_idx;
drop index if exists planets_featured_idx;
drop index if exists planets_galaxy_idx;
alter table planets drop column if exists featured_at;
alter table planets drop column if exists interests;
alter table planets drop column if exists galaxy_id;
drop table if exists galaxies;
