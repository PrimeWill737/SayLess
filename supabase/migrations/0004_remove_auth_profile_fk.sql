-- SAYLESS profiles use app-managed guest identities, not Supabase Auth users.
-- Keep profiles.id as the primary key, but do not require an auth.users row.
alter table public.profiles
  drop constraint if exists profiles_id_fkey;
