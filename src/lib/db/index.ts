import "server-only";
import postgres from "postgres";
import { validateDatabaseUrl } from "./connection-policy";

const databaseUrl = process.env.DATABASE_URL;
const globalForDb = globalThis as typeof globalThis & {
  __saylessSql?: ReturnType<typeof postgres>;
};

export const sql = databaseUrl
  ? (globalForDb.__saylessSql ??= postgres(
      (validateDatabaseUrl(databaseUrl), databaseUrl),
      {
        ssl: "require",
        prepare: false,
        max: 1,
        idle_timeout: 3,
        max_lifetime: 60,
        connect_timeout: 10,
        connection: { application_name: "sayless-nextjs" },
      },
    ))
  : null;

const TRANSIENT_DB_CODES = new Set([
  "XX000",
  "53300",
  "57P01",
  "57P02",
  "57P03",
  "ECONNRESET",
  "ETIMEDOUT",
  "CONNECT_TIMEOUT",
]);

function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: string; message?: string; cause?: unknown };
  const code = err.code ?? (err.cause as { code?: string } | undefined)?.code;
  if (code && TRANSIENT_DB_CODES.has(code)) return true;
  const msg = err.message ?? "";
  return (
    msg.includes("EMAXCONNSESSION") ||
    msg.includes("max clients reached") ||
    msg.includes("CONNECT_TIMEOUT") ||
    msg.includes("CONNECTION_ENDED")
  );
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || i === attempts - 1) throw error;
      const delayMs = 80 * 2 ** i + Math.floor(Math.random() * 60);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
