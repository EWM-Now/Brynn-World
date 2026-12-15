-- Phase 1 foundation: citizens (accounts), planets, buildings and integrations.
-- Only creates new tables; nothing existing is changed. Undo with 001_foundation.down.sql.

create table users (
  id                uuid primary key default gen_random_uuid(),
  email             text,                                  -- null until the person adds one
  password_hash     text,                                  -- null for sign-in-with-Discord/Twitch accounts
  status            text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  is_platform_admin boolean not null default false,
  age_confirmed_at  timestamptz,                           -- when they confirmed 13+ (no birth date stored)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index users_email_key on users (lower(email)) where email is not null;

create table auth_identities (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references users on delete cascade,
  provider         text not null check (provider in ('discord', 'twitch', 'google')),
  provider_user_id text not null,
  created_at       timestamptz not null default now(),
  unique (provider, provider_user_id)
);
create index auth_identities_user_idx on auth_identities (user_id);

create table sessions (
  id         uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,                        -- the cookie holds the token; only its hash is stored
  user_id    uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ip_hash    text,
  user_agent text
);
create index sessions_user_idx on sessions (user_id);

create table profiles (
  user_id      uuid primary key references users on delete cascade,
  username     text not null check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  display_name text not null default '',
  avatar       text not null default 'default',
  bio          text not null default '',
  interests    text[] not null default '{}',
  visibility   text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index profiles_username_key on profiles (lower(username));

create table planets (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null check (slug ~ '^[a-z0-9](-?[a-z0-9])*$' and length(slug) between 2 and 32),
  name                 text not null,
  owner_user_id        uuid references users on delete restrict,
  kind                 text not null default 'personal' check (kind in ('personal', 'community', 'official')),
  visibility           text not null default 'private' check (visibility in ('public', 'friends', 'private')),
  status               text not null default 'draft' check (status in ('draft', 'published', 'suspended')),
  appearance_published jsonb,                              -- what visitors see (style, seed, terrain, things)
  appearance_draft     jsonb not null,                     -- what the owner is editing
  source_hash          text,                               -- for planets copied from settings.json: what was copied
  published_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index planets_slug_key on planets (lower(slug));
create index planets_owner_idx on planets (owner_user_id);

create table planet_members (
  planet_id  uuid not null references planets on delete cascade,
  user_id    uuid not null references users on delete cascade,
  role       text not null check (role in ('owner', 'editor', 'member')),
  created_at timestamptz not null default now(),
  primary key (planet_id, user_id)
);
create index planet_members_user_idx on planet_members (user_id);

create table planet_domains (
  host        text primary key check (host = lower(host)),  -- e.g. 'brynn.online'
  planet_id   uuid not null references planets on delete cascade,
  verified_at timestamptz,
  created_at  timestamptz not null default now()
);
create index planet_domains_planet_idx on planet_domains (planet_id);

create table planet_settings (
  planet_id  uuid primary key references planets on delete cascade,
  tagline    text not null default '',
  about      text not null default '',
  socials    jsonb not null default '{}',
  extras     jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- The kinds of building that exist (the code for each lives in the app). Staff can switch one off here.
create table building_types (
  id         text primary key check (id ~ '^[a-z0-9-]+$'),
  category   text not null check (category in ('building', 'extra')),
  name       text not null,
  enabled    boolean not null default true,
  created_at timestamptz not null default now()
);

-- The buildings on each planet.
create table buildings (
  id               uuid primary key default gen_random_uuid(),
  planet_id        uuid not null references planets on delete cascade,
  type_id          text not null references building_types,
  slot             text,                                   -- a named spot (e.g. the catalog id); unique per planet
  name             text not null,
  lat              double precision,                       -- null for things that float (balloon, stardust)
  lon              double precision,
  rotation         real not null default 0,
  config_published jsonb not null default '{}',
  config_draft     jsonb not null default '{}',
  visibility       text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  active           boolean not null default true,          -- switched off instead of deleted
  sort             integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (planet_id, slot)
);
create index buildings_planet_idx on buildings (planet_id);

create table integrations (
  id                   uuid primary key default gen_random_uuid(),
  planet_id            uuid not null references planets on delete cascade,
  provider             text not null check (provider in ('twitch', 'discord', 'youtube', 'tiktok', 'instagram', 'x')),
  public_config        jsonb not null default '{}',        -- channel names, invite links: safe to show
  secret_ciphertext    bytea,                              -- encrypted keys/tokens (none stored yet)
  status               text not null default 'active' check (status in ('active', 'error', 'disconnected')),
  connected_by_user_id uuid references users on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (planet_id, provider)
);

create table assets (
  id                uuid primary key default gen_random_uuid(),
  owner_user_id     uuid references users on delete set null,
  planet_id         uuid references planets on delete cascade,
  kind              text not null check (kind in ('image', 'audio')),
  storage_key       text not null unique,
  mime              text not null,
  bytes             integer not null check (bytes > 0),
  width             integer,
  height            integer,
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'removed')),
  created_at        timestamptz not null default now()
);
create index assets_planet_idx on assets (planet_id);

create table reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_user_id uuid references users on delete set null,
  target_type      text not null check (target_type in ('planet', 'building', 'profile', 'asset')),
  target_id        text not null,
  reason           text not null,
  details          text not null default '',
  status           text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz
);
create index reports_open_idx on reports (status, created_at);

create table audit_log (
  id            bigint generated always as identity primary key,
  actor_user_id uuid references users on delete set null,
  planet_id     uuid references planets on delete set null,
  action        text not null,
  target        text,
  meta          jsonb not null default '{}',
  created_at    timestamptz not null default now()
);
create index audit_log_planet_idx on audit_log (planet_id, created_at desc);
