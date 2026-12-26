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
        max: 15,
        idle_timeout: 20,
        connect_timeout: 10,
        connection: { application_name: "sayless-nextjs" },
      },
    ))
  : null;
