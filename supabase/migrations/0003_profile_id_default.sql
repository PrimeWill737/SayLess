-- Repair existing databases where profiles.id is NOT NULL without a default.
-- New profiles are created by the app without supplying an id, so PostgreSQL
-- must generate one here.
alter table public.profiles
  alter column id set default gen_random_uuid();
