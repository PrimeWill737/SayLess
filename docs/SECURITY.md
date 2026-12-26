# Security notes

- The `DATABASE_URL` is server-only; the app uses no Supabase API or service-role keys.
- Admin routes require a guest session whose profile was explicitly promoted by a trusted database administrator; guest users cannot self-promote.
- Require the Supabase shared Session Pooler (port 5432); reject direct and transaction pooler URLs.
- Room capacity, host permissions, timers, answers and score deltas are server decisions.
- Tables use deny-by-default RLS and remain inaccessible to browser clients; server routes enforce player/session authorization.
- Do not log source text, answer keys, cookies or tokens.
- Rate-limit room creation, join attempts and score-changing commands.

This is a requirements record, not a claim that the controls are already implemented or audited.
