export function validateDatabaseUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      "DATABASE_URL must be a valid PostgreSQL URL copied from Supabase Session Pooler settings",
    );
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:")
    throw new Error("DATABASE_URL must use PostgreSQL");
  if (url.port !== "5432" || !url.hostname.endsWith("pooler.supabase.com"))
    throw new Error(
      "DATABASE_URL must use the Supabase shared Session Pooler on port 5432",
    );
  const sslMode = url.searchParams.get("sslmode");
  if (
    sslMode &&
    !["require", "verify-ca", "verify-full"].includes(
      sslMode.toLocaleLowerCase(),
    )
  ) {
    throw new Error("DATABASE_URL must not disable SSL");
  }
  return url;
}
