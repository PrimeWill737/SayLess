# Architecture

The App Router serves public product pages as Server Components. SCSS in `src/app/styles/global.scss` owns the visual system and responsive layouts. Pure game rules live in `src/features/game-engine`; the original TABOO deck and its validator live in `src/features/taboo`.

PostgreSQL is the durable authority for rooms, memberships, games, turns, events and scores. Database access uses only the server-side Supabase shared Session Pooler through `DATABASE_URL`; there is no browser Supabase client or Supabase API key. App-managed guest sessions store only hashed opaque capabilities. Same-origin SSE carries small events only after a database mutation succeeds; reconnect fetches canonical state. The client must never determine score, answer correctness, host authority or deadline validity.

Private source records, knowledge entities and question records use separate tables. Public game clients should receive only the current role-appropriate question fields. The current source tree does not yet include room APIs, Supabase auth wiring or realtime transport.
