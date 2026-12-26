import { z } from "zod";
import { sql, withDbRetry } from "@/lib/db";
import {
  canJoinRoom,
  computeTotalTurns,
  normalizeRoomCode,
} from "@/features/game-engine/rules";
import {
  assertSameOrigin,
  getCurrentGuest,
  getOrCreateGuest,
  setGuestCookie,
} from "@/features/rooms/session";
import { broadcastRoomEvent, notifyRoom } from "@/lib/realtime/room-events";
import { MESSAGE_MODES } from "@/features/message/ingestion";

export const runtime = "nodejs";

type Context = { params: Promise<{ roomCode: string }> };
const joinSchema = z.object({
  displayName: z.string().trim().min(1).max(24),
  avatarKey: z
    .enum(["sun", "moon", "leaf", "star", "wave", "bolt"])
    .default("sun"),
});
const updateSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ready"), ready: z.boolean() }),
  z.object({ action: z.literal("lock"), locked: z.boolean() }),
  z.object({ action: z.literal("approve"), playerId: z.string().uuid() }),
  z.object({ action: z.literal("kick"), playerId: z.string().uuid() }),
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("rematch") }),
  z.object({ action: z.literal("leave") }),
  z.object({ action: z.literal("end_game") }),
  z.object({
    action: z.literal("update_settings"),
    totalTurns: z
      .number()
      .int()
      .refine((v) => v === 0 || (v >= 2 && v <= 50 && v % 2 === 0))
      .optional(),
    turnSeconds: z.number().int().min(30).max(180).optional(),
    targetScore: z.number().int().min(3).max(30).optional(),
  }),
]);

async function roomCode(context: Context) {
  const { roomCode: raw } = await context.params;
  const normalized = normalizeRoomCode(raw);
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(normalized)) return null;
  return normalized;
}

export async function GET(_request: Request, context: Context) {
  try {
    if (!sql)
      return Response.json(
        { error: "Room service is not configured." },
        { status: 503 },
      );
    const code = await roomCode(context);
    if (!code)
      return Response.json({ error: "Room not found." }, { status: 404 });
    const guest = await getCurrentGuest();
    const [room] = await withDbRetry(
      () => sql!`
      select r.id, r.code, r.game_section as "gameSection", r.status, r.join_policy as "joinPolicy", r.visibility,
        r.max_players as "maxPlayers", r.settings, r.host_player_id as "hostPlayerId", r.host_player_id = ${guest?.playerId ?? null}::uuid as "isHost",
        (
          select t.started_at
          from public.games g
          join public.rounds rd on rd.game_id = g.id
          join public.turns t on t.round_id = rd.id
          where g.room_id = r.id and g.status = 'playing'
          order by g.created_at desc, t.turn_order desc
          limit 1
        ) as "activeTurnStartedAt",
        coalesce(json_agg(json_build_object('id', p.id, 'name', p.display_name, 'avatar', p.avatar_key,
          'role', m.role, 'ready', m.ready, 'status', m.status, 'teamId', m.team_id,
          'teamName', t.name, 'teamColor', t.colour_key) order by m.joined_at)
          filter (where m.id is not null and m.status in ('active','pending')), '[]'::json) as players,
        exists(
          select 1 from public.room_members rm
          where rm.room_id = r.id and rm.player_id = ${guest?.playerId ?? null}::uuid and rm.status = 'removed'
        ) as "wasRemoved"
      from public.rooms r
      left join public.room_members m on m.room_id = r.id
      left join public.profiles p on p.id = m.player_id
      left join public.teams t on t.id = m.team_id
      where r.code = ${code} and r.expires_at > now()
      group by r.id
    `,
    );
    if (!room)
      return Response.json(
        { error: "Room not found or expired." },
        { status: 404 },
      );
    if (room.status === "ended")
      return Response.json(
        { roomEnded: true, error: "This room has ended." },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (room.wasRemoved)
      return Response.json(
        { removed: true, error: "You were removed from this room." },
        { headers: { "Cache-Control": "no-store" } },
      );
    const isMember =
      guest &&
      room.players.some(
        (player: { id: string; status: string }) =>
          player.id === guest.playerId && player.status === "active",
      );
    if (!isMember && room.visibility !== "public")
      return Response.json(
        { error: "Join this room to see its players." },
        { status: 403 },
      );
    if (
      !isMember &&
      guest &&
      room.players.some(
        (player: { id: string; status: string }) =>
          player.id === guest.playerId && player.status === "pending",
      )
    ) {
      return Response.json(
        {
          pending: true,
          room: { code: room.code, status: room.status },
          playerId: guest.playerId,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const safeRoom =
      isMember || (guest && room.hostPlayerId === guest.playerId)
        ? room
        : {
            code: room.code,
            gameSection: room.gameSection,
            status: room.status,
            maxPlayers: room.maxPlayers,
            players: [],
          };
    return Response.json(
      { room: safeRoom, playerId: guest?.playerId ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const databaseError = error as {
      code?: string;
      name?: string;
      message?: string;
      cause?: unknown;
      errors?: unknown[];
    };
    const cause = (databaseError.errors?.[0] ?? databaseError.cause) as
      { code?: string; name?: string; message?: string } | undefined;
    console.error(
      "Room GET failed",
      JSON.stringify({
        name: databaseError.name ?? "UnknownError",
        code: databaseError.code ?? cause?.code ?? "UNKNOWN",
        message: databaseError.message ?? "",
        cause: cause
          ? { name: cause.name, code: cause.code, message: cause.message }
          : undefined,
      }),
    );
    return Response.json(
      { error: "Room service is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Room service is not configured." },
        { status: 503 },
      );
    const code = await roomCode(context);
    if (!code)
      return Response.json(
        { error: "Enter a valid six-character room code." },
        { status: 400 },
      );
    const input = joinSchema.parse(await request.json());
    const guest = await getOrCreateGuest(input.displayName, input.avatarKey);

    const outcome = await sql.begin(async (tx) => {
      const [room] =
        await tx`select id, status, join_policy, max_players, host_player_id from public.rooms where code = ${code} and expires_at > now() for update`;
      if (!room) return { error: "Room not found or expired.", status: 404 };
      const [existing] =
        await tx`select id, status from public.room_members where room_id = ${room.id} and player_id = ${guest.playerId}`;
      if (existing?.status === "active") return { ok: true };
      const [countRow] =
        await tx`select count(*)::int as count from public.room_members where room_id = ${room.id} and status in ('active','pending')`;
      const canJoin = canJoinRoom({
        count: countRow.count,
        maxPlayers: room.max_players,
        status:
          room.status === "locked"
            ? "locked"
            : room.status === "ended"
              ? "ended"
              : "open",
        policy: room.join_policy,
      });
      if (!canJoin.allowed && canJoin.reason !== "approval") {
        const error =
          canJoin.reason === "full"
            ? "This room is full."
            : canJoin.reason === "locked"
              ? "This room is locked."
              : "This room has ended.";
        return { error, status: 409 };
      }
      const [teams] = await tx`
        select t.id from public.teams t
        left join public.room_members m on m.team_id = t.id and m.status = 'active'
        where t.room_id = ${room.id}
        group by t.id, t.sort_order
        order by count(m.id) filter (where m.status = 'active'),
                 count(m.id) filter (where m.status in ('active', 'pending')),
                 t.sort_order
        limit 1
      `;
      const membershipStatus =
        canJoin.reason === "approval" ? "pending" : "active";
      if (existing) {
        await tx`update public.room_members set status = ${membershipStatus}, role = 'player', team_id = ${teams?.id ?? null}, joined_at = now(), left_at = null, ready = false where id = ${existing.id}`;
      } else {
        await tx`insert into public.room_members (room_id, player_id, role, team_id, status) values (${room.id}, ${guest.playerId}, 'player', ${teams?.id ?? null}, ${membershipStatus})`;
      }
      await notifyRoom(
        tx,
        room.id,
        membershipStatus === "pending" ? "PLAYER_WAITING" : "PLAYER_JOINED",
      );
      return membershipStatus === "pending" ? { pending: true } : { ok: true };
    });

    await setGuestCookie(guest.token);
    if ("error" in outcome)
      return Response.json(
        { error: outcome.error },
        { status: outcome.status },
      );
    return Response.json(outcome, {
      status: "pending" in outcome ? 202 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        { error: "Enter a nickname of 1 to 24 characters." },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    return Response.json(
      { error: "Room service could not complete this request." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Room service is not configured." },
        { status: 503 },
      );
    const guest = await getCurrentGuest();
    if (!guest)
      return Response.json(
        { error: "Your guest session expired. Join the room again." },
        { status: 401 },
      );
    const code = await roomCode(context);
    if (!code)
      return Response.json({ error: "Room not found." }, { status: 404 });
    const input = updateSchema.parse(await request.json());
    const outcome = await sql.begin(async (tx) => {
      const [room] =
        await tx`select id, host_player_id, game_section, status, settings from public.rooms where code = ${code} and expires_at > now() for update`;
      if (!room) return { error: "Room not found or expired.", status: 404 };
      const [member] =
        await tx`select id, status from public.room_members where room_id = ${room.id} and player_id = ${guest.playerId} for update`;
      if (!member || member.status !== "active")
        return {
          error: "Join the room before changing its state.",
          status: 403,
        };
      if (input.action === "ready") {
        await tx`update public.room_members set ready = ${input.ready}, last_seen_at = now() where id = ${member.id}`;
        await notifyRoom(tx, room.id, "PLAYER_READY_CHANGED");
        return { ok: true };
      }
      if (input.action === "leave") {
        if (room.host_player_id === guest.playerId)
          return {
            error: "Host cannot leave — use End game instead.",
            status: 400,
          };
        await tx`update public.room_members set status = 'left', left_at = now(), ready = false where id = ${member.id}`;
        const teamRows = await tx<{ id: string }[]>`
          select id from public.teams where room_id = ${room.id} order by sort_order
        `;
        const activeMembers = await tx<{
          id: string;
          player_id: string;
          team_id: string;
          role: string;
        }[]>`
          select id, player_id, team_id, role
          from public.room_members
          where room_id = ${room.id} and status = 'active'
          order by joined_at desc
        `;
        if (teamRows.length >= 2) {
          const counts = teamRows.map((team) => ({
            teamId: team.id,
            members: activeMembers.filter((m) => m.team_id === team.id),
          }));
          const minCount = Math.min(...counts.map((c) => c.members.length));
          if (minCount >= 1) {
            for (const teamGroup of counts) {
              const excess = teamGroup.members.length - minCount;
              if (excess > 0) {
                // Remove non-host players first (most recently joined) to balance teams equally.
                const removable = [
                  ...teamGroup.members.filter((m) => m.role !== "host"),
                  ...teamGroup.members.filter((m) => m.role === "host"),
                ].slice(0, excess);
                for (const rem of removable) {
                  await tx`update public.room_members set status = 'removed', left_at = now(), ready = false where id = ${rem.id}`;
                }
              }
            }
          } else if (room.status === "playing") {
            await tx`update public.games set status = 'results', ended_at = coalesce(ended_at, now()) where room_id = ${room.id} and status = 'playing'`;
            await tx`update public.rooms set status = 'results' where id = ${room.id}`;
          }
        }
        if (room.status === "playing") {
          const [activeTurn] = await tx<{
            id: string;
            team_id: string;
            active_player_id: string;
          }[]>`
            select t.id, t.team_id, t.active_player_id
            from public.turns t
            join public.rounds rd on rd.id = t.round_id
            join public.games g on g.id = rd.game_id
            where g.room_id = ${room.id} and g.status = 'playing' and t.status = 'active'
            order by t.turn_order desc
            limit 1
          `;
          if (activeTurn) {
            const [stillActive] = await tx`
              select id from public.room_members
              where room_id = ${room.id} and player_id = ${activeTurn.active_player_id} and status = 'active'
            `;
            if (!stillActive) {
              const [replacement] = await tx<{ player_id: string }[]>`
                select player_id from public.room_members
                where room_id = ${room.id} and team_id = ${activeTurn.team_id} and status = 'active'
                order by joined_at
                limit 1
              `;
              if (replacement) {
                await tx`update public.turns set active_player_id = ${replacement.player_id} where id = ${activeTurn.id}`;
              }
            }
          }
        }
        await notifyRoom(tx, room.id, "PLAYER_LEFT");
        return {
          ok: true,
          left: true,
          roomId: room.id as string,
          eventName: "PLAYER_LEFT",
        };
      }
      if (room.host_player_id !== guest.playerId)
        return { error: "Only the host can do that.", status: 403 };
      if (input.action === "end_game") {
        await tx`update public.games set status = 'ended', ended_at = coalesce(ended_at, now()) where room_id = ${room.id} and status in ('lobby', 'playing', 'results')`;
        await tx`update public.rooms set status = 'ended' where id = ${room.id}`;
        await notifyRoom(tx, room.id, "ROOM_ENDED");
        return {
          ok: true,
          ended: true,
          roomId: room.id as string,
          eventName: "ROOM_ENDED",
        };
      }
      if (input.action === "rematch") {
        if (room.status !== "results")
          return {
            error: "A rematch is available after the results screen.",
            status: 409,
          };
        await tx`update public.games set status='ended',ended_at=coalesce(ended_at,now()) where room_id=${room.id} and status='results'`;
        const teamRows = await tx<{ id: string }[]>`
          select id from public.teams where room_id = ${room.id} order by sort_order
        `;
        const activeMembers = await tx<{ id: string }[]>`
          select id from public.room_members where room_id = ${room.id} and status = 'active'
        `;
        for (let i = activeMembers.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          [activeMembers[i], activeMembers[j]] = [
            activeMembers[j],
            activeMembers[i],
          ];
        }
        if (teamRows.length >= 2) {
          for (let i = 0; i < activeMembers.length; i += 1) {
            const teamId = teamRows[i % teamRows.length].id;
            await tx`update public.room_members set team_id = ${teamId}, ready = false, joined_at = now() + (${i} * interval '1 millisecond') where id = ${activeMembers[i].id}`;
          }
        } else {
          await tx`update public.room_members set ready=false where room_id=${room.id} and status='active'`;
        }
        await tx`update public.rooms set status='lobby' where id=${room.id}`;
        await notifyRoom(tx, room.id, "REMATCH_STARTED");
        return { ok: true, roomId: room.id as string, eventName: "REMATCH_STARTED" };
      }
      if (input.action === "lock") {
        if (!["lobby", "locked"].includes(room.status))
          return {
            error: "Room settings are frozen after the game starts.",
            status: 409,
          };
        await tx`update public.rooms set status = ${input.locked ? "locked" : "lobby"} where id = ${room.id}`;
        const eventName = input.locked ? "ROOM_LOCKED" : "ROOM_UNLOCKED";
        await notifyRoom(tx, room.id, eventName);
        return { ok: true, roomId: room.id as string, eventName };
      }
      if (input.action === "update_settings") {
        if (!["lobby", "locked"].includes(room.status))
          return {
            error: "Room settings are frozen after the game starts.",
            status: 409,
          };
        const currentSettings =
          typeof room.settings === "string"
            ? JSON.parse(room.settings)
            : (room.settings ?? {});
        const nextSettings = {
          ...currentSettings,
          ...(input.totalTurns !== undefined
            ? { totalTurns: input.totalTurns }
            : {}),
          ...(input.turnSeconds !== undefined
            ? { turnSeconds: input.turnSeconds }
            : {}),
          ...(input.targetScore !== undefined
            ? { targetScore: input.targetScore }
            : {}),
        };
        await tx`update public.rooms set settings = ${JSON.stringify(nextSettings)}::jsonb where id = ${room.id}`;
        await notifyRoom(tx, room.id, "SETTINGS_UPDATED");
        return { ok: true, settings: nextSettings, roomId: room.id as string, eventName: "SETTINGS_UPDATED" };
      }
      if (input.action === "start") {
        if (room.status !== "lobby")
          return { error: "Unlock the room before starting.", status: 409 };
        const [players] =
          await tx`select count(*)::int as count from public.room_members where room_id = ${room.id} and status = 'active'`;
        if (players.count < 2)
          return {
            error: "At least two players must join before the game can start.",
            status: 409,
          };
        const [unready] = await tx`
          select count(*)::int as count
          from public.room_members
          where room_id = ${room.id} and status = 'active' and role <> 'host' and ready = false
        `;
        if (unready.count > 0)
          return {
            error: "Everyone in the room must be ready before starting.",
            status: 409,
          };
        const settings =
          typeof room.settings === "string"
            ? JSON.parse(room.settings)
            : room.settings;
        const messageMode = settings?.messageMode || "guess_sermon";
        const battleModes = MESSAGE_MODES;
        const sermonBattles =
          room.game_section === "MESSAGE" && messageMode === "sermon_battles";
        const initialMessageMode = sermonBattles ? battleModes[0] : messageMode;
        let initialQuestionId: string | null = null;
        if (room.game_section === "TABOO") {
          const [content] =
            await tx`select count(*)::int as count from public.taboo_cards where status = 'published'`;
          if (!content.count)
            return {
              error:
                "No reviewed TABOO cards are published yet. Ask an editor to review and publish cards at /admin/cards.",
              status: 409,
            };
        } else {
          if (sermonBattles) {
            const availableModes = await tx`
              select mode from public.message_questions
              where mode = any(${tx.array([...battleModes], 25)})
                and active = true and review_status = 'published'
              group by mode
            `;
            const available = new Set(
              availableModes.map((row) => row.mode as string),
            );
            const missingModes = battleModes.filter(
              (mode) => !available.has(mode),
            );
            if (missingModes.length > 0)
              return {
                error: `Sermon Battles needs at least one published question for each mode. Missing: ${missingModes.join(", ")}.`,
                status: 409,
              };
          }
          const [unusedQuestion] = await tx`
            select id from public.message_questions
            where mode=${initialMessageMode} and active=true and review_status='published'
              and id not in (
                select (rd.settings->>'questionId')::uuid
                from public.rounds rd
                join public.games g on g.id = rd.game_id
                where g.room_id = ${room.id} and nullif(rd.settings->>'questionId','') is not null
              )
            order by random() limit 1
          `;
          const [content] = unusedQuestion
            ? [unusedQuestion]
            : await tx`select id from public.message_questions where mode=${initialMessageMode} and active=true and review_status='published' order by random() limit 1`;
          if (!content)
            return {
              error: `No reviewed ${messageMode.replaceAll("_", " ")} questions are published yet. Add and review questions before starting.`,
              status: 409,
            };
          initialQuestionId = content.id;
        }
        const [teams] =
          await tx`select id from public.teams where room_id = ${room.id} order by sort_order`;
        const [secondTeam] =
          await tx`select id from public.teams where room_id=${room.id} order by sort_order offset 1 limit 1`;
        const [activePlayer] =
          await tx`select player_id from public.room_members where room_id=${room.id} and team_id=${teams.id} and status='active' order by joined_at limit 1`;
        const [otherTeamPlayer] = secondTeam
          ? await tx`select player_id from public.room_members where room_id=${room.id} and team_id=${secondTeam.id} and status='active' order by joined_at limit 1`
          : [undefined];
        const [unusedCard] =
          room.game_section === "TABOO"
            ? await tx`
                select id from public.taboo_cards
                where status = 'published'
                  and id not in (
                    select (rd.settings->>'cardId')::uuid
                    from public.rounds rd
                    join public.games g on g.id = rd.game_id
                    where g.room_id = ${room.id} and nullif(rd.settings->>'cardId','') is not null
                    union
                    select (e.payload->>'cardId')::uuid
                    from public.game_events e
                    join public.games g on g.id = e.game_id
                    where g.room_id = ${room.id} and nullif(e.payload->>'cardId','') is not null
                  )
                order by random() limit 1
              `
            : [undefined];
        const [card] =
          room.game_section === "TABOO"
            ? unusedCard
              ? [unusedCard]
              : await tx`select id from public.taboo_cards where status = 'published' order by random() limit 1`
            : [undefined];
        if (
          !activePlayer ||
          !otherTeamPlayer ||
          (room.game_section === "TABOO" && !card)
        )
          return {
            error: "The first turn could not be prepared.",
            status: 409,
          };
        const turnSeconds = Math.max(
          30,
          Math.min(180, Number(settings?.turnSeconds) || 60),
        );
        const totalTurns = computeTotalTurns(
          players.count,
          Number(settings?.totalTurns ?? 0),
        );
        const maxRounds = sermonBattles
          ? Math.max(6, totalTurns)
          : totalTurns;
        const [game] =
          await tx`insert into public.games (room_id, mode, status, current_round, settings, started_at) values (${room.id}, ${room.game_section === "TABOO" ? "classic" : messageMode}, 'playing', 1, ${JSON.stringify({ ...settings, maxRounds })}::jsonb, now()) returning id`;
        const firstTeamPlayer = {
          player_id: activePlayer.player_id,
          team_id: teams.id,
        };
        const [round] =
          await tx`insert into public.rounds (game_id, round_number, mode, status, started_at, settings) values (${game.id}, 1, ${room.game_section === "TABOO" ? "classic" : initialMessageMode}, 'active', now(), ${JSON.stringify(room.game_section === "TABOO" ? { cardId: card?.id } : { questionId: initialQuestionId })}::jsonb) returning id`;
        await tx`insert into public.turns (round_id, team_id, active_player_id, started_at, ends_at, turn_order) values (${round.id}, ${firstTeamPlayer.team_id}, ${firstTeamPlayer.player_id}, now() + interval '5 seconds', now() + ${turnSeconds + 5} * interval '1 second', 1)`;
        await tx`update public.rooms set status = 'playing' where id = ${room.id}`;
        await notifyRoom(tx, room.id, "GAME_STARTED");
        return { ok: true, gameId: game.id, roomId: room.id as string, eventName: "GAME_STARTED" };
      }
      if (room.status !== "lobby")
        return { error: "This room is no longer in the lobby.", status: 409 };
      if (input.action === "approve") {
        const [approved] = await tx`
          update public.room_members m
          set status = 'active', ready = false, last_seen_at = now(),
              team_id = (
                select t.id
                from public.teams t
                left join public.room_members active_member
                  on active_member.team_id = t.id
                 and active_member.status = 'active'
                where t.room_id = ${room.id}
                group by t.id, t.sort_order
              order by count(active_member.id) filter (where active_member.status = 'active'),
                       count(active_member.id) filter (where active_member.status in ('active', 'pending')),
                       t.sort_order
                limit 1
              )
          where m.room_id = ${room.id} and m.player_id = ${input.playerId} and m.status = 'pending'
          returning m.id
        `;
        return approved
          ? (await notifyRoom(tx, room.id, "PLAYER_APPROVED"),
            { ok: true, roomId: room.id as string, eventName: "PLAYER_APPROVED" })
          : { error: "That player is no longer waiting.", status: 409 };
      }
      if (input.playerId === guest.playerId)
        return { error: "You cannot remove yourself as host.", status: 400 };
      const [removed] =
        await tx`update public.room_members set status = 'removed', left_at = now(), ready = false where room_id = ${room.id} and player_id = ${input.playerId} and status in ('active','pending') returning id`;
      return removed
        ? (await notifyRoom(tx, room.id, "PLAYER_REMOVED"),
          { ok: true, roomId: room.id as string, eventName: "PLAYER_REMOVED" })
        : { error: "That player is no longer in the room.", status: 404 };
    });
    if ("error" in outcome)
      return Response.json(
        { error: outcome.error },
        { status: outcome.status },
      );
    if ("roomId" in outcome && outcome.roomId && outcome.eventName) {
      broadcastRoomEvent(outcome.roomId, outcome.eventName);
    }
    return Response.json(outcome, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json({ error: "Invalid room action." }, { status: 400 });
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    return Response.json(
      { error: "Room service could not complete this request." },
      { status: 503 },
    );
  }
}
