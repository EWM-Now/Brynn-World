-- Undo 001: removes only the tables 001 created.
drop table if exists audit_log, reports, assets, integrations, buildings, building_types,
  planet_settings, planet_domains, planet_members, planets, profiles, sessions, auth_identities, users;
