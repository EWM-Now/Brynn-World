drop index if exists sessions_expires_idx;
alter table sessions drop column if exists last_seen_at;
alter table users drop column if exists last_login_at;
alter table auth_identities drop column if exists last_used_at;
alter table auth_identities drop column if exists provider_username;
