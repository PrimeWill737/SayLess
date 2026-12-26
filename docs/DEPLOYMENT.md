# Deployment

## Required configuration

Copy `.env.example` to `.env.local`. Set only `DATABASE_URL` from Supabase Dashboard → Connect → Session pooler. Keep the shared pooler and port 5432; never add a direct or transaction-pooler connection string. The database driver enforces SSL.

No deployment or remote migration has been performed. Before launch, configure a persistent Bun runtime (or Node.js 22.9+ when deploying under Node), HTTPS, monitoring, backups, quotas, restore procedures and rollback steps. Measure database behavior on the actual target plan.
