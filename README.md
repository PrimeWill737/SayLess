# SAYLESS

Mobile-first party and knowledge-game platform built with Next.js App Router, TypeScript and SCSS. TABOO and THE MESSAGE share one room and game model.

## Current project status

The repository contains the initial responsive marketing experience, product routes, original 500-card TABOO seed, pure game rules, a Supabase Session Pooler guard and an initial private-content PostgreSQL migration. It is not yet a live multiplayer product: room services, temporary player identity, realtime transport, admin tools, multiplayer integration/E2E coverage and a source-traceable THE MESSAGE question bank remain to be implemented.

## Requirements

- Bun 1.4+
- Node.js 22.9+ only if using a Node-hosted deployment instead of Bun
- Supabase project for live game services

## Local development

```bash
bun install
Copy-Item .env.example .env.local
bun run dev
```

The public pages can run without Supabase configuration. Live room creation and joining are not available until room services and the Supabase project are connected.

## Checks

```bash
bun run typecheck
bun run lint
bun run test
bun run cards:validate
bun run build
bun run test:e2e
```

For Playwright, install Chromium with `bunx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed Chromium-based browser executable.

## Database configuration

`DATABASE_URL` is the only Supabase connection setting. Copy the shared Session Pooler value from Supabase Dashboard → Connect → Session pooler. It must use port 5432; the server database driver requires SSL. Direct database URLs and the transaction pooler (6543) are rejected. Never expose `DATABASE_URL` in a client component. Apply migrations `0001` through `0004` in order. Migration `0003` repairs the `profiles.id` UUID default, and `0004` removes an incompatible `auth.users` foreign key because SAYLESS profiles use app-managed guest identities. Then run `bun run db:seed:taboo` to insert the 500 draft cards. That command writes to the configured database, so verify `.env`/`.env.local` targets the intended project first and verify RLS/database behavior there.

See [implementation plan](docs/IMPLEMENTATION-PLAN.md), [security](docs/SECURITY.md), [content governance](docs/CONTENT-GOVERNANCE.md) and [deployment](docs/DEPLOYMENT.md).
