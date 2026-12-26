export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 100;
export const MIN_GAME_TURNS = 2;
export const MAX_GAME_TURNS = 50;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function computeTotalTurns(
  playerCount: number,
  configuredTurns?: number | null,
): number {
  if (
    typeof configuredTurns === "number" &&
    Number.isInteger(configuredTurns) &&
    configuredTurns >= MIN_GAME_TURNS &&
    configuredTurns <= MAX_GAME_TURNS
  ) {
    return configuredTurns % 2 === 0
      ? configuredTurns
      : Math.min(MAX_GAME_TURNS, configuredTurns + 1);
  }
  const safePlayers = Number.isInteger(playerCount) ? playerCount : 0;
  const rounded = safePlayers % 2 === 0 ? safePlayers : safePlayers + 1;
  return Math.min(MAX_GAME_TURNS, Math.max(4, rounded));
}

export function pickNextTurnPlayerIndex(
  currentRound: number,
  teamPlayerCount: number,
): number {
  if (!Number.isInteger(teamPlayerCount) || teamPlayerCount < 1) {
    throw new RangeError("Team must have at least one active player");
  }
  return Math.floor(Math.max(0, currentRound) / 2) % teamPlayerCount;
}

export function generateRoomCode(
  random: () => number = Math.random,
  length = 6,
): string {
  if (!Number.isInteger(length) || length < 4 || length > 8)
    throw new RangeError("Room code length must be 4–8 characters");
  return Array.from(
    { length },
    () => ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)],
  ).join("");
}

export async function generateUniqueRoomCode(
  exists: (code: string) => Promise<boolean>,
  options: { random?: () => number; length?: number; attempts?: number } = {},
): Promise<string> {
  const attempts = options.attempts ?? 8;
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > 32)
    throw new RangeError("Collision attempts must be between one and 32");
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const code = generateRoomCode(options.random, options.length);
    if (!(await exists(code))) return code;
  }
  throw new Error(
    "Unable to allocate a unique room code after collision retries",
  );
}

export function validatePlayerCount(count: number): void {
  if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS)
    throw new RangeError(
      `A room needs between ${MIN_PLAYERS} and ${MAX_PLAYERS} players`,
    );
}

export function normalizeRoomCode(code: string): string {
  return code
    .trim()
    .toLocaleUpperCase()
    .replaceAll(/[^A-Z0-9]/g, "");
}

export function canJoinRoom(input: {
  count: number;
  maxPlayers: number;
  status: "open" | "locked" | "ended";
  policy: "open" | "approval" | "locked";
}): { allowed: boolean; reason?: "full" | "locked" | "approval" | "ended" } {
  if (input.status === "ended") return { allowed: false, reason: "ended" };
  if (input.status === "locked" || input.policy === "locked")
    return { allowed: false, reason: "locked" };
  if (input.count >= Math.min(MAX_PLAYERS, input.maxPlayers))
    return { allowed: false, reason: "full" };
  if (input.policy === "approval")
    return { allowed: false, reason: "approval" };
  return { allowed: true };
}

export function balanceTeams<T>(
  players: readonly T[],
  teamCount: number,
): T[][] {
  if (
    !Number.isInteger(teamCount) ||
    teamCount < 2 ||
    teamCount > Math.max(2, players.length)
  )
    throw new RangeError(
      "Team count must be at least two and no greater than player count",
    );
  const teams = Array.from({ length: teamCount }, () => [] as T[]);
  players.forEach((player, index) => teams[index % teamCount].push(player));
  return teams;
}

export function scoreTabooAction(
  action: "correct" | "skip" | "forbidden",
  penaltyEnabled = false,
): number {
  if (action === "correct") return 1;
  if (action === "forbidden" && penaltyEnabled) return -1;
  return 0;
}

export function normalizeAnswer(answer: string): string {
  return answer
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .replaceAll(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .replaceAll(/\s+/g, " ");
}

export function matchesAcceptedAnswer(
  answer: string,
  accepted: readonly string[],
): boolean {
  const normalized = normalizeAnswer(answer);
  return (
    normalized.length > 0 &&
    accepted.some((value) => normalizeAnswer(value) === normalized)
  );
}

export function sermonCluePoints(clueNumber: number): number {
  const points: Readonly<Record<number, number>> = {
    1: 40,
    2: 30,
    3: 20,
    4: 10,
  };
  const result = points[clueNumber];
  if (result === undefined)
    throw new RangeError("Clue number must be between one and four");
  return result;
}

export function isTurnExpired(endsAt: Date, now: Date): boolean {
  return now.getTime() >= endsAt.getTime();
}
