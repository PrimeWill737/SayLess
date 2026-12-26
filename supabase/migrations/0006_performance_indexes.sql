-- Targeted indexes for fast 1ms lookups during active TABOO and THE MESSAGE gameplay
create index if not exists taboo_cards_published_idx
  on public.taboo_cards (id)
  where status = 'published';

create index if not exists message_questions_published_mode_idx
  on public.message_questions (mode, id)
  where active = true and review_status = 'published';

create index if not exists rounds_game_id_idx
  on public.rounds (game_id, round_number desc);

create index if not exists turns_round_order_idx
  on public.turns (round_id, turn_order desc);

create index if not exists game_events_game_created_idx
  on public.game_events (game_id, created_at);

create index if not exists room_members_room_active_idx
  on public.room_members (room_id, joined_at)
  where status = 'active';
