-- Step 10: Mission Control. Reports from visitors, taking planets / citizens down (and back up),
-- and a list of names staff have reserved. Only adds; undo with 004_moderation.down.sql.

-- Reports: which planet, and a one-way hash of the reporter's address (for rate limits; never the address).
alter table reports add column if not exists planet_id uuid references planets on delete set null;
alter table reports add column if not exists reporter_ip_hash text;
alter table reports add column if not exists resolved_by uuid references users on delete set null;
alter table reports add column if not exists resolution_note text not null default '';
create index if not exists reports_planet_idx on reports (planet_id);

-- Why and when a planet or citizen was taken down (status = 'suspended').
alter table planets add column if not exists suspended_at timestamptz;
alter table planets add column if not exists suspended_reason text not null default '';
alter table users add column if not exists suspended_at timestamptz;
alter table users add column if not exists suspended_reason text not null default '';

-- Names nobody can take as a planet address or username (on top of the ones written in the code).
create table if not exists reserved_names (
  name       text primary key check (name = lower(name) and name ~ '^[a-z0-9_-]{2,32}$'),
  note       text not null default '',
  created_by uuid references users on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx on audit_log (created_at desc);
