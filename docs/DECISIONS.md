# Engineering decisions

- The repository was empty, so the implementation starts with the specified Next.js App Router stack.
- Stylesheets use Sass/SCSS as requested; Tailwind is not included because SCSS is the explicit styling preference.
- PostgreSQL access will remain server-only and must reject non-Supabase Session Pooler URLs and port 6543.
- THE MESSAGE source ingestion remains provider-neutral. No source content is fabricated to satisfy a question-count target.
- Public website/app information may be used as a source for original, cited facts and metadata; this is not a claim of ownership or a right to republish complete sermons, audio or translations.
- Game and room behavior must be server-authoritative before it is presented as multiplayer-ready.
