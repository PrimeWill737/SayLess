"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PlayRoom } from "@/features/rooms/play-room";
import { ReportControl } from "@/features/rooms/report-control";
import { FancyLoader, PageSkeleton } from "@/components/loaders";
import { Icon } from "@/components/icon";
import { computeTotalTurns } from "@/features/game-engine/rules";
import { readJsonSafe } from "@/lib/http/read-json";

type Player = {
  id: string;
  name: string;
  avatar: string;
  role: string;
  ready: boolean;
  status: string;
  teamName: string | null;
  teamColor: string | null;
};
type Room = {
  id: string;
  code: string;
  gameSection: "TABOO" | "MESSAGE";
  status: string;
  joinPolicy: string;
  visibility: string;
  maxPlayers: number;
  settings?:
    | {
        turnSeconds?: number;
        targetScore?: number;
        totalTurns?: number;
      }
    | string;
  isHost: boolean;
  activeTurnStartedAt?: string | null;
  players: Player[];
};

export function RoomLobby({ roomCode }: { roomCode: string }) {
  const router = useRouter();
  const [room, setRoom] = useState<Room | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [working, setWorking] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [countdownUntil, setCountdownUntil] = useState<number | null>(null);
  const [countdownNow, setCountdownNow] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/rooms/${roomCode}`, {
      cache: "no-store",
    });
    const data = await readJsonSafe<{
      room: Room;
      playerId: string | null;
      pending?: boolean;
      roomEnded?: boolean;
      removed?: boolean;
      error?: string;
    }>(response);
    if (!data)
      throw new Error("Room service returned an empty response. Retrying…");
    if (data.roomEnded || data.removed) {
      router.replace("/");
      return;
    }
    if (!response.ok) {
      const err = new Error(
        data.error ?? "Could not load this room.",
      ) as Error & { fatal?: boolean };
      err.fatal = [401, 403, 404].includes(response.status);
      throw err;
    }
    if (data.pending) {
      const err = new Error(
        "Your request is waiting for the host to approve it.",
      ) as Error & { fatal?: boolean };
      err.fatal = true;
      throw err;
    }
    setRoom(data.room);
    setPlayerId(data.playerId);
    setError("");
  }, [roomCode, router]);

  useEffect(() => {
    let alive = true;
    let stopped = false;
    let stream: EventSource | null = null;
    let timer: number | undefined;
    let loading = false;
    let lastSyncAt = 0;
    let consecutiveErrors = 0;
    const load = async () => {
      if (stopped || loading) return;
      loading = true;
      try {
        await refresh();
        lastSyncAt = Date.now();
        consecutiveErrors = 0;
      } catch (cause) {
        consecutiveErrors += 1;
        const fatal = Boolean((cause as { fatal?: boolean })?.fatal);
        if (alive && (fatal || consecutiveErrors >= 3)) {
          if (fatal) {
            stopped = true;
            stream?.close();
            if (timer !== undefined) window.clearInterval(timer);
          }
          setError(
            cause instanceof Error ? cause.message : "Room connection lost.",
          );
        }
      } finally {
        loading = false;
      }
    };
    void load();
    stream = new EventSource(`/api/rooms/${roomCode}/events`);
    const onRoomEvent = (event: Event) => {
      const message = event as MessageEvent<string>;
      if (message.data) {
        try {
          const parsed = JSON.parse(message.data) as { type?: string };
          if (parsed.type === "CONNECTED") return;
        } catch {
          // Ignore malformed event data.
        }
      }
      void load();
    };
    const onFocus = () => void load();
    stream.addEventListener("room", onRoomEvent);
    window.addEventListener("focus", onFocus);
    timer = window.setInterval(() => {
      if (Date.now() - lastSyncAt >= 2000) {
        void load();
      }
    }, 2000);
    return () => {
      alive = false;
      stream?.removeEventListener("room", onRoomEvent);
      window.removeEventListener("focus", onFocus);
      stream?.close();
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [refresh, roomCode]);

  async function retryLoad() {
    setError("");
    try {
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Room connection lost.",
      );
    }
  }

  useEffect(() => {
    if (!countdownUntil) return;
    const timer = window.setInterval(() => setCountdownNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [countdownUntil]);

  async function action(body: Record<string, unknown>) {
    if (body.action === "ready" && room && playerId) {
      const nextReady = Boolean(body.ready);
      const previousRoom = room;
      setError("");
      setRoom({
        ...room,
        players: room.players.map((p) =>
          p.id === playerId ? { ...p, ready: nextReady } : p,
        ),
      });
      void fetch(`/api/rooms/${roomCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
        .then(async (response) => {
          const data = await readJsonSafe<{ error?: string }>(response);
          if (!response.ok)
            throw new Error(data?.error ?? "That action did not work.");
        })
        .catch((cause) => {
          setRoom(previousRoom);
          setError(
            cause instanceof Error ? cause.message : "Room connection lost.",
          );
        });
      return;
    }

    setWorking(true);
    setPendingAction(typeof body.action === "string" ? body.action : null);
    setError("");
    const isStart = body.action === "start";
    if (isStart) {
      const target = Date.now() + 4000;
      setCountdownNow(Date.now());
      setCountdownUntil(target);
    }
    try {
      const response = await fetch(`/api/rooms/${roomCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await readJsonSafe<{
        error?: string;
        left?: boolean;
        ended?: boolean;
        activeTurnStartedAt?: string;
      }>(response);
      if (!response.ok)
        throw new Error(data?.error ?? "That action did not work.");
      if (data?.left || data?.ended) {
        router.replace("/");
        return;
      }
      if (isStart && room) {
        setRoom({
          ...room,
          status: "playing",
          activeTurnStartedAt:
            data?.activeTurnStartedAt ??
            new Date(Date.now() + 4000).toISOString(),
        });
        return;
      }
      await refresh();
    } catch (cause) {
      if (isStart) setCountdownUntil(null);
      setError(
        cause instanceof Error ? cause.message : "Room connection lost.",
      );
    } finally {
      setWorking(false);
      setPendingAction(null);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/join?code=${roomCode}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copy was blocked. Share the room code: " + roomCode);
    }
  }

  if (error && !room)
    return (
      <section className="room-panel">
        <p role="alert">{error}</p>
        <button
          className="button button-dark"
          type="button"
          onClick={() => void retryLoad()}
        >
          Retry
        </button>
      </section>
    );
  if (!room)
    return <PageSkeleton variant="room" label="Connecting to your room…" />;

  const active = room.players.filter((player) => player.status === "active");
  const pending = room.players.filter((player) => player.status === "pending");
  const nonHostActive = active.filter((player) => player.role !== "host");
  const readyCount = nonHostActive.filter((player) => player.ready).length;
  const everyoneReady =
    nonHostActive.length > 0 && readyCount === nonHostActive.length;
  const me = room.players.find((player) => player.id === playerId);
  const parsedSettings =
    typeof room.settings === "string"
      ? (JSON.parse(room.settings) as {
          turnSeconds?: number;
          targetScore?: number;
          totalTurns?: number;
        })
      : (room.settings ?? {});
  const configuredTurns = Number(parsedSettings.totalTurns ?? 0);
  const effectiveTurns = computeTotalTurns(active.length, configuredTurns);
  const turnSeconds = Number(parsedSettings.turnSeconds ?? 60);
  if (room.status === "playing" || room.status === "results") {
    const startAt = room.activeTurnStartedAt
      ? new Date(room.activeTurnStartedAt).getTime()
      : null;
    return (
      <PlayRoom
        roomCode={roomCode}
        isHost={room.isHost}
        initialCountdownUntil={startAt ?? countdownUntil}
      />
    );
  }
  const lobbyCountdownLeft = countdownUntil
    ? Math.max(0, Math.ceil((countdownUntil - countdownNow) / 1000))
    : 0;

  return (
    <section className="room-panel">
      {lobbyCountdownLeft > 0 && (
        <div className="countdown-overlay" role="status" aria-live="assertive">
          <div className="countdown-card">
            <div className="eyebrow">GET READY</div>
            <div className="countdown-number">{lobbyCountdownLeft}</div>
            <p>Shuffling cards and starting the game…</p>
          </div>
        </div>
      )}
      <div className="room-panel-heading">
        <div>
          <div className="eyebrow">
            {room.gameSection === "TABOO" ? "TABOO ROOM" : "THE MESSAGE ROOM"}
          </div>
          <h1>
            Room <span>{room.code}</span>
          </h1>
        </div>
        <button
          type="button"
          className="button button-outline"
          onClick={() => void copyInvite()}
        >
          {copied ? "Invite copied" : "Copy invite"}
        </button>
      </div>
      <div className="room-presence">
        <span className="live-dot" /> {active.length} / {room.maxPlayers}{" "}
        players · {effectiveTurns} turns · {turnSeconds}s each ·{" "}
        {room.status === "locked"
          ? "Room locked"
          : room.status === "lobby"
            ? "Waiting in lobby"
            : "Game in progress"}
      </div>
      {room.isHost && ["lobby", "locked"].includes(room.status) && (
        <div className="lobby-settings-bar">
          <label>
            TOTAL TURNS
            <select
              aria-label="Total turns"
              value={String(configuredTurns)}
              disabled={working}
              onChange={(event) =>
                void action({
                  action: "update_settings",
                  totalTurns: Number(event.target.value),
                })
              }
            >
              <option value="0">
                Auto ({computeTotalTurns(active.length, 0)} turns for{" "}
                {active.length} {active.length === 1 ? "player" : "players"})
              </option>
              <option value="2">2 turns (1 each)</option>
              <option value="4">4 turns (2 each)</option>
              <option value="6">6 turns (3 each)</option>
              <option value="8">8 turns (4 each)</option>
              <option value="10">10 turns (5 each)</option>
              <option value="12">12 turns (6 each)</option>
              <option value="16">16 turns (8 each)</option>
              <option value="20">20 turns (10 each)</option>
            </select>
          </label>
          <label>
            TURN LENGTH
            <select
              aria-label="Turn length"
              value={String(turnSeconds)}
              disabled={working}
              onChange={(event) =>
                void action({
                  action: "update_settings",
                  turnSeconds: Number(event.target.value),
                })
              }
            >
              <option value="30">30 seconds</option>
              <option value="45">45 seconds</option>
              <option value="60">60 seconds</option>
              <option value="90">90 seconds</option>
              <option value="120">2 minutes</option>
            </select>
          </label>
        </div>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="room-player-grid">
        {active.map((player) => (
          <article className="room-player" key={player.id}>
            <span
              className={`player-avatar avatar-${player.avatar}`}
              aria-hidden="true"
            >
              {player.name.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>
                {player.name}
                {player.id === playerId ? " (you)" : ""}
              </strong>
              <small>
                {player.role === "host"
                  ? "Host"
                  : player.ready
                    ? "Ready"
                    : "Not ready"}{" "}
                · {player.teamName ?? "Unassigned"}
              </small>
            </div>
            {room.isHost && player.role !== "host" && (
              <button
                className="player-remove"
                type="button"
                disabled={working}
                onClick={() =>
                  void action({ action: "kick", playerId: player.id })
                }
                aria-label={`Remove ${player.name}`}
              >
                <Icon name="close" />
              </button>
            )}
          </article>
        ))}
      </div>
      {room.isHost && pending.length > 0 && (
        <section className="pending-players">
          <h2>Waiting for approval</h2>
          {pending.map((player) => (
            <div className="pending-player" key={player.id}>
              <span>{player.name}</span>
              <button
                className="button button-dark"
                disabled={working}
                onClick={() =>
                  void action({ action: "approve", playerId: player.id })
                }
              >
                Approve
              </button>
            </div>
          ))}
        </section>
      )}
      <div className="room-actions">
        {!room.isHost && (
          <button
            className="button button-outline"
            disabled={working || room.status !== "lobby"}
            onClick={() => void action({ action: "ready", ready: !me?.ready })}
          >
            {me?.ready ? "Not ready" : "I’m ready"}
          </button>
        )}
        {room.isHost && room.status === "lobby" && (
          <button
            className="button button-outline"
            disabled={working}
            onClick={() => void action({ action: "lock", locked: true })}
          >
            Lock room
          </button>
        )}
        {room.isHost && room.status === "locked" && (
          <button
            className="button button-outline"
            disabled={working}
            onClick={() => void action({ action: "lock", locked: false })}
          >
            Unlock room
          </button>
        )}
        {room.isHost && room.status === "lobby" && (
          <>
            <button
              className="button button-dark"
              disabled={working || active.length < 2 || !everyoneReady}
              onClick={() => void action({ action: "start" })}
            >
              Start game
            </button>
            <p className="room-host-hint">
              {active.length < 2
                ? "At least two players must join before starting."
                : !everyoneReady
                  ? `Waiting for everyone to mark Ready (${readyCount}/${nonHostActive.length} ready).`
                  : `All ${nonHostActive.length} players ready — click Start game to begin.`}
            </p>
          </>
        )}
        {!room.isHost && (
          <button
            className="quiet-action"
            type="button"
            disabled={working}
            onClick={() => void action({ action: "leave" })}
          >
            {pendingAction === "leave" ? (
              <>
                Leaving
                <FancyLoader />
              </>
            ) : (
              "Leave room"
            )}
          </button>
        )}
        {room.isHost && (
          <button
            className="quiet-action"
            type="button"
            disabled={working}
            onClick={() => void action({ action: "end_game" })}
          >
            {pendingAction === "end_game" ? (
              <>
                Ending game
                <FancyLoader />
              </>
            ) : (
              "End game"
            )}
          </button>
        )}
      </div>
      <p className="room-refresh-note">
        Room state refreshes automatically. Keep this page open to stay
        connected.
      </p>
      <ReportControl roomCode={roomCode} />
    </section>
  );
}
