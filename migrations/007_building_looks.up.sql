-- Personalization step P4: building looks. Each building can have its own style, colours and a
-- painted name sign. Only adds one empty column (null = the usual look); undo with
-- 007_building_looks.down.sql.
alter table buildings add column if not exists look jsonb;
