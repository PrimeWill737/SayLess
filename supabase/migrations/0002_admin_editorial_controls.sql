-- Safe to apply after 0001 for databases that already have the core tables.
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

drop index if exists public.knowledge_sources_url_unique_idx;

alter table public.room_reports
  add column if not exists reported_player_id uuid references public.profiles(id) on delete set null;

alter table public.room_reports
  add column if not exists reviewed_by uuid references public.profiles(id);

-- Keep the privilege server-side and unavailable through Supabase's browser roles.
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
