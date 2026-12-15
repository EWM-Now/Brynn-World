-- Step 9: Planet Studio drafts. An owner's unpublished changes are kept here until they publish
-- (null = nothing unpublished). Only adds columns; undo with 003_drafts.down.sql.
alter table planets add column if not exists draft jsonb;
alter table planets add column if not exists draft_updated_at timestamptz;
alter table planets add column if not exists draft_updated_by uuid references users on delete set null;
