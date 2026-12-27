import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";

const COOKIE_NAME = "sayless_guest";
const SESSION_DAYS = 30;
const AVATAR_KEYS = ["sun", "moon", "leaf", "star", "wave", "bolt"] as const;

export type GuestIdentity = {
  playerId: string;
  displayName: string;
  avatarKey: string;
};

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function automaticAvatarKey(playerId: string) {
  const numericId = Number.parseInt(playerId.replaceAll("-", "").slice(-8), 16);
  return AVATAR_KEYS[numericId % AVATAR_KEYS.length];
}

export async function getOrCreateGuest(displayName: string) {
  if (!sql) throw new Error("DATABASE_UNAVAILABLE");
  const store = await cookies();
  const currentToken = store.get(COOKIE_NAME)?.value;

  if (currentToken && /^[A-Za-z0-9_-]{40,60}$/.test(currentToken)) {
    const [existing] = await sql<GuestIdentity[]>`
      select p.id as "playerId", p.display_name as "displayName", p.avatar_key as "avatarKey"
      from public.guest_sessions s join public.profiles p on p.id = s.player_id
      where s.token_hash = ${digest(currentToken)} and s.revoked_at is null and s.expires_at > now()
      limit 1
    `;
    if (existing) {
      const avatarKey = automaticAvatarKey(existing.playerId);
      if (existing.displayName !== displayName || existing.avatarKey !== avatarKey) {
        await sql`update public.profiles set display_name = ${displayName}, avatar_key = ${avatarKey}, updated_at = now() where id = ${existing.playerId}`;
        return { ...existing, displayName, avatarKey, token: currentToken };
      }
      return { ...existing, token: currentToken };
    }
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = digest(token);
  const playerId = randomUUID();
  const avatarKey = automaticAvatarKey(playerId);
  const [created] = await sql<{ id: string }[]>`
    with profile as (
      insert into public.profiles (id, display_name, avatar_key)
      values (${playerId}, ${displayName}, ${avatarKey})
      returning id
    ),
    sess as (
      insert into public.guest_sessions (player_id, token_hash, expires_at)
      select id, ${tokenHash}, now() + ${SESSION_DAYS} * interval '1 day'
      from profile
    )
    select id from profile
  `;
  return { playerId: created.id, displayName, avatarKey, token };
}

export async function getCurrentGuest(): Promise<GuestIdentity | null> {
  if (!sql) return null;
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const [guest] = await sql<GuestIdentity[]>`
    select p.id as "playerId", p.display_name as "displayName", p.avatar_key as "avatarKey"
    from public.guest_sessions s join public.profiles p on p.id = s.player_id
    where s.token_hash = ${digest(token)} and s.revoked_at is null and s.expires_at > now()
    limit 1
  `;
  return guest ?? null;
}

export async function setGuestCookie(token: string) {
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) throw new Error("INVALID_ORIGIN");
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error("INVALID_ORIGIN");
  }
  if (parsed.host !== host) throw new Error("INVALID_ORIGIN");
}
