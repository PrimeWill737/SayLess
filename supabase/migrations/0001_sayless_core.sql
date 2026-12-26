create extension if not exists pgcrypto;

do $$ begin
  create type public.room_section as enum ('TABOO','MESSAGE');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type public.room_state as enum ('lobby','playing','results','locked','ended');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type public.join_policy as enum ('open','approval','locked');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type public.content_state as enum ('draft','needs_review','approved','published','archived');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 24),
  avatar_key text not null default 'sun',
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- App-managed anonymous identity. Only a cryptographic hash of the cookie
-- capability is stored; raw tokens remain in secure HTTP-only cookies.
create table if not exists public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > issued_at)
);
create index if not exists guest_sessions_player_expiry_idx on public.guest_sessions(player_id, expires_at) where revoked_at is null;

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host_player_id uuid not null references public.profiles(id),
  game_section public.room_section not null,
  visibility text not null default 'private' check (visibility in ('private','public')),
  join_policy public.join_policy not null default 'open',
  status public.room_state not null default 'lobby',
  settings jsonb not null default '{}'::jsonb,
  max_players smallint not null default 100 check (max_players between 2 and 100),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);
create index if not exists rooms_status_expiry_idx on public.rooms(status, expires_at);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null,
  colour_key text not null,
  sort_order smallint not null,
  unique(room_id, sort_order)
);

create table if not exists public.room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'player' check(role in ('host','player','spectator')),
  team_id uuid references public.teams(id) on delete set null,
  ready boolean not null default false,
  status text not null default 'active' check(status in ('pending','active','removed','left')),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz,
  unique(room_id, player_id)
);
create index if not exists room_members_room_status_idx on public.room_members(room_id,status);
create index if not exists room_members_player_idx on public.room_members(player_id);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  mode text not null,
  status text not null default 'lobby' check(status in ('lobby','playing','results','ended')),
  current_round smallint not null default 0,
  settings jsonb not null default '{}'::jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  winner_team_id uuid references public.teams(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists games_room_status_idx on public.games(room_id,status);

create table if not exists public.rounds (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  round_number smallint not null,
  mode text not null,
  status text not null default 'pending' check(status in ('pending','active','ended')),
  started_at timestamptz,
  ended_at timestamptz,
  settings jsonb not null default '{}'::jsonb,
  unique(game_id,round_number)
);

create table if not exists public.turns (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.rounds(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  active_player_id uuid not null references public.profiles(id),
  started_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check(status in ('active','ended','expired')),
  turn_order smallint not null
);
create index if not exists turns_deadline_idx on public.turns(status,ends_at);

create table if not exists public.game_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  round_id uuid references public.rounds(id) on delete set null,
  actor_player_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique(game_id,idempotency_key)
);
create index if not exists game_events_game_time_idx on public.game_events(game_id,created_at);

create table if not exists public.score_ledger (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid references public.profiles(id) on delete set null,
  points_delta smallint not null,
  reason text not null,
  source_event_id uuid not null unique references public.game_events(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.taboo_categories (
  id uuid primary key default gen_random_uuid(), name text not null unique, slug text not null unique,
  locale text not null default 'en', active boolean not null default true
);
create table if not exists public.taboo_cards (
  id uuid primary key default gen_random_uuid(), target_word text not null,
  forbidden_words text[] not null check(cardinality(forbidden_words) between 3 and 7),
  category_id uuid not null references public.taboo_categories(id),
  difficulty text not null check(difficulty in ('easy','medium','hard','expert')),
  locale text not null default 'en', status public.content_state not null default 'draft',
  source_note text not null, tags text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(locale,target_word)
);
create index if not exists taboo_cards_pool_idx on public.taboo_cards(category_id,difficulty,status);

create table if not exists public.message_categories (
  id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique, active boolean not null default true
);
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(), source_type text not null, source_title text not null,
  source_identifier text, source_url text, permission_scope text not null, permission_reference text,
  source_version text, language text not null default 'en', import_status text not null default 'pending',
  created_at timestamptz not null default now()
);
create table if not exists public.source_import_batches (
  id uuid primary key default gen_random_uuid(), source_id uuid not null references public.knowledge_sources(id),
  import_method text not null, operator_id uuid references public.profiles(id), status text not null,
  started_at timestamptz not null default now(), finished_at timestamptz, item_count integer not null default 0,
  error_report jsonb not null default '[]'::jsonb, content_fingerprint text not null
);
create table if not exists public.sermon_documents (
  id uuid primary key default gen_random_uuid(), source_id uuid not null references public.knowledge_sources(id),
  sermon_identifier text not null, title text not null, sermon_date date, location text, duration_seconds integer check (duration_seconds is null or duration_seconds >= 0), language text not null,
  public_source_url text not null, version integer not null default 1, checksum text not null,
  imported_at timestamptz not null default now(), unique(source_id,sermon_identifier,version)
);
create table if not exists public.sermon_segments (
  id uuid primary key default gen_random_uuid(), document_id uuid not null references public.sermon_documents(id) on delete cascade,
  segment_number integer not null, locator text not null, sequence integer not null,
  checksum text not null, unique(document_id,sequence)
);
create table if not exists public.scripture_passages (
  id uuid primary key default gen_random_uuid(), book text not null, chapter integer not null check(chapter>0),
  verse_start integer not null check(verse_start>0), verse_end integer not null check(verse_end>=verse_start),
  translation text not null, text_content text, canonical_reference text not null, unique(canonical_reference,translation)
);
create table if not exists public.knowledge_topics (
  id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique,
  description text not null, parent_id uuid references public.knowledge_topics(id), review_status public.content_state not null default 'draft'
);
create table if not exists public.knowledge_entities (
  id uuid primary key default gen_random_uuid(), entity_type text not null check(entity_type in ('person','place','event','concept')),
  canonical_name text not null, description text not null, review_status public.content_state not null default 'draft'
);
create table if not exists public.knowledge_relationships (
  id uuid primary key default gen_random_uuid(), from_entity_id uuid references public.knowledge_entities(id),
  to_entity_id uuid references public.knowledge_entities(id), topic_id uuid references public.knowledge_topics(id),
  relationship_type text not null, source_segment_id uuid references public.sermon_segments(id),
  reviewer_id uuid references public.profiles(id), confidence numeric(4,3), status public.content_state not null default 'draft',
  check(from_entity_id is not null or topic_id is not null)
);
create table if not exists public.message_questions (
  id uuid primary key default gen_random_uuid(), mode text not null, prompt text not null,
  choices jsonb, canonical_answer text not null, accepted_answers text[] not null default '{}',
  clues jsonb, explanation text not null, category_id uuid references public.message_categories(id),
  difficulty text not null check(difficulty in ('easy','medium','hard','expert')), locale text not null default 'en',
  bible_reference text, bible_translation text, source_locator text, rights_status text not null,
  review_status public.content_state not null default 'draft', reviewed_by uuid references public.profiles(id),
  published_at timestamptz, version integer not null default 1, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists message_questions_pool_idx on public.message_questions(mode,review_status,category_id,difficulty) where active;
create table if not exists public.question_sources (
  id uuid primary key default gen_random_uuid(), question_id uuid not null references public.message_questions(id) on delete cascade,
  source_id uuid references public.knowledge_sources(id), segment_id uuid references public.sermon_segments(id),
  scripture_id uuid references public.scripture_passages(id), exact_locator text, relationship text not null,
  permission_scope text not null, check(source_id is not null or segment_id is not null or scripture_id is not null)
);
create table if not exists public.content_reviews (
  id uuid primary key default gen_random_uuid(), record_type text not null, record_id uuid not null,
  reviewer_id uuid not null references public.profiles(id), decision text not null, notes text not null,
  reviewed_version integer not null, created_at timestamptz not null default now()
);
create table if not exists public.question_usage (
  id uuid primary key default gen_random_uuid(), question_id uuid not null references public.message_questions(id),
  game_id uuid references public.games(id) on delete set null, room_id uuid references public.rooms(id) on delete set null,
  served_at timestamptz not null default now(), outcome text, reuse_key text
);
create table if not exists public.knowledge_change_log (
  id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id), operation text not null,
  record_type text not null, record_id uuid not null, before_version integer, after_version integer, reason text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(), content_type text not null, content_id uuid not null,
  reporter_id uuid references public.profiles(id), reason text not null, details text not null,
  status text not null default 'open', reviewed_by uuid references public.profiles(id), created_at timestamptz not null default now()
);
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(), admin_id uuid not null references public.profiles(id), action text not null,
  entity_type text not null, entity_id uuid not null, before_data jsonb, after_data jsonb, created_at timestamptz not null default now()
);
create table if not exists public.room_reports (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.rooms(id) on delete cascade,
  reporter_id uuid references public.profiles(id), reported_player_id uuid references public.profiles(id) on delete set null, reason text not null, details text not null,
  status text not null default 'open', reviewed_by uuid references public.profiles(id), created_at timestamptz not null default now()
);

-- No browser Data API or Supabase service-role key is used. Tables are private
-- and accessible only through the server-side PostgreSQL connection after
-- application authorization checks.
do $$ declare table_name text; begin
  foreach table_name in array array[
    'profiles','guest_sessions','rooms','teams','room_members','games','rounds','turns','game_events','score_ledger',
    'taboo_categories','taboo_cards','message_categories','knowledge_sources','source_import_batches',
    'sermon_documents','sermon_segments','scripture_passages','knowledge_topics','knowledge_entities',
    'knowledge_relationships','message_questions','question_sources','content_reviews','question_usage',
    'knowledge_change_log','content_reports','admin_audit_logs','room_reports'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
  end loop;
end $$;
