-- Phase 1 step 5: sign-in. Adds a few columns; nothing existing is changed or removed.
-- Undo with 002_accounts.down.sql.

alter table auth_identities add column provider_username text;   -- e.g. the Twitch login, shown on the account page
alter table auth_identities add column last_used_at timestamptz;
alter table users add column last_login_at timestamptz;
alter table sessions add column last_seen_at timestamptz;
create index sessions_expires_idx on sessions (expires_at);
