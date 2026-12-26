import { randomInt } from "node:crypto";
import { z } from "zod";
import { sql, withDbRetry } from "@/lib/db";
import {
  assertSameOrigin,
  getOrCreateGuest,
  setGuestCookie,
} from "@/features/rooms/session";
import { ROOM_CODE_ALPHABET } from "@/features/game-engine/rules";
import { MESSAGE_MODES } from "@/features/message/ingestion";

export const runtime = "nodejs";

const createRoomSchema = z.object({
  gameSection: z.enum(["TABOO", "MESSAGE"]),
  messageMode: z.enum(MESSAGE_MODES).default("guess_sermon"),
  battleMode: z.enum(["off", "sermon_battles"]).default("off"),
  displayName: z.string().trim().min(1).max(24),
  avatarKey: z
    .enum(["sun", "moon", "leaf", "star", "wave", "bolt"])
    .default("sun"),
  visibility: z.enum(["private", "public"]).default("private"),
  joinPolicy: z.enum(["open", "approval"]).default("open"),
  maxPlayers: z.number().int().min(2).max(100).default(100),
  turnSeconds: z.number().int().min(30).max(180).default(60),
  targetScore: z.number().int().min(3).max(30).default(10),
  totalTurns: z
    .number()
    .int()
    .refine(
      (v) => v === 0 || (v >= 2 && v <= 50 && v % 2 === 0),
      {
        message: "Total turns must be Auto (0) or an even number between 2 and 50.",
      },
    )
    .default(0),
});

function makeCode() {
  return Array.from(
    { length: 6 },
    () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)],
  ).join("");
}

function responseError(error: unknown) {
  if (error instanceof z.ZodError)
    return Response.json(
      { error: "Check the room settings and try again." },
      { status: 400 },
    );
  if (error instanceof Error && error.message === "INVALID_ORIGIN")
    return Response.json(
      { error: "Request origin rejected." },
      { status: 403 },
    );
  if (error instanceof Error && error.message === "DATABASE_UNAVAILABLE")
    return Response.json(
      {
        error: "Room service is not configured. Check the server DATABASE_URL.",
      },
      { status: 503 },
    );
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
    "Room request failed",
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
    { error: "Room service could not complete this request." },
    { status: 503 },
  );
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!sql) throw new Error("DATABASE_UNAVAILABLE");
    const input = createRoomSchema.parse(await request.json());
    const guest = await withDbRetry(() =>
      getOrCreateGuest(input.displayName, input.avatarKey),
    );

    const settingsJson = JSON.stringify({
      turnSeconds: input.turnSeconds,
      targetScore: input.targetScore,
      totalTurns: input.totalTurns,
      messageMode:
        input.gameSection === "MESSAGE" && input.battleMode === "sermon_battles"
          ? "sermon_battles"
          : input.messageMode,
    });

    let room: { id: string; code: string } | undefined;
    for (let attempt = 0; attempt < 12 && !room; attempt += 1) {
      const code = makeCode();
      const [row] = await sql<{ id: string; code: string }[]>`
        with inserted_room as (
          insert into public.rooms (code, host_player_id, game_section, visibility, join_policy, max_players, settings)
          values (${code}, ${guest.playerId}, ${input.gameSection}, ${input.visibility}, ${input.joinPolicy}, ${input.maxPlayers}, ${settingsJson}::jsonb)
          on conflict (code) do nothing
          returning id, code
        ),
        inserted_teams as (
          insert into public.teams (room_id, name, colour_key, sort_order)
          select r.id, v.name, v.colour_key, v.sort_order
          from inserted_room r
          cross join (values ('Sun', 'sun', 0), ('Moon', 'moon', 1)) as v(name, colour_key, sort_order)
          returning id, sort_order
        ),
        inserted_member as (
          insert into public.room_members (room_id, player_id, role, team_id, status)
          select r.id, ${guest.playerId}, 'host', t.id, 'active'
          from inserted_room r
          join inserted_teams t on t.sort_order = 0
        ),
        notified as (
          select pg_notify('sayless_room_events', json_build_object('roomId', r.id, 'type', 'ROOM_CREATED')::text)
          from inserted_room r
        )
        select r.id, r.code
        from inserted_room r
        left join notified on true
      `;
      room = row;
    }
    if (!room) throw new Error("ROOM_CODE_EXHAUSTED");
    await setGuestCookie(guest.token);
    return Response.json(
      { roomCode: room.code, roomId: room.id },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return responseError(error);
  }
}
