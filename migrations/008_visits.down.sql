drop index if exists planets_discovery_idx;
alter table planets drop column if exists visits_7d;
drop table if exists planet_visit_days;
