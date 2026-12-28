import { z } from "zod";
import { assertSameOrigin, getCurrentGuest } from "@/features/rooms/session";
import {
  computeTotalTurns,
  matchesAcceptedAnswer,
  normalizeRoomCode,
  pickNextTurnPlayerIndex,
  sermonCluePoints,
} from "@/features/game-engine/rules";
import { sql, withDbRetry } from "@/lib/db";
import { broadcastRoomEvent } from "@/lib/realtime/room-events";
import { MESSAGE_MODES } from "@/features/message/ingestion";
import {
  advanceDeckIndex,
  createTurnDeck,
  getDeckCard,
  getNextDeckCard,
} from "@/features/game-engine/turn-deck";
export const runtime = "nodejs";
type Context = { params: Promise<{ roomCode: string }> };
const actionSchema = z
  .object({
    action: z.enum(["correct", "skip", "forbidden", "answer", "resume_pause"]),
    answer: z.string().trim().max(180).optional(),
    pauseMs: z.number().int().min(500).max(120_000).optional(),
    turnId: z.string().uuid().optional(),
    currentContentId: z.string().uuid().optional(),
    submittedAt: z.number().int().positive().optional(),
    idempotencyKey: z.string().uuid(),
    nextContentId: z.string().uuid().optional(),
    nextContent: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((value, context) => {
    if (value.action !== "resume_pause" && !value.currentContentId)
      context.addIssue({
        code: "custom",
        message: "The current prompt is required",
        path: ["currentContentId"],
      });
    if (value.action === "answer" && !value.answer)
      context.addIssue({
        code: "custom",
        message: "An answer is required",
        path: ["answer"],
      });
  });

function normalizeStringArray(value: unknown): string[] | null {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return null;
    }
  }
  return null;
}

function pointsForCorrect(mode: string, elapsedSeconds: number) {
  if (mode === "classic" || mode === "message_taboo") return 1;
  if (mode === "guess_sermon") {
    const clueNumber = Math.min(
      4,
      Math.floor(Math.max(0, elapsedSeconds) / 15) + 1,
    );
    return sermonCluePoints(clueNumber);
  }
  return mode === "scripture_challenge" ? 50 : 20;
}

async function lookupCode(context: Context) {
  const { roomCode } = await context.params;
  const code = normalizeRoomCode(roomCode);
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : null;
}

async function fetchPlayState(
  code: string,
  playerId: string,
  options: { includePreloaded?: boolean } = {},
) {
  if (!sql) return null;
  const includePreloaded = options.includePreloaded ?? true;
  const [snapshot] = await sql`
    with game_row as (
      select g.id, g.mode, g.status, g.current_round as "currentRound", g.settings,
             r.id as "roomId", r.status as "roomStatus"
      from public.games g
      join public.rooms r on r.id = g.room_id
      join public.room_members m on m.room_id = r.id and m.player_id = ${playerId} and m.status = 'active'
      where r.code = ${code}
      order by g.created_at desc
      limit 1
    ),
    turn_row as (
      select t.id, t.team_id as "teamId", t.active_player_id as "activePlayerId",
             t.started_at as "startedAt", t.ends_at as "endsAt", t.status,
             rd.id as "roundId", rd.mode as "roundMode",
             rd.settings->>'cardId' as "cardId",
             rd.settings->>'questionId' as "questionId",
             rd.settings as "roundSettings",
             p.display_name as "activePlayerName",
             tm.name as "teamName"
      from game_row g
      join public.rounds rd on rd.game_id = g.id
      join public.turns t on t.round_id = rd.id
      join public.profiles p on p.id = t.active_player_id
      join public.teams tm on tm.id = t.team_id
      order by t.turn_order desc
      limit 1
    )
    select
      (select row_to_json(g) from game_row g) as game,
      (select row_to_json(t) from turn_row t) as turn,
      coalesce((
        select json_agg(row_to_json(s) order by s."sortOrder")
        from (
          select tm.id, tm.name, tm.sort_order as "sortOrder",
                 coalesce(sum(sl.points_delta), 0)::int as score
          from game_row g
          join public.teams tm on tm.room_id = g."roomId"
          left join public.score_ledger sl on sl.team_id = tm.id and sl.game_id = g.id
          group by tm.id, tm.name, tm.sort_order
        ) s
      ), '[]'::json) as scores,
      coalesce((
        select json_agg(row_to_json(pl) order by pl."joinedAt")
        from (
          select p.id, p.display_name as name, m.team_id as "teamId", m.joined_at as "joinedAt"
          from game_row g
          join public.room_members m on m.room_id = g."roomId" and m.status = 'active'
          join public.profiles p on p.id = m.player_id
        ) pl
      ), '[]'::json) as players,
      (
        select json_build_object(
          'id', c.id,
          'targetWord', c.target_word,
          'forbiddenWords', c.forbidden_words,
          'category', coalesce(cat.name, 'General')
        )
        from turn_row t
        join public.taboo_cards c on c.id = t."cardId"::uuid
        left join public.taboo_categories cat on cat.id = c.category_id
        where t."roundMode" = 'classic' and t."cardId" is not null
        limit 1
      ) as "directCard",
      (
        select json_build_object(
          'id', mq.id,
          'mode', mq.mode,
          'prompt', mq.prompt,
          'choices', mq.choices,
          'clues', mq.clues,
          'explanation', mq.explanation,
          'answer', mq.canonical_answer,
          'bibleReference', mq.bible_reference
        )
        from turn_row t
        join public.message_questions mq on mq.id = t."questionId"::uuid
        where t."questionId" is not null
        limit 1
      ) as "fetchedQuestionRow"
    from game_row
  `;
  if (!snapshot?.game) {
    const [roomState] = await sql`
      select r.status as "roomStatus", m.status as "memberStatus"
      from public.rooms r
      left join public.room_members m on m.room_id = r.id and m.player_id = ${playerId}
      where r.code = ${code}
      limit 1
    `;
    if (roomState?.roomStatus === "ended") return { roomEnded: true as const };
    if (roomState?.memberStatus === "removed")
      return { removed: true as const };
    return { notFound: true as const };
  }

  const game = snapshot.game as {
    id: string;
    mode: string;
    status: string;
    currentRound: number;
    settings: unknown;
    roomId: string;
    roomStatus: string;
  };
  if (game.roomStatus === "ended") {
    return { roomEnded: true as const };
  }
  if (game.status === "ended" && game.roomStatus === "lobby") {
    return { roomLobby: true as const };
  }
  const turn = snapshot.turn as {
    id: string;
    teamId: string;
    activePlayerId: string;
    startedAt: string;
    endsAt: string;
    status: string;
    roundId: string;
    roundMode: string;
    cardId: string | null;
    questionId: string | null;
    roundSettings: unknown;
    activePlayerName: string;
    teamName: string;
  } | null;
  const scoreRows = (
    snapshot.scores as { id: string; name: string; score: number }[]
  ).map(({ id, name, score }) => ({ id, name, score }));
  const players = (
    snapshot.players as { id: string; name: string; teamId: string }[]
  ).map(({ id, name, teamId }) => ({ id, name, teamId }));
  const directCard =
    (snapshot.directCard as Record<string, unknown> | null) ?? null;
  const fetchedQuestionRow =
    (snapshot.fetchedQuestionRow as {
      id: string;
      mode: string;
      prompt: string;
      choices: string[] | null;
      clues: unknown;
      explanation: string | null;
      answer: string;
      bibleReference?: string | null;
    } | null) ?? null;
  const gameSettings =
    typeof game.settings === "string"
      ? JSON.parse(game.settings)
      : game.settings;

  const isDescriber = Boolean(turn && turn.activePlayerId === playerId);
  const initialRoundSettings =
    typeof turn?.roundSettings === "string"
      ? JSON.parse(turn.roundSettings)
      : turn?.roundSettings;
  let currentCardIndex = Number(initialRoundSettings?.currentCardIndex) || 0;
  let classicPreloaded: Record<string, unknown>[] = [];
  let questionPreloaded: Record<string, unknown>[] = [];

  // Persist the shuffled turn deck in the round row so a reconnect or a
  // second tab uses the same order. The round lock makes initialization one-shot.
  let cardQueue: string[] = [];
  if (includePreloaded && isDescriber && turn) {
    const startContentId =
      turn.roundMode === "classic" ? turn.cardId : turn.questionId;
    if (startContentId) {
      const deckState = await sql.begin(async (tx) => {
        const [round] = await tx`
          select settings from public.rounds where id=${turn.roundId} for update
        `;
        const settings =
          typeof round?.settings === "string"
            ? JSON.parse(round.settings)
            : round?.settings;
        const storedQueue = Array.isArray(settings?.cardQueue)
          ? settings.cardQueue.map(String)
          : [];
        if (storedQueue.length > 0) {
          return {
            cardQueue: storedQueue,
            currentCardIndex: Number(settings?.currentCardIndex) || 0,
          };
        }
        const candidates =
          turn.roundMode === "classic"
            ? await tx<{ id: string }[]>`
                select c.id from public.taboo_cards c
                where c.status='published' and c.id<>${startContentId}::uuid
                  and c.id not in (
                    select (rd.settings->>'cardId')::uuid from public.rounds rd
                    join public.games g on g.id=rd.game_id
                    where g.room_id=${game.roomId} and nullif(rd.settings->>'cardId','') is not null
                    union
                    select (e.payload->>'cardId')::uuid from public.game_events e
                    join public.games g on g.id=e.game_id
                    where g.room_id=${game.roomId} and nullif(e.payload->>'cardId','') is not null
                  )
                order by random() limit 100
              `
            : await tx<{ id: string }[]>`
                select q.id from public.message_questions q
                where q.mode=${turn.roundMode} and q.active=true and q.review_status='published'
                  and q.id<>${startContentId}::uuid
                  and q.id not in (
                    select (rd.settings->>'questionId')::uuid from public.rounds rd
                    join public.games g on g.id=rd.game_id
                    where g.room_id=${game.roomId} and nullif(rd.settings->>'questionId','') is not null
                    union
                    select (e.payload->>'questionId')::uuid from public.game_events e
                    join public.games g on g.id=e.game_id
                    where g.room_id=${game.roomId} and nullif(e.payload->>'questionId','') is not null
                  )
                order by random() limit 100
              `;
        let candidateIds = candidates;
        if (candidateIds.length === 0) {
          candidateIds =
            turn.roundMode === "classic"
              ? await tx<{ id: string }[]>`
                  select id from public.taboo_cards
                  where status='published' and id<>${startContentId}::uuid
                  order by random() limit 100
                `
              : await tx<{ id: string }[]>`
                  select id from public.message_questions
                  where mode=${turn.roundMode} and active=true and review_status='published'
                    and id<>${startContentId}::uuid
                  order by random() limit 100
                `;
        }
        const queue = createTurnDeck(
          { id: startContentId },
          candidateIds.map((item) => ({ id: String(item.id) })),
        ).map((item) => item.id);
        await tx`
          update public.rounds
          set settings = coalesce(settings, '{}'::jsonb) ||
            jsonb_build_object('cardQueue', ${JSON.stringify(queue)}::jsonb, 'currentCardIndex', 0)
          where id=${turn.roundId}
        `;
        return { cardQueue: queue, currentCardIndex: 0 };
      });
      cardQueue = deckState.cardQueue;
      currentCardIndex = deckState.currentCardIndex;
      const remainingIds = cardQueue.slice(currentCardIndex + 1);
      if (remainingIds.length > 0) {
        if (turn.roundMode === "classic") {
          classicPreloaded = await sql`
            select c.id, c.target_word as "targetWord", c.forbidden_words as "forbiddenWords",
                   coalesce(cat.name, 'General') as category
            from unnest(${remainingIds}::uuid[]) with ordinality as deck(id, position)
            join public.taboo_cards c on c.id=deck.id
            left join public.taboo_categories cat on cat.id=c.category_id
            order by deck.position
          `;
        } else {
          questionPreloaded = await sql`
            select q.id, q.mode, q.prompt, q.choices, q.clues,
                   case when q.mode = 'message_taboo' then q.canonical_answer else null end as answer,
                   case when q.mode not in ('message_taboo', 'who_said_it') and q.canonical_answer is not null
                     then jsonb_build_object(
                       'firstLetter', left(trim(q.canonical_answer), 1),
                       'answerLength', length(trim(q.canonical_answer)),
                       'label', 'Starts with “' || left(trim(q.canonical_answer), 1) || '” · ' || length(trim(q.canonical_answer)) || ' characters'
                     )
                     else null
                   end as hint
            from unnest(${remainingIds}::uuid[]) with ordinality as deck(id, position)
            join public.message_questions q on q.id=deck.id
            order by deck.position
          `;
        }
      }
    }
  }

  // Recover rounds whose assigned question is missing or no longer available.
  // The row lock ensures simultaneous clients all converge on one replacement.
  const questionRow =
    fetchedQuestionRow ||
    (turn?.roundMode &&
    turn.roundMode !== "classic" &&
    game.status === "playing"
      ? await sql.begin(async (tx) => {
          const [round] = await tx`
            select id, settings->>'questionId' as "questionId"
            from public.rounds where id=${turn.roundId} for update
          `;
          if (!round) return null;
          let [replacement] = round.questionId
            ? await tx`select id,mode,prompt,choices,clues,explanation,canonical_answer as answer
              from public.message_questions where id=${round.questionId}`
            : [undefined];
          if (!replacement) {
            [replacement] = await tx`
              select id,mode,prompt,choices,clues,explanation,canonical_answer as answer
              from public.message_questions
              where mode=${turn.roundMode} and active=true and review_status='published'
              order by random() limit 1
            `;
            if (!replacement) return null;
            await tx`update public.rounds
              set settings=jsonb_set(
                case when jsonb_typeof(settings)='object' then settings else '{}'::jsonb end,
                '{questionId}', to_jsonb(${replacement.id}::text), true
              ) where id=${round.id}`;
          }
          return replacement;
        })
      : null);

  const caller = players.find((p) => p.id === playerId);
  const isOpposingTeam = Boolean(
    turn && caller?.teamId && caller.teamId !== turn.teamId,
  );
  let card =
    turn?.roundMode === "classic" && (isDescriber || isOpposingTeam)
      ? directCard
      : null;
  let question: Record<string, unknown> | null = null;
  const preloaded: Record<string, unknown>[] =
    turn?.roundMode === "classic" ? classicPreloaded : questionPreloaded;

  if (
    turn?.roundMode === "classic" &&
    (isDescriber || isOpposingTeam) &&
    !card
  ) {
    card = await sql.begin(async (tx) => {
      const [round] =
        await tx`select id, settings->>'cardId' as "cardId" from public.rounds where id=${turn.roundId} for update`;
      if (!round) return null;
      let cardId = round.cardId as string | null;
      let [row] = cardId
        ? await tx`select c.id,c.target_word as "targetWord",c.forbidden_words as "forbiddenWords",coalesce(cat.name,'General') as category from public.taboo_cards c left join public.taboo_categories cat on cat.id=c.category_id where c.id=${cardId}`
        : [undefined];
      if (!row) {
        const [replacement] =
          await tx`select id from public.taboo_cards where status='published' order by random() limit 1`;
        if (!replacement) return null;
        cardId = replacement.id as string;
        await tx`update public.rounds
        set settings = jsonb_set(
          case when jsonb_typeof(settings) = 'object' then settings else '{}'::jsonb end,
          '{cardId}', to_jsonb(${cardId}::text), true
        )
        where id = ${round.id}`;
        [row] =
          await tx`select c.id,c.target_word as "targetWord",c.forbidden_words as "forbiddenWords",coalesce(cat.name,'General') as category from public.taboo_cards c left join public.taboo_categories cat on cat.id=c.category_id where c.id=${cardId}`;
      }
      return row ?? null;
    });
  }
  if (questionRow) {
    const normalizedChoices = normalizeStringArray(questionRow.choices);
    const normalizedClues = normalizeStringArray(questionRow.clues);
    const showTabooToPlayer =
      questionRow.mode === "message_taboo" && (isDescriber || isOpposingTeam);
    question = {
      id: questionRow.id,
      mode: questionRow.mode,
      prompt: questionRow.prompt,
      choices:
        questionRow.mode === "message_taboo" && !showTabooToPlayer
          ? null
          : normalizedChoices,
      clues:
        questionRow.mode === "guess_sermon" && normalizedClues
          ? normalizedClues.slice(
              0,
              Math.min(
                normalizedClues.length,
                Math.floor(
                  Math.max(
                    0,
                    (Date.now() - new Date(turn!.startedAt).getTime()) / 1000,
                  ) / 15,
                ) + 1,
              ),
            )
          : normalizedClues,
      ...(showTabooToPlayer
        ? {
            forbiddenWords: normalizedChoices ?? [],
            answer: questionRow.answer,
          }
        : {}),
      ...(game.status === "results"
        ? { answer: questionRow.answer, explanation: questionRow.explanation }
        : {}),
      ...(isDescriber &&
      game.status === "playing" &&
      questionRow.answer &&
      questionRow.mode !== "who_said_it" &&
      questionRow.mode !== "message_taboo"
        ? {
            hint: {
              firstLetter: String(questionRow.answer).trim().charAt(0),
              answerLength: String(questionRow.answer).trim().length,
              label: `Starts with “${String(questionRow.answer).trim().charAt(0)}” · ${String(questionRow.answer).trim().length} characters`,
            },
          }
        : {}),
    };
  }
  const answers =
    game.status === "results"
      ? await sql`
          select id, mode, prompt, answer, explanation, clues
          from (
            select distinct on (content_id)
              content_id as id, mode, prompt, answer, explanation, clues, created_at
            from (
              select c.id::text as content_id, 'classic'::text as mode,
                c.target_word as prompt, c.target_word as answer,
                null::text as explanation, null::jsonb as clues,
                e.created_at
              from public.game_events e
              join public.taboo_cards c on c.id=(e.payload->>'cardId')::uuid
              where e.game_id=${game.id} and nullif(e.payload->>'cardId','') is not null
              union all
              select q.id::text as content_id, q.mode, q.prompt,
                q.canonical_answer as answer, q.explanation, q.clues,
                e.created_at
              from public.game_events e
              join public.message_questions q on q.id=(e.payload->>'questionId')::uuid
              where e.game_id=${game.id} and nullif(e.payload->>'questionId','') is not null
              union all
              select c.id::text as content_id, 'classic'::text as mode,
                c.target_word as prompt, c.target_word as answer,
                null::text as explanation, null::jsonb as clues,
                rd.started_at as created_at
              from public.rounds rd
              join public.taboo_cards c on c.id=(rd.settings->>'cardId')::uuid
              where rd.game_id=${game.id} and nullif(rd.settings->>'cardId','') is not null
              union all
              select q.id::text as content_id, q.mode, q.prompt,
                q.canonical_answer as answer, q.explanation, q.clues,
                rd.started_at as created_at
              from public.rounds rd
              join public.message_questions q on q.id=(rd.settings->>'questionId')::uuid
              where rd.game_id=${game.id} and nullif(rd.settings->>'questionId','') is not null
            ) played
            order by content_id, created_at
          ) deduped
          order by created_at
        `
      : [];
  return {
    notFound: false as const,
    payload: {
      game: {
        id: game.id,
        mode: turn?.roundMode ?? game.mode,
        playlistMode: game.mode,
        status: game.status,
        currentRound: game.currentRound,
        maxRounds: gameSettings?.maxRounds ?? 0,
      },
      turn: turn
        ? {
            id: turn.id,
            teamId: turn.teamId,
            teamName: turn.teamName,
            activePlayerId: turn.activePlayerId,
            activePlayerName: turn.activePlayerName,
            startedAt: turn.startedAt,
            endsAt: turn.endsAt,
            status: turn.status,
            isDescriber: turn.activePlayerId === playerId,
            currentCardIndex,
          }
        : null,
      card,
      question,
      answers,
      preloaded,
      scores: scoreRows,
      players,
      playerId,
      serverNow: Date.now(),
    },
  };
}

export async function GET(request: Request, context: Context) {
  try {
    if (!sql)
      return Response.json(
        { error: "Game service is not configured." },
        { status: 503 },
      );
    const guest = await getCurrentGuest();
    if (!guest)
      return Response.json(
        { error: "Join this game to continue." },
        { status: 401 },
      );
    const code = await lookupCode(context);
    if (!code)
      return Response.json({ error: "Room not found." }, { status: 404 });
    const url = new URL(request.url);
    const includePreloaded = url.searchParams.get("preloaded") !== "0";
    const data = await withDbRetry(() =>
      fetchPlayState(code, guest.playerId, {
        includePreloaded,
      }),
    );
    if (!data || ("notFound" in data && data.notFound))
      return Response.json(
        { error: "No game is running in this room." },
        { status: 404 },
      );
    if ("roomEnded" in data && data.roomEnded)
      return Response.json(
        { roomEnded: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    if ("removed" in data && data.removed)
      return Response.json(
        { removed: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    if ("roomLobby" in data && data.roomLobby)
      return Response.json(
        { roomLobby: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    return Response.json(data.payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Game GET failed", error);
    return Response.json(
      { error: "Game service is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Game service is not configured." },
        { status: 503 },
      );
    const guest = await getCurrentGuest();
    if (!guest)
      return Response.json(
        { error: "Join this game to continue." },
        { status: 401 },
      );
    const code = await lookupCode(context);
    if (!code)
      return Response.json({ error: "Room not found." }, { status: 404 });
    const input = actionSchema.parse(await request.json());
    const result = await withDbRetry(() =>
      sql!.begin(async (tx) => {
        const [game] =
          await tx`select g.id,g.room_id,g.mode,g.current_round,g.settings from public.games g join public.rooms r on r.id=g.room_id join public.room_members m on m.room_id=r.id and m.player_id=${guest.playerId} and m.status='active' where r.code=${code} and g.status='playing' order by g.created_at desc limit 1 for update of g`;
        if (!game)
          return { error: "This game is no longer active.", httpStatus: 409 };
        const [prior] =
          await tx`select id from public.game_events where game_id=${game.id} and idempotency_key=${input.idempotencyKey}`;
        if (prior) return { ok: true, duplicate: true };
        const [turn] =
          await tx`select t.id,t.team_id,t.active_player_id,t.started_at,t.ends_at,t.status,rd.id as round_id,rd.mode as round_mode,rd.settings->>'cardId' as card_id,rd.settings->>'questionId' as question_id,rd.settings as round_settings from public.turns t join public.rounds rd on rd.id=t.round_id where rd.game_id=${game.id} and (t.id=${input.turnId ?? null}::uuid or (${input.turnId ?? null}::uuid is null and t.status='active')) order by t.turn_order desc limit 1 for update of t`;
        if (!turn)
          return { error: "There is no active turn.", httpStatus: 409 };
        if (input.turnId && input.turnId !== turn.id) {
          return { ok: true, staleTurn: true };
        }
        if (input.action === "resume_pause") {
          const pauseMs = Math.min(
            120_000,
            Math.max(500, input.pauseMs ?? 1000),
          );
          await tx`insert into public.game_events (game_id,round_id,actor_player_id,event_type,payload,idempotency_key) values (${game.id},${turn.round_id},${guest.playerId},'resume_pause',${JSON.stringify({ pauseMs })}::jsonb,${input.idempotencyKey}) on conflict (game_id,idempotency_key) do nothing`;
          await tx`update public.turns set ends_at = ends_at + (${pauseMs} * interval '1 millisecond') where id=${turn.id}`;
          return {
            ok: true,
            finished: false,
            sameTurn: true,
            roomId: game.room_id as string,
            eventName: "TIMER_RESUMED",
          };
        }
        const submittedAt = Math.min(
          input.submittedAt ?? Date.now(),
          Date.now() + 1000,
        );
        const endsAt = new Date(turn.ends_at).getTime();
        const submittedBeforeDeadline = submittedAt <= endsAt;
        const scoringAction =
          input.action === "answer" || input.action === "correct";
        // A scoring click at the end of a turn can outlast the deadline while
        // its request is in flight. Preserve its points, but keep timeout-driven
        // turn progression on the normal deadline.
        const scoringDeadlineGrace =
          scoringAction &&
          submittedAt <= endsAt + 5_000 &&
          Date.now() <= endsAt + 15_000;
        const latePointSubmission =
          turn.status !== "active" &&
          scoringDeadlineGrace &&
          Date.now() <= endsAt + 15_000;
        if (turn.status !== "active" && !latePointSubmission) {
          return { ok: true, staleTurn: true };
        }
        const timedOut = !submittedBeforeDeadline;
        const activeMode =
          game.mode === "sermon_battles" ? turn.round_mode : game.mode;
        const activeContentId =
          activeMode === "classic" ? turn.card_id : turn.question_id;
        const currentRoundSettings =
          typeof turn.round_settings === "string"
            ? JSON.parse(turn.round_settings)
            : turn.round_settings;
        const cardQueue: string[] = Array.isArray(
          currentRoundSettings?.cardQueue,
        )
          ? currentRoundSettings.cardQueue.map(String)
          : [];
        const currentCardIndex =
          Number(currentRoundSettings?.currentCardIndex) || 0;
        if (
          input.currentContentId &&
          input.currentContentId !== activeContentId
        )
          return { ok: true, stalePrompt: true };
        const queueCards = cardQueue.map((id) => ({ id }));
        const queuedCurrent = getDeckCard(queueCards, currentCardIndex)?.id;
        const nextQueueIndex = activeContentId
          ? advanceDeckIndex(queueCards, currentCardIndex, activeContentId)
          : null;
        const queuedNext =
          nextQueueIndex === null
            ? getNextDeckCard(queueCards, currentCardIndex)?.id
            : queueCards[nextQueueIndex]?.id;
        if (queuedCurrent && queuedCurrent !== activeContentId)
          return { ok: true, stalePrompt: true };
        if (
          !timedOut &&
          queuedNext &&
          input.nextContentId &&
          input.nextContentId !== queuedNext
        )
          return { ok: true, stalePrompt: true };
        const [actor] =
          await tx`select team_id from public.room_members where room_id=${game.room_id} and player_id=${guest.playerId} and status='active'`;
        const opponentTabooCall =
          input.action === "forbidden" &&
          (activeMode === "classic" || activeMode === "message_taboo") &&
          actor?.team_id !== turn.team_id;
        if (
          turn.active_player_id !== guest.playerId &&
          (!timedOut || scoringDeadlineGrace) &&
          !opponentTabooCall
        )
          return {
            error: "Only the active describer can record this turn.",
            httpStatus: 403,
          };
        const effectiveAction =
          timedOut && !scoringDeadlineGrace ? "skip" : input.action;
        let answerCorrect = false;
        if (activeMode !== "classic") {
          if (activeMode === "message_taboo") {
            if (!["correct", "skip", "forbidden"].includes(effectiveAction))
              return {
                error: "Use the team controls for Message Taboo.",
                httpStatus: 400,
              };
            answerCorrect = effectiveAction === "correct";
          } else if (
            effectiveAction === "correct" ||
            effectiveAction === "forbidden"
          )
            return {
              error: "Submit an answer or skip this question.",
              httpStatus: 400,
            };
          if (effectiveAction === "answer") {
            const [question] =
              await tx`select canonical_answer,accepted_answers from public.message_questions where id=${activeContentId} and mode=${activeMode}`;
            if (!question)
              return {
                error: "This question is no longer available.",
                httpStatus: 409,
              };
            answerCorrect = matchesAcceptedAnswer(input.answer ?? "", [
              question.canonical_answer,
              ...question.accepted_answers,
            ]);
          }
        } else if (effectiveAction === "answer")
          return {
            error: "Typed answers are not used in TABOO.",
            httpStatus: 400,
          };
        const eventType =
          effectiveAction === "answer"
            ? answerCorrect
              ? "correct"
              : "incorrect"
            : effectiveAction;
        let pointsDelta = 0;
        let scoreReason: "correct" | "forbidden" | null = null;
        if (effectiveAction === "correct" || answerCorrect) {
          pointsDelta = pointsForCorrect(
            activeMode,
            (submittedAt - new Date(turn.started_at).getTime()) / 1000,
          );
          scoreReason = "correct";
        } else if (
          effectiveAction === "forbidden" &&
          (activeMode === "classic" || activeMode === "message_taboo")
        ) {
          pointsDelta = -1;
          scoreReason = "forbidden";
        }
        const [event] =
          await tx`insert into public.game_events (game_id,round_id,actor_player_id,event_type,payload,idempotency_key) values (${game.id},${turn.round_id},${guest.playerId},${eventType},${JSON.stringify({ cardId: turn.card_id, questionId: turn.question_id, answer: effectiveAction === "answer" ? input.answer : null, timedOut, answerCorrect, pointsDelta, scoreReason })}::jsonb,${input.idempotencyKey}) on conflict (game_id,idempotency_key) do nothing returning id`;
        if (!event) return { ok: true, duplicate: true };
        if (pointsDelta !== 0 && scoreReason) {
          await tx`insert into public.score_ledger (game_id,team_id,player_id,points_delta,reason,source_event_id) values (${game.id},${turn.team_id},${guest.playerId},${pointsDelta},${scoreReason},${event.id}) on conflict (source_event_id) do nothing`;
        }

        if (latePointSubmission) {
          return {
            ok: true,
            finished: false,
            latePointSubmission: true,
            pointsDelta,
            teamId: turn.team_id as string,
            roomId: game.room_id as string,
            eventName: "ANSWER_ACCEPTED",
          };
        }

        const settings =
          typeof game.settings === "string"
            ? JSON.parse(game.settings)
            : game.settings;
        if (!timedOut) {
          let nextContent: { id: string } | undefined;
          if (queuedNext) {
            [nextContent] = [{ id: queuedNext }];
          } else if (input.nextContentId) {
            [nextContent] =
              activeMode === "classic"
                ? await tx`select id from public.taboo_cards where id=${input.nextContentId} and status='published'`
                : await tx`select id from public.message_questions where id=${input.nextContentId} and mode=${activeMode} and active=true and review_status='published'`;
          } else if (activeMode === "classic") {
            [nextContent] = await tx`
            select id from public.taboo_cards
            where status='published'
              and id not in (
                select (rd.settings->>'cardId')::uuid from public.rounds rd join public.games g on g.id=rd.game_id where g.room_id=${game.room_id} and nullif(rd.settings->>'cardId','') is not null
                union
                select (e.payload->>'cardId')::uuid from public.game_events e join public.games g on g.id=e.game_id where g.room_id=${game.room_id} and nullif(e.payload->>'cardId','') is not null
              )
            order by random() limit 1
          `;
            if (!nextContent) {
              [nextContent] =
                await tx`select id from public.taboo_cards where status='published' order by random() limit 1`;
            }
          } else {
            [nextContent] = await tx`
            select id from public.message_questions
            where mode=${activeMode} and active=true and review_status='published'
              and id not in (
                select (rd.settings->>'questionId')::uuid from public.rounds rd join public.games g on g.id=rd.game_id where g.room_id=${game.room_id} and nullif(rd.settings->>'questionId','') is not null
                union
                select (e.payload->>'questionId')::uuid from public.game_events e join public.games g on g.id=e.game_id where g.room_id=${game.room_id} and nullif(e.payload->>'questionId','') is not null
              )
            order by random() limit 1
          `;
            if (!nextContent) {
              [nextContent] =
                await tx`select id from public.message_questions where mode=${activeMode} and active=true and review_status='published' order by random() limit 1`;
            }
          }
          if (!nextContent) {
            return {
              ok: true,
              roomId: game.room_id as string,
              eventName: "CARD_ADVANCED",
              pointsDelta,
              teamId: turn.team_id as string,
            };
          }
          const nextIndex =
            cardQueue.length > 0 ? currentCardIndex + 1 : currentCardIndex;
          const nextCardQueue =
            cardQueue.length > 0 && !queuedNext
              ? [...cardQueue, nextContent.id]
              : cardQueue;
          const nextRoundSettings = {
            ...(typeof currentRoundSettings === "object" && currentRoundSettings
              ? currentRoundSettings
              : {}),
            ...(activeMode === "classic"
              ? { cardId: nextContent.id }
              : { questionId: nextContent.id }),
            ...(nextCardQueue.length > 0
              ? { cardQueue: nextCardQueue, currentCardIndex: nextIndex }
              : {}),
          };
          await tx`update public.rounds set settings=${JSON.stringify(nextRoundSettings)}::jsonb where id=${turn.round_id}`;
          return {
            ok: true,
            finished: false,
            sameTurn: true,
            pointsDelta,
            teamId: turn.team_id as string,
            roomId: game.room_id as string,
            eventName: "CARD_ADVANCED",
            eventPayload: {
              turnId: turn.id,
              cardId: nextContent.id,
              currentCardIndex: nextIndex,
              teamId: turn.team_id,
              pointsDelta,
            },
          };
        }

        await tx`update public.turns set status='ended' where id=${turn.id}`;
        await tx`update public.rounds set status='ended',ended_at=now() where id=${turn.round_id}`;
        const [scores] =
          await tx`select coalesce(max(team_score),0)::int as max_score from (select coalesce(sum(points_delta),0) as team_score from public.score_ledger where game_id=${game.id} group by team_id) totals`;
        const [members] =
          await tx`select count(*)::int as count from public.room_members where room_id=${game.room_id} and status='active'`;
        const targetScore = Number(settings?.targetScore) || 10;
        const maxRounds =
          Number(settings?.maxRounds) ||
          computeTotalTurns(members.count, Number(settings?.totalTurns ?? 0));
        if (
          (game.mode === "classic" &&
            Number(scores.max_score) >= targetScore) ||
          game.current_round >= maxRounds
        ) {
          const [winner] =
            await tx`select case when count(*) filter (where score = top_score) = 1 then (array_agg(team_id order by score desc))[1] else null end as team_id from (select tm.id as team_id,coalesce(sum(sl.points_delta),0) as score,max(coalesce(sum(sl.points_delta),0)) over () as top_score from public.teams tm left join public.score_ledger sl on sl.team_id=tm.id and sl.game_id=${game.id} where tm.room_id=${game.room_id} group by tm.id) ranked`;
          await tx`update public.games set status='results',ended_at=now(),winner_team_id=${winner?.team_id ?? null} where id=${game.id}`;
          await tx`update public.rooms set status='results' where id=${game.room_id}`;
          return {
            ok: true,
            finished: true,
            pointsDelta,
            teamId: turn.team_id as string,
            roomId: game.room_id as string,
            eventName: "GAME_COMPLETED",
          };
        }
        const opposingPlayers = await tx<{ id: string; teamId: string }[]>`
        select p.player_id as id, p.team_id as "teamId"
        from public.room_members p
        where p.room_id = ${game.room_id} and p.status = 'active' and p.team_id <> ${turn.team_id}
        order by p.joined_at
      `;
        const nextPlayer =
          opposingPlayers.length > 0
            ? opposingPlayers[
                pickNextTurnPlayerIndex(
                  Number(game.current_round),
                  opposingPlayers.length,
                )
              ]
            : undefined;
        const nextRoundNumber = Number(game.current_round) + 1;
        const nextMode =
          game.mode === "sermon_battles"
            ? MESSAGE_MODES[(nextRoundNumber - 1) % MESSAGE_MODES.length]
            : activeMode;
        let [nextContent] =
          nextMode === "classic"
            ? await tx`
              select id from public.taboo_cards
              where status='published'
                and id not in (
                  select (rd.settings->>'cardId')::uuid from public.rounds rd join public.games g on g.id=rd.game_id where g.room_id=${game.room_id} and nullif(rd.settings->>'cardId','') is not null
                  union
                  select (e.payload->>'cardId')::uuid from public.game_events e join public.games g on g.id=e.game_id where g.room_id=${game.room_id} and nullif(e.payload->>'cardId','') is not null
                )
              order by random() limit 1
            `
            : await tx`
              select id from public.message_questions
              where mode=${nextMode} and active=true and review_status='published'
                and id not in (
                  select (rd.settings->>'questionId')::uuid from public.rounds rd join public.games g on g.id=rd.game_id where g.room_id=${game.room_id} and nullif(rd.settings->>'questionId','') is not null
                  union
                  select (e.payload->>'questionId')::uuid from public.game_events e join public.games g on g.id=e.game_id where g.room_id=${game.room_id} and nullif(e.payload->>'questionId','') is not null
                )
              order by random() limit 1
            `;
        if (!nextContent) {
          [nextContent] =
            nextMode === "classic"
              ? await tx`select id from public.taboo_cards where status='published' order by random() limit 1`
              : await tx`select id from public.message_questions where mode=${nextMode} and active=true and review_status='published' order by random() limit 1`;
        }
        if (!nextPlayer || !nextContent) {
          await tx`update public.games set status='results',ended_at=now() where id=${game.id}`;
          await tx`update public.rooms set status='results' where id=${game.room_id}`;
          return {
            ok: true,
            finished: true,
            pointsDelta,
            teamId: turn.team_id as string,
            roomId: game.room_id as string,
            eventName: "GAME_ENDED",
          };
        }
        const seconds = Math.max(
          30,
          Math.min(180, Number(settings?.turnSeconds) || 60),
        );
        const roundSettings =
          nextMode === "classic"
            ? { cardId: nextContent.id }
            : { questionId: nextContent.id };
        const [round] =
          await tx`insert into public.rounds (game_id,round_number,mode,status,started_at,settings) values (${game.id},${nextRoundNumber},${nextMode},'active',now(),${JSON.stringify(roundSettings)}::jsonb) returning id`;
        await tx`insert into public.turns (round_id,team_id,active_player_id,started_at,ends_at,turn_order) values (${round.id},${nextPlayer.teamId},${nextPlayer.id},now(),now()+${seconds}*interval '1 second',${nextRoundNumber})`;
        await tx`update public.games set current_round=${nextRoundNumber} where id=${game.id}`;
        const eventName =
          effectiveAction === "correct" ? "ANSWER_ACCEPTED" : "TURN_STARTED";
        return {
          ok: true,
          finished: false,
          timedOut,
          pointsDelta,
          teamId: turn.team_id as string,
          roomId: game.room_id as string,
          eventName,
        };
      }),
    );
    if ("error" in result)
      return Response.json(
        { error: result.error },
        { status: result.httpStatus },
      );
    if ("roomId" in result && result.roomId && result.eventName) {
      broadcastRoomEvent(
        result.roomId,
        result.eventName,
        "eventPayload" in result ? result.eventPayload : undefined,
      );
    }
    return Response.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Game action failed", error);
    if (error instanceof z.ZodError)
      return Response.json({ error: "Invalid game action." }, { status: 400 });
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    return Response.json(
      { error: "Game action could not be saved." },
      { status: 503 },
    );
  }
}
