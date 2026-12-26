import { z } from "zod";
import { assertSameOrigin, getCurrentGuest } from "@/features/rooms/session";
import { normalizeRoomCode } from "@/features/game-engine/rules";
import { sql } from "@/lib/db";
export const runtime = "nodejs";
const schema = z
  .object({
    roomCode: z.string().length(6),
    type: z.enum(["room", "player", "taboo_card", "message_question"]),
    targetId: z.string().uuid().optional(),
    reason: z.enum([
      "inappropriate",
      "harassment",
      "incorrect",
      "technical",
      "other",
    ]),
    details: z.string().trim().min(5).max(500),
  })
  .superRefine((input, context) => {
    if (input.type !== "room" && !input.targetId)
      context.addIssue({
        code: "custom",
        path: ["targetId"],
        message: "Target ID required",
      });
  });
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Reporting is unavailable." },
        { status: 503 },
      );
    const reporter = await getCurrentGuest();
    if (!reporter)
      return Response.json(
        { error: "Join the room before sending a report." },
        { status: 401 },
      );
    const input = schema.parse(await request.json());
    const code = normalizeRoomCode(input.roomCode);
    const [room] =
      await sql`select r.id from public.rooms r join public.room_members m on m.room_id=r.id and m.player_id=${reporter.playerId} and m.status in ('active','pending') where r.code=${code} and r.expires_at>now()`;
    if (!room)
      return Response.json(
        { error: "You are not a member of that room." },
        { status: 403 },
      );
    if (input.type === "room" || input.type === "player") {
      if (input.type === "player" && !input.targetId)
        return Response.json(
          { error: "Choose a player to report." },
          { status: 400 },
        );
      if (input.targetId === reporter.playerId)
        return Response.json(
          { error: "You cannot report yourself." },
          { status: 400 },
        );
      await sql`insert into public.room_reports (room_id,reporter_id,reported_player_id,reason,details) values (${room.id},${reporter.playerId},${input.type === "player" ? (input.targetId ?? null) : null},${input.reason},${input.details})`;
    } else {
      if (!input.targetId)
        return Response.json(
          { error: "Choose the content item to report." },
          { status: 400 },
        );
      await sql`insert into public.content_reports (content_type,content_id,reporter_id,reason,details) values (${input.type},${input.targetId},${reporter.playerId},${input.reason},${input.details})`;
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        {
          error:
            "Choose a report reason and enter 5 to 500 characters of detail.",
        },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    return Response.json(
      { error: "Report could not be submitted." },
      { status: 503 },
    );
  }
}
