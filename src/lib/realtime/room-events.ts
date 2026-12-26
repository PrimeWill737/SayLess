import "server-only";
import type postgres from "postgres";

type Listener = (event: { roomId: string; type: string }) => void;
type Hub = {
  listeners: Map<string, Set<Listener>>;
};
const globalHub = globalThis as typeof globalThis & {
  __saylessRoomEventHub?: Hub;
};
const hub =
  globalHub.__saylessRoomEventHub ??
  (globalHub.__saylessRoomEventHub = { listeners: new Map() });

export function subscribeToRoom(roomId: string, listener: Listener) {
  let listeners = hub.listeners.get(roomId);
  if (!listeners) {
    listeners = new Set();
    hub.listeners.set(roomId, listeners);
  }
  listeners.add(listener);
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
  _tx: postgres.TransactionSql | postgres.Sql,
  roomId: string,
  type: string,
) {
  // Broadcast in-process without opening persistent LISTEN connections
  // against Supabase's shared 15-connection Session Pooler.
  broadcastRoomEvent(roomId, type);
}
