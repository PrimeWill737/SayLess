# SAYLESS implementation plan

## Phase 1 — repository and product foundation

- [x] Read the complete product and build specification.
- [x] Establish the strict TypeScript, Next.js App Router and Sass foundation.
- [x] Build the responsive public experience and core navigation.
- [x] Add 500 structurally validated original TABOO draft cards and a guarded database seed command.
- [x] Implement the initial pure room/game rules with unit coverage.

## Phase 2 — persistence and secure multiplayer

- [x] Add initial Supabase schema, deny-all RLS baseline and Session Pooler-only server database guard.
- [ ] Add anonymous identity, room creation/join, host settings and capacity enforcement.
- [ ] Add server-authoritative game actions, timers, idempotency and realtime recovery.
- [ ] Add results, reports, moderation and rematch.

## Phase 3 — private THE MESSAGE content operations

- [x] Add Knowledge Bank schema, a provider-neutral import contract, hash validation and duplicate-aware dry-run preview.
- [ ] Implement source-specific adapters, importer persistence and admin review tools.
- [x] Set the source boundary to publicly accessible website/app information only; use public sermon metadata and factual references with citations, not an ownership claim.
- [ ] Import actual permitted source content and create reviewed questions.
- [ ] Do not publish generated or source-derived questions without human review.

## Phase 4 — verification and operations

- [ ] Add integration and Playwright coverage for the full launch journeys.
- [ ] Verify all required viewport sizes, keyboard access and no-overflow behavior.
- [ ] Run target-environment 100-player and concurrent-room load tests.
- [ ] Complete security, deployment, recovery and QA records.

## Current external inputs needed

- Shared Session Pooler connection string only; the owner has specified that Supabase is accessed through `DATABASE_URL` rather than the Supabase browser API.
- No separate The Table account/export is required for public-source facts. Any future use of sermon transcript passages, audio or full translations needs separate rights clearance because public availability alone is not redistribution permission.
- Target hosting/runtime and a confirmed non-production Supabase project for integration, migration and load verification.
