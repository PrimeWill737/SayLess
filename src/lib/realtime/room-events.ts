import "server-only";
import postgres from "postgres";

const CHANNEL = "sayless_room_events";
type Listener = (event: { roomId: string; type: string }) => void;
type Hub = {
  client: ReturnType<typeof postgres> | null;
  listeners: Map<string, Set<Listener>>;
};
const globalHub = globalThis as typeof globalThis & {
  __saylessRoomEventHub?: Hub;
};
const hub =
  globalHub.__saylessRoomEventHub ??
  (globalHub.__saylessRoomEventHub = { client: null, listeners: new Map() });

function startListener() {
  if (hub.client || !process.env.DATABASE_URL) return;
  hub.client = postgres(process.env.DATABASE_URL, {
    ssl: "require",
    prepare: false,
    max: 1,
    idle_timeout: 0,
  });
  void hub.client
    .listen(CHANNEL, (payload) => {
      try {
        const event = JSON.parse(payload) as { roomId?: string; type?: string };
        if (!event.roomId || !event.type) return;
        for (const listener of hub.listeners.get(event.roomId) ?? [])
          listener({ roomId: event.roomId, type: event.type });
      } catch {
        // Ignore malformed internal notifications; snapshots remain canonical.
      }
    })
    .catch(() => {
      hub.client = null;
    });
}

export function subscribeToRoom(roomId: string, listener: Listener) {
  let listeners = hub.listeners.get(roomId);
  if (!listeners) {
    listeners = new Set();
    hub.listeners.set(roomId, listeners);
  }
  listeners.add(listener);
  startListener();
  return () => {
    listeners?.delete(listener);
    if (listeners?.size === 0) hub.listeners.delete(roomId);
  };
}

export function broadcastRoomEvent(roomId: string, type: string) {
  for (const listener of hub.listeners.get(roomId) ?? []) {
    listener({ roomId, type });
  }
}

export async function notifyRoom(
  tx: postgres.TransactionSql | postgres.Sql,
  roomId: string,
  type: string,
) {
  const payload = JSON.stringify({ roomId, type });
  await tx`select pg_notify(${CHANNEL}, ${payload})`;
}
