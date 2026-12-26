# QA report

## Checks run

- `bun run typecheck` — passed (`tsc --noEmit`).
- `bun run lint` — passed with Next.js 16 flat configuration.
- `bun run test` — passed; 1 Vitest file, 13 unit tests.
- `bun run cards:validate` — passed structural checks: 500 unique draft cards across nine categories. It reported 0 published cards; the published-card release gate is not met.
- `bun run format:check` — passed after formatting.
- `bun run build` — passed; all public App Router pages prerendered.
- `bun run test:e2e -- --workers=1` — blocked because browser launch failed before assertions; no Playwright Chromium executable is configured. An earlier successful browser run is not treated as verification of the current edits.
- `bun audit` — blocked because the environment cannot connect to `registry.npmjs.org` for advisory lookup.

TABOO content remains draft until human editorial review. Passing structural checks does not satisfy the published launch gate.

## External checks pending

- Supabase migration and RLS tests require a configured test project and Session Pooler URL.
- Multiplayer E2E and load tests require the room services, test project and target runtime.
- THE MESSAGE public-fact validation requires source citations and human review. Bible text or sermon excerpts require a selected translation and a documented reuse basis before inclusion.
