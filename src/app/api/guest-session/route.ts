import { z } from "zod";
import {
  assertSameOrigin,
  getOrCreateGuest,
  setGuestCookie,
} from "@/features/rooms/session";
export const runtime = "nodejs";
const schema = z.object({
  displayName: z.string().trim().min(1).max(24),
  avatarKey: z.enum(["sun", "moon", "leaf", "star"]).default("sun"),
});
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = schema.parse(await request.json());
    const guest = await getOrCreateGuest(input.displayName, input.avatarKey);
    await setGuestCookie(guest.token);
    return Response.json(
      { ok: true, playerId: guest.playerId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        { error: "Enter a nickname with 1 to 24 characters." },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    const databaseError = error as {
      code?: string;
      name?: string;
      message?: string;
      column?: string;
      cause?: unknown;
      errors?: unknown[];
    };
    const cause = databaseError.errors?.[0] ?? databaseError.cause;
    const causeError = cause as
      | {
          code?: string;
          name?: string;
          message?: string;
          column?: string;
        }
      | undefined;
    const code = databaseError.code ?? causeError?.code;
    console.error(
      "Guest session creation failed " +
        JSON.stringify({
          name: databaseError.name ?? "UnknownError",
          code: code ?? "UNKNOWN",
          message: databaseError.message ?? "",
          column: databaseError.column ?? causeError?.column,
          cause: causeError
            ? {
                name: causeError.name,
                code: causeError.code,
                message: causeError.message,
              }
            : undefined,
        }),
    );
    const message =
      databaseError.message === "DATABASE_UNAVAILABLE"
        ? "DATABASE_URL is not available to the server. Restart the dev server after setting it."
        : code === "ECONNREFUSED" ||
            code === "ENOTFOUND" ||
            code === "ETIMEDOUT"
          ? "The app cannot reach the Supabase database. Check the Session Pooler host, project status, and network access, then restart the dev server."
          : code === "28P01"
            ? "Supabase rejected the database credentials. Recheck DATABASE_URL in .env, then restart the dev server."
            : code === "3D000"
              ? "The configured PostgreSQL database was not found. Check the database name in DATABASE_URL."
              : code === "42P01"
                ? "The SAYLESS database tables are missing. Apply the Supabase migrations, then retry."
                : code === "42703"
                  ? "The SAYLESS database schema is missing a required column. Rerun the current migrations, then retry."
                  : code === "23502"
                    ? `The database requires a profile field the app did not supply${(databaseError.column ?? causeError?.column) ? ` (${databaseError.column ?? causeError?.column})` : ""}. Apply the current migrations or check the profile table schema.`
                    : code === "42501"
                      ? "The database role cannot write SAYLESS profiles. Check the Session Pooler credentials and grants."
                      : `Could not create a guest session (database error ${code ?? "unknown"}). Check the dev server terminal.`;
    return Response.json({ error: message }, { status: 503 });
  }
}
