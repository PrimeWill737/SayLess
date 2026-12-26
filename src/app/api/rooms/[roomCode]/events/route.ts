import { normalizeRoomCode } from "@/features/game-engine/rules";
import { getCurrentGuest } from "@/features/rooms/session";
import { subscribeToRoom } from "@/lib/realtime/room-events";
import { sql, withDbRetry } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ roomCode: string }> };

export async function GET(request: Request, context: Context) {
  try {
    if (!sql)
      return Response.json(
        { error: "Room service is not configured." },
        { status: 503 },
      );
    const guest = await getCurrentGuest();
    if (!guest)
      return Response.json(
        { error: "Join this room to receive updates." },
        { status: 401 },
      );
    const { roomCode: raw } = await context.params;
    const code = normalizeRoomCode(raw);
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code))
      return Response.json({ error: "Room not found." }, { status: 404 });
    const [room] = await withDbRetry(
      () =>
        sql!`select r.id from public.rooms r join public.room_members m on m.room_id=r.id and m.player_id=${guest.playerId} and m.status='active' where r.code=${code} and r.expires_at>now()`,
    );
    if (!room)
      return Response.json(
        { error: "Active room membership required." },
        { status: 403 },
      );

    let unsubscribe: (() => void) | undefined;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        const send = (data: string) => {
          try {
            controller.enqueue(encoder.encode(data));
          } catch {
            /* stream closed */
          }
        };
        unsubscribe = subscribeToRoom(room.id, (event) =>
          send(`event: room\ndata: ${JSON.stringify(event)}\n\n`),
        );
        send(
          `event: room\ndata: ${JSON.stringify({ roomId: room.id, type: "CONNECTED" })}\n\n`,
        );
        heartbeat = setInterval(() => send(": keep-alive\n\n"), 20000);
      },
      cancel() {
        unsubscribe?.();
        if (heartbeat) clearInterval(heartbeat);
      },
    });
    request.signal.addEventListener(
      "abort",
      () => {
        unsubscribe?.();
        if (heartbeat) clearInterval(heartbeat);
      },
      { once: true },
    );
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    console.error("Room events GET failed", error);
    return Response.json(
      {
        error:
          "Room updates are unavailable. Retry after the database reconnects.",
      },
      { status: 503 },
    );
  }
}
