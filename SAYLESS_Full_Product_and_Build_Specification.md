# SAYLESS — Product Requirements, Technical Architecture & Autonomous Build Specification

**Version:** 2.0  
**Status:** Revised implementation baseline — private Knowledge Bank and public-source factual use  
**Product:** SAYLESS (working name)  
**Primary stack:** TypeScript, Next.js App Router, Supabase PostgreSQL, Bun, SCSS  
**Database connectivity rule:** `DATABASE_URL` must use the Supabase **shared Session Pooler only**. Never configure a direct database URL or transaction-pooler URL.

---

## 1. Executive summary

SAYLESS is a browser-first, mobile-first multiplayer party and knowledge-game platform. It begins with two experiences:

1. **TABOO** — classic forbidden-word team guessing, with at least 500 original, quality-controlled cards at launch.
2. **THE MESSAGE** — respectful, educational, multiplayer games based on Bible knowledge and properly sourced William Branham sermon material, subject to content rights and permissions.

Players do not need to create conventional accounts. A host creates a room and shares a short code or invitation URL. Guests enter a nickname and choose an avatar. A room supports a minimum of 2 and a maximum of 100 participants. Players can be assigned to teams, play in rounds, see live scores, react, reconnect and rematch.

The platform should feel like a polished commercial game product rather than a basic quiz website. TABOO should be playful and energetic. THE MESSAGE should be clear, respectful and learning-oriented. Both experiences share the same room, player, invitation, realtime, moderation, scoring and analytics infrastructure.

The implementation must be complete, tested, responsive across phone/tablet/desktop sizes, accessible, secure and documented. The coding agent must not stop after generating a visual prototype.

## 2. Product vision and principles

### 2.1 Vision
Make it effortless for friends, families, youth groups and church communities to start a live game together: open a link, enter a nickname, join a room and play.

### 2.2 Product principles
- **No mandatory registration:** no email/password gate for ordinary play.
- **Fast entry:** target a first-time player journey of under 30 seconds on a normal connection.
- **Room-first:** all multiplayer experiences happen inside shareable rooms.
- **Mobile-first:** gameplay must be excellent on narrow phone screens, not merely shrink desktop UI.
- **Server-authoritative:** clients never decide final scores, timers, answers or turn ownership.
- **Content provenance:** every sermon-based question has a traceable, permitted source and review status.
- **Respectful faith experience:** THE MESSAGE is educational and fellowship-oriented, never mocking sacred material.
- **Reliable recovery:** reconnecting players can restore their room state where their session token remains available.
- **Extensible:** future games can use the same game-session contract and room engine.

## 3. Scope

### 3.1 Launch scope — required
- Public landing page with two clearly differentiated game sections.
- Create room, join by code, join by invitation link.
- Anonymous player identity: nickname, avatar, session token.
- 2–100 participants per room.
- Host controls, room privacy, approval/lock options.
- Team creation, automatic/manual assignment, team balancing.
- TABOO with at least 500 unique cards.
- THE MESSAGE with initial playable modes:
  - Complete the Quote
  - Guess the Sermon
  - Message Taboo
  - Who Said It?
  - Scripture Challenge
  - Sermon Battles (multi-round preset combining modes)
- Live scores, round/turn state, countdowns, reactions, reconnect handling.
- End-of-game results, MVP awards and rematch.
- Admin content management for TABOO cards and the private THE MESSAGE Knowledge Bank, including public metadata/factual-reference imports, question review, versioning and publishing.
- Responsive UI and accessibility basics.
- Automated tests, build checks, security review and setup documentation.

### 3.2 Post-launch / optional
- Public room discovery and matchmaking.
- Community-created and shareable decks with moderation.
- Tournament brackets and scheduled church challenges.
- Additional languages and translated content.
- Persistent player profiles (opt-in, not required for casual play).
- PWA installability and push notifications.
- Additional games: Who Am I?, Charades, 20 Questions, Would You Rather, Truth or Dare and general trivia.

### 3.3 Explicit non-goals for first release
- Mandatory user registration.
- Native iOS/Android apps.
- Voice/video calling.
- User-to-user private messaging.
- Public global ranking that requires persistent identity.
- Bypassing access controls or reverse-engineering private interfaces. Public-source use must follow the boundaries described in Section 6.5.
- Automatically publishing unreviewed AI-generated sermon questions.

## 4. Information architecture and routes

Suggested Next.js App Router structure:

```text
/
  /taboo
  /message
  /create
  /join
  /room/[roomCode]
  /room/[roomCode]/play
  /room/[roomCode]/results
  /privacy
  /terms
  /rules
  /admin
  /admin/cards
  /admin/message-content
  /admin/reports
  /admin/rooms
```

The room URL must be shareable and deep-linkable. Joining a room must still require the guest to choose a nickname and accept the rules. Do not expose private room state or answers in URL parameters.

### 4.1 Landing page
- Clear SAYLESS brand and concise explanation.
- Two large game-section cards: TABOO and THE MESSAGE.
- Primary actions: Create a room / Join with code.
- Explain “No account required”.
- Show how it works in three steps.
- Avoid excessive animation, clutter and huge hero sections that delay the main action.

### 4.2 Room lobby
- Room name/code and copy/share actions.
- Participant count `n / 100`.
- Host badge and player presence.
- Team columns and unassigned players.
- Nickname/avatar editing before game starts.
- Ready status.
- Host settings: game mode, deck/category, round count, turn duration, target score, team assignment, room privacy, approval required, lock room, kick player, transfer host.
- Host can start only when minimum player count and mode-specific requirements are met.
- At least 2 participants. Enforce maximum 100 on the server, not just UI.

### 4.3 Gameplay screen
- Strong visual hierarchy and very large readable text.
- Current round, team, active describer/player, timer and score.
- Main card/question area.
- Obvious actions: Correct, Skip, Report/Flag (where relevant), End Turn (host-controlled rules).
- Reactions are optional and must not obstruct controls.
- Clear pause/disconnect/round-complete states.
- No hidden or forbidden answer data sent to players who should not see it.

### 4.4 Results screen
- Winning team and final score.
- Round-by-round summary.
- MVP/awards: Best Describer, Fastest Guesser, Most Correct, Most Skipped (only if measured accurately).
- For THE MESSAGE, reveal source references and explanations after the answer.
- Rematch with same room/teams/settings; allow host to change settings.
- Return to lobby.

## 5. TABOO specification

### 5.1 Rules
A player from the active team describes the target word without saying the target or any forbidden word. Teammates guess. The team earns points for correct answers. A forbidden-word violation follows the room's selected rules (default: card is forfeited and/or opposing team receives a penalty). Skips are limited/configurable.

### 5.2 Launch card bank
Create **at least 500 unique, original cards**. Each card includes:
- `target_word`
- `forbidden_words` (default 5; minimum 3, maximum 7 configurable)
- `category`
- `difficulty` (`easy`, `medium`, `hard`, `expert`)
- optional locale/language
- source/provenance or internal editorial note
- status (`draft`, `reviewed`, `published`, `archived`)
- tags
- created/updated timestamps

Suggested 500-card distribution:
| Category | Cards |
|---|---:|
| Everyday life | 80 |
| Entertainment | 70 |
| Relationships | 50 |
| Food and culture | 50 |
| Sports | 50 |
| Education and science | 50 |
| Technology | 50 |
| Places and travel | 50 |
| Religion and general knowledge | 50 |
| **Total** | **500** |

The seed data must actually contain 500 distinct cards, not placeholders or repeated filler. Add validation that checks duplicates, empty fields, forbidden-word count, category coverage and minimum published count. Include Nigerian/West African cultural familiarity where suitable, without making the entire deck geographically narrow.

### 5.3 Modes
- Classic: standard timer, correct, skip and forbidden-word handling.
- Speed Round: shorter turns and optional streak bonus.
- Act It Out: no speaking; mark as an optional mode because it depends on players enforcing the rule physically.
- Chaos Mode: optional modifiers such as no hand gestures, accent challenge or shortened timer. Modifiers must be configurable and never impair accessibility.
- Naija Mode: Nigerian slang, food, music, football, Nollywood, places and everyday expressions. Review for regional clarity.
- Custom Deck: host selects an approved custom deck. User-created decks should be moderated before public sharing.

### 5.4 Scoring defaults
- Correct guess: +1 team point.
- Skip: 0 points; configurable skip limit.
- Forbidden word: card forfeited; optional -1 penalty, disabled by default.
- Round winner: highest score after configured turns.
- All scoring must be performed and persisted server-side.
- Never trust a client-supplied score or answer result.

## 6. THE MESSAGE specification

### 6.1 Purpose and tone
THE MESSAGE is a sermon- and Scripture-based knowledge game. It should help players recall, identify and learn from Bible passages and sermon material. Its tone should be respectful, thoughtful and competitive without trivialising sacred content.

The Table by Voice of God Recordings is a sermon-library application associated with William Branham's sermons. It offers sermon text/audio and search-oriented study features. SAYLESS should be a separate companion game experience, not a clone of The Table and not a replacement sermon library.

**Public-source use statement:** The project owner authorizes SAYLESS to use information that is publicly accessible on the official website or app. This is an instruction to use public information, not a claim that the owner or SAYLESS owns the sermon material or has blanket rights to reproduce it. The initial source scope is public facts and metadata, such as sermon number, title, date, location, duration and public references. Create original prompts and clues and cite each source.

The public VGR Message Audio listing exposes sermon records and links to downloads, and the Table support page links to Table Web. Public availability does not by itself grant redistribution rights. VGR's published Missionary Policy describes The Table material as copyright-protected and restricts copying and redistribution. Therefore do not bulk-copy, store or expose full sermon transcripts, audio or translations in SAYLESS. Use short exact excerpts only if the rights holder's terms or separate permission clearly permits the particular use. Sources: [VGR Message Audio](https://branham.org/en/messageaudio), [The Table support](https://support.branham.org/en/thetableapp), [The Message material](https://themessage.com/en/material), and [VGR Missionary Policy](https://branham.org/articles/MissionaryPolicy).

Use ordinary public pages without signing in. Do not bypass authentication, CAPTCHA, rate limits, access controls, paywalls or technical restrictions. Do not reverse-engineer undocumented private APIs. Record each public source URL, access date, retrieval method, factual locator and content fingerprint. Keep source text out of the Knowledge Bank unless a separate rights basis is documented.

### 6.2 Game modes

#### A. Complete the Quote
Display an approved short quotation or Bible verse with one or more blanks. Players select or type the missing word.
- Multiple choice and typed-answer variants.
- Normalise case and punctuation for typed answers.
- Accept approved alternate spellings/variants.
- Reveal the correct answer and source after the round.
- Do not generate a question unless its answer is verified against the stored source.

#### B. Guess the Sermon
Present progressive clues about a sermon: year/date, sermon number, location, topic, Bible reference or editor-approved subject clues.
- Earlier clue = more points.
- Suggested scoring: clue 1 = 40, clue 2 = 30, clue 3 = 20, clue 4 = 10.
- Do not leak the sermon title in client payload before answer reveal.
- Ensure clues are factual and independently verified.

#### C. Message Taboo
A target concept/term is shown to the describer; forbidden words are displayed below it. Teammates guess the target.
- Example topics: redemption, predestination, justification, sanctification, the Bride, the New Birth, the Holy Spirit, the Seven Church Ages, the New Jerusalem.
- Cards must be reviewed for doctrinal/contextual accuracy.
- Do not create misleading definitions or imply that a short card replaces full study.

#### D. Who Said It?
Show an approved short excerpt or a carefully labelled paraphrase. Players identify the sermon/source, Bible passage or topic.
- Distinguish exact quotations from paraphrases.
- Exact quotations require appropriate permissions and source attribution.
- Keep quotation length within rights-holder permissions.

#### E. Scripture Challenge
Question types:
- Complete a Bible verse.
- Identify a Bible character.
- Match a sermon with a Bible reference.
- Identify book/chapter.
- Arrange biblical events in order.
- Identify a passage from a verified clue.
- Distinguish Bible text from sermon commentary.
Use a declared Bible translation and record translation/version for every verse. Do not mix translations without labelling them.

#### F. Sermon Battles
A host-configurable multi-round match combining the modes above. Suggested default:
| Round | Mode | Points |
|---|---|---:|
| 1 | Complete the Quote | 20 |
| 2 | Guess the Sermon | 40 |
| 3 | Message Taboo | 30 |
| 4 | Who Said It? | 20 |
| 5 | Scripture Challenge | 50 |
The host may change round order, count, difficulty and categories. Avoid forcing a mode if there are not enough verified questions.

### 6.3 THE MESSAGE content schema
Every question should store:
- question type/mode
- prompt and optional choices
- canonical answer
- accepted alternatives
- explanation/learning note
- difficulty
- category/topic tags
- language/locale
- sermon title and sermon number (when applicable)
- sermon date/location (when applicable)
- Bible book/chapter/verse and translation (when applicable)
- source reference (URL or internal citation identifier)
- paragraph/page/timestamp reference where available and permitted
- rights/permission status
- editorial review status and reviewer
- created/updated timestamps

Content status lifecycle: `draft -> needs_review -> approved -> published -> archived`. Only approved/published content can enter public games. Admin must be able to disable a question immediately.

### 6.4 Content pipeline
1. Read only public website/app information within the owner-stated public-use scope.
2. Import public sermon metadata and factual references; do not ingest full sermon transcripts, audio or translations under the public-use instruction alone.
3. Preserve public source URLs, sermon identifiers, factual locators where available, access dates and content fingerprints.
4. Generate draft questions using deterministic templates or AI assistance across every supported mode.
5. Attach exact source references to every draft.
6. Run automated quality checks for duplicates, unsupported answers, ambiguous wording, answer leakage and mode suitability.
7. A qualified human reviewer verifies question, answer, context, quotation fidelity and attribution.
8. Publish approved questions to private live game pools.
9. Collect player reports and retire inaccurate or disputed questions.
10. Maintain version history, import logs, reviewer decisions and audit history.

AI may assist cleanup of public metadata, drafting original questions, categorising, paraphrasing factual information and suggesting distractors. AI must not autonomously publish doctrinal claims or unverified quotations. Do not let a model invent a quotation, sermon number, date, location, paragraph number or Scripture reference. A question must be traceable to public source information actually recorded in the Knowledge Bank. Exact quotations require a separate rights basis.

### 6.5 Private Knowledge Bank — hidden content engine

The Knowledge Bank is a **private internal subsystem**, not a public feature or a second sermon-library product. Players must never be able to browse, search, query, download or enumerate its records. Players only receive the minimum game payload required for the current question or round. The public interface must not contain a Knowledge Bank route, public search box, archive browser, source explorer or bulk question endpoint.

#### 6.5.1 Separation of concerns

Keep these concepts separate:
- **Source material:** public sermon facts/metadata, Bible references and supporting citations. Copied sermon text or verse text requires a documented reuse basis.
- **Knowledge records:** structured concepts, topics, people, events, Scripture references and relationships extracted or curated from sources.
- **Game questions:** original, game-ready prompts, clues, answer keys, distractors and explanations.
- **Published game payload:** the narrow, mode-specific subset the server deliberately reveals to a player at a particular point in a game.

A source passage is not automatically a question. One source passage may support multiple original questions and modes, but each question must have its own review record and source links.

#### 6.5.2 Private content collections

The initial Knowledge Bank should contain:
1. **Sermon source index:** public sermon metadata, identity, factual locators and import provenance; no copied full sermon text under the current scope.
2. **Scripture reference bank:** Bible book/chapter/verse references and the translation/version actually used.
3. **Message topics:** reviewed subjects such as redemption, faith, healing, the New Birth, the Bride, the Church Ages and other owner-approved topics.
4. **Biblical people and places:** characters, locations, relationships and source-backed facts.
5. **Historical and contextual knowledge:** verified timelines, events and background relevant to a question.
6. **Concept records:** concise, reviewed explanations and relationships between concepts.
7. **Game question bank:** questions, answers, alternatives, clues, options, difficulty, mode, source links and review status.

The owner should decide the doctrinal scope and preferred Bible translation before the production seed is approved. The system must support additional collections without redesign.

#### 6.5.3 Proposed database model

Create dedicated, normalised tables (names may be adapted while preserving the relationships):
- `knowledge_sources`: source type, source title, source identifier, source URL or internal locator, permission scope, permission reference, source version, language, import status.
- `source_import_batches`: source, import method, operator, started/finished timestamps, batch status, item counts, error report, content fingerprint/checksum.
- `sermon_documents`: source ID, sermon identifier, public title, date/location/duration where present, language, public source URL, version, metadata checksum, imported_at.
- `sermon_segments`: sermon document ID, public locator, sequence and checksum; do not store transcript text under the public-use scope.
- `scripture_passages`: book, chapter, verse range, translation/version and canonical reference; store verse text only when a separate reuse basis is documented.
- `knowledge_topics`: name, slug, description, parent topic, review status.
- `knowledge_entities`: entity type (person/place/event/concept), canonical name, description, review status.
- `knowledge_relationships`: from/to entity or topic, relationship type, source link, reviewer and confidence/status.
- `message_questions`: mode, prompt, canonical answer, accepted answers, choices, clues, explanation, difficulty, locale, status, version, active flag, review status.
- `question_sources`: question ID, source/segment/Scripture reference, exact locator, relationship (supports/quotes/paraphrases/context), permission scope.
- `content_reviews`: record type/ID, reviewer, decision, notes, reviewed version, timestamp.
- `question_usage`: question ID, game ID, room ID, served_at, outcome and reuse-control metadata.
- `knowledge_change_log`: actor, operation, record type/ID, before/after versions, reason and timestamp.

Store public source URLs, factual metadata and checksums. Do not import source files or full transcript bodies into storage under the public-use scope. If separate rights are documented later, any permitted source files must remain in private storage with source, rights and checksum metadata.

#### 6.5.4 Import and acquisition methods

Codex, Cursor or another coding agent may build the ingestion tooling, but the agent must use ordinary public access and limit imports to factual metadata unless a separate rights basis is documented. Implement the following adapters in this priority order:

**A. Public website sermon catalogue — initial route**
- Use the public VGR Message Audio listing and other ordinary public pages to collect metadata such as sermon identifier, title, date, location and duration.
- Parse only information displayed through public pages; do not call undocumented endpoints or copy linked transcript/audio files into SAYLESS.
- Store public URL, access date, factual locator and a checksum for the imported metadata.

**B. Public website/app reference pages**
- Use public support pages and public informational pages for source context and attribution.
- Use ordinary public access, respect rate limits and published source terms, and keep citations with each fact.
- A public download link does not make its transcript/audio/translation reusable in SAYLESS.

**C. Public Table Web/support surfaces**
- Use only pages available without signing in.
- Do not automate private app screens, inspect internal APIs, or access user-only libraries or saved notes.
- Do not treat the app's public availability as permission to copy its searchable sermon corpus.

**Known official starting points (verify the current access route with the owner):**
- [VGR The Table overview and platform links](https://branham.org/MobileApps) — identifies The Table versions, including Table Web, desktop and mobile options, and describes the sermon text/search capabilities.
- [The Table support hub](https://support.branham.org/en/thetableapp) — official help material for supported app workflows and platform-specific instructions.
- [The Table iOS guide](https://support.branham.org/en/thetableapp/ios/3102021_AboutTheiOSTableApp) and [Windows guide](https://support.branham.org/en/thetableapp/windows/10192021_AboutTheTableWindowsApp) — examples of official documentation describing sermon text, search and update behaviour.
- [The Table on Google Play](https://play.google.com/store/apps/details?id=org.branham.table.app) — official publisher listing and app distribution route.

These are current public starting points, not a guarantee of a machine-readable public feed. The public VGR Message Audio listing describes its catalogue and shows sermon metadata. Treat counts as descriptive page content, not fixed import targets. Discover records through normal public navigation and do not hard-code an expected count.

**D. Owner-supplied metadata files**
- A private admin import may accept a metadata-only CSV/JSON file supplied by the owner.
- Include dry-run, preview, validation, duplicate detection, error report and rollback.
- Do not accept full transcript/audio/translation files under the public-use scope. Never publish imported material automatically.

Do not make the system dependent on one brittle source adapter. Use a common importer interface so the source can change without changing the question-generation or game engine.

#### 6.5.5 Importer interface and operations

Implement a provider-neutral interface such as:
```ts
type SourceImportRequest = {
  sourceId: string;
  scope: string[];
  since?: string;
  dryRun: boolean;
};

type ImportedSourceItem = {
  externalId: string;
  title?: string;
  body: string;
  language?: string;
  locator?: string;
  sourceUrl?: string;
  contentHash: string;
};

interface KnowledgeSourceAdapter {
  validateAccess(): Promise<{ ok: boolean; message?: string }>;
  listChangedItems(request: SourceImportRequest): AsyncIterable<ImportedSourceItem>;
  fetchItem(externalId: string): Promise<ImportedSourceItem>;
}
```
This is a conceptual contract. Replace it with concrete Zod schemas, typed errors, pagination and retry policies. Never put credentials in `SourceImportRequest`.

Provide operations:
- `validate-source`
- `preview-import`
- `import-source --dry-run`
- `import-source`
- `generate-question-drafts`
- `validate-question-bank`
- `publish-approved-questions`
- `sync-source-changes`

Every import must be idempotent. Use source identifiers plus content hashes to avoid duplicate imports. Changed source content creates a new version and marks dependent questions for review; it must not silently overwrite already published question answers.

#### 6.5.6 Question generation targets and distribution

Initial launch target: **at least 1,000 reviewed and published THE MESSAGE questions across all modes**, not 1,000 AI drafts. The following is a planning allocation and may be adjusted after content review:

| Mode | Initial published target |
|---|---:|
| Complete the Quote | 200 |
| Guess the Sermon | 200 |
| Message Taboo | 200 |
| Who Said It? | 150 |
| Scripture Challenge | 150 |
| Sermon Battles | 100 |
| **Total** | **1,000** |

A Sermon Battles round may draw from the other mode pools; its 100 target should represent curated battle-ready question sets or round configurations, not duplicate questions counted twice. Track both unique question count and mode eligibility. The target is a release gate; do not claim it is met until the database contains at least 1,000 unique, approved, source-linked records that pass validation.

Question-generation strategy:
- Generate multiple question forms from a verified passage only where the passage supports them.
- Avoid shallow paraphrase duplicates.
- Ensure each mode has enough variety and difficulty.
- Do not over-represent one sermon or topic.
- Use balanced category coverage and a configurable per-source cap.
- Include Scripture questions only with a declared translation and verified reference.
- Ensure distractors are plausible but not misleading.
- Record generation model/tool and prompt version for audit, but do not treat AI output as verified.

#### 6.5.7 Privacy and server-only access

- Knowledge Bank tables must not be exposed through the public Supabase Data API.
- Enable RLS and deny public/anonymous table access by default.
- Use server-only database access for imports, question selection and admin operations.
- Admin routes require server-verified role/allowlist checks.
- Do not send whole question banks, source documents, hidden answers or future questions to clients.
- Return only the current question payload and only fields appropriate to that player's role.
- Keep answer keys server-side until the reveal phase.
- Add automated tests proving anonymous users cannot read or mutate Knowledge Bank tables through REST, RPC, Realtime or guessed identifiers.
- Keep private source files in a non-public storage bucket; signed URLs, if needed for authorised admins, must be short-lived and server-issued.
- Avoid logging full source text or answer keys.

#### 6.5.8 Internal admin experience

The Knowledge Bank management tools are private admin utilities, not public search:
- Import batches and source health.
- Import preview and errors.
- Draft generation queue.
- Review/approval queue.
- Question bank counts by mode, category, source and difficulty.
- Duplicate/near-duplicate detection.
- Source-to-question traceability.
- Version comparison and questions affected by source changes.
- Bulk approve only after reviewer selection and validation.
- Export approved question data for backup/migration, subject to permission scope.
- Emergency disable/retire controls.

An internal admin may search or filter records for editorial work. This does **not** create a public Knowledge Bank search feature. Keep admin access separately authenticated and audited.

#### 6.5.9 Scheduled updates

Support manual public metadata imports first, then scheduled checks once a stable public source is available:
- Daily/weekly source change check where the source supports it and permission allows it.
- Import changed content into staging only.
- Generate draft questions for new/changed material.
- Human review before publication.
- Notify admins of source changes, import failures and review backlog.
- Never auto-publish new or changed questions.
- Preserve old versions and retain the ability to roll back.

If no reliable public listing method exists, use a manual metadata review cadence. Do not claim automatic updates are possible until the source provides a stable public retrieval method.

### 7.1 Room rules
- Minimum participants: 2.
- Maximum participants: 100, hard-enforced in server transaction.
- Room code: short, random, case-insensitive, collision-checked, non-sequential.
- Invite URL: canonical URL containing the room code, no secret admin token.
- Room visibility: private by default; optional public discovery later.
- Join policy: open, approval-required or locked.
- Host can kick, lock/unlock, transfer host, start, pause and end.
- If host disconnects, preserve room and use a deterministic host-transfer policy after a grace period.
- Empty/inactive rooms expire after configurable TTL.
- Spectators can be supported, but count toward the 100-player hard cap unless product owner explicitly decides otherwise.

### 7.2 Identity without conventional accounts
Use an app-managed temporary guest identity, with nickname/avatar stored in the application profile. No email or password is required. Generate an opaque random room/session capability server-side, store only its hash, and return it in a secure, HTTP-only, same-site cookie. Validate the hash against `guest_sessions` on every server mutation. Explain that identity may not survive clearing browser data, signing out or switching devices.

Recommended flow:
1. Guest opens site.
2. Guest chooses nickname and avatar.
3. Server validates nickname and creates/joins room membership.
4. Server issues a guest-session capability and persists only its hash.
5. On reconnect, restore membership if the cookie token remains valid.
6. If identity is lost, user may rejoin as a new participant; do not pretend their old identity can always be recovered.

Rate-limit guest-session and room creation. Enable CAPTCHA or equivalent abuse controls if public abuse appears. The application uses only the server-side `DATABASE_URL`; it does not use Supabase Auth or the browser Data API.

### 7.3 Realtime design
Use same-origin server-sent events for low-latency room updates and periodic canonical snapshot fetches for recovery. PostgreSQL remains the durable authority for presence timestamps, game events and score ledger. No Supabase Realtime client or API key is used. Persist canonical state first, then send a minimal event. All incoming commands are validated server-side.

Suggested server-sent event envelope:
```ts
type RoomEvent =
  | { type: "PLAYER_JOINED"; playerId: string; displayName: string }
  | { type: "PLAYER_LEFT"; playerId: string }
  | { type: "PLAYER_READY_CHANGED"; playerId: string; ready: boolean }
  | { type: "GAME_STARTED"; gameId: string; startedAt: string }
  | { type: "TURN_STARTED"; turnId: string; teamId: string; endsAt: string }
  | { type: "ANSWER_ACCEPTED"; teamId: string; scoreDelta: number }
  | { type: "CARD_SKIPPED"; teamId: string }
  | { type: "ROUND_ENDED"; roundId: string }
  | { type: "GAME_ENDED"; gameId: string; winnerTeamId: string | null };
```
Do not include secret answers, forbidden words or hidden card data in events sent to clients who must not see them.

### 7.4 Authoritative timers and turn state
- Store `started_at`, `ends_at` and current state in the database.
- Client renders a countdown from server timestamps.
- Client clock is display-only.
- Server validates whether a command arrived before `ends_at`.
- Use idempotency keys for score-changing commands.
- A delayed client must not extend a turn.
- Use a scheduled/triggered server transition or validate expiry on each command and reconcile stale turns.
- Reconnect should fetch a canonical snapshot and then subscribe to events.

### 7.5 100-player scaling
- Enforce max 100 per room.
- Avoid broadcasting full room state for every tiny update.
- Use small event payloads and presence for online status.
- Paginate large lobby lists if needed.
- Add indexes for room code, room status, membership, game status and event timestamps.
- Load-test a room with 100 simulated clients and several concurrent rooms.
- Treat Session Pooler and database connection limits as release constraints; measure them rather than assuming unlimited capacity.

## 8. Technical architecture and mandatory database connectivity

### 8.1 Stack
- TypeScript with strict mode.
- Next.js App Router.
- React Server Components by default; Client Components only where interaction/realtime is required.
- SCSS modules/global SCSS and a consistent component system.
- Supabase PostgreSQL.
- App-managed anonymous guest sessions stored in PostgreSQL; no Supabase Auth dependency.
- Same-origin Server-Sent Events (SSE) for room updates; PostgreSQL remains canonical.
- Zod for input/schema validation.
- Drizzle ORM with `postgres` driver is the preferred SQL access layer, or another documented approach that fully honours the Session Pooler-only requirement.
- Vitest for unit/integration tests.
- Playwright for browser end-to-end tests.
- ESLint and Prettier.
- Optional: Storybook for UI components.

### 8.2 CRITICAL: Session Pooler ONLY
The project owner requires **Supabase shared Session Pooler only** for all PostgreSQL connections.

The environment variable is:
```env
DATABASE_URL="postgresql://<pooler-user>.<project-ref>:<encoded-password>@<session-pooler-host>:5432/postgres?sslmode=require"
```

The actual value must be copied from Supabase Dashboard → Connect → Session pooler. Do not invent the host, username or region. URL-encode reserved characters in the password.

Mandatory rules:
- Use the Session Pooler endpoint (normally port `5432`).
- `DATABASE_URL` is the only PostgreSQL connection-string environment variable.
- Never add `DIRECT_URL`, `SHADOW_DATABASE_URL`, a direct database hostname or a transaction-pooler URL.
- Never silently fall back to a direct connection.
- Do not use port `6543` transaction pooler.
- Do not expose `DATABASE_URL` to browser code.
- Use SSL.
- Keep the DB module server-only.
- Configure a small application-side connection pool. For serverless instances, start with `max: 1`; prefer a long-lived Node runtime if the product needs stable Session Pooler sessions.
- If migrations/tooling need a connection, they must use the same Session Pooler `DATABASE_URL`, and the chosen migration tool must be tested against session mode.
- If a chosen ORM requires a direct URL or transaction pooler for migrations, do not violate the requirement; choose a compatible migration strategy/tool instead.
- Add a startup/config validation that rejects known direct hosts and transaction-pooler port `6543`.
- Document that Session Pooler is a connection path, not a guarantee of unlimited concurrency. Load-test the chosen host/runtime combination.

SAYLESS connects only through the server-side PostgreSQL driver. It does not use the browser Supabase client, Supabase Auth, Supabase Data API or Supabase Realtime, so no public Supabase URL/key or service-role key is required.

Example environment:
```env
# Server-only. Must be Supabase SHARED SESSION POOLER (port 5432).
DATABASE_URL="postgresql://..."

NEXT_PUBLIC_APP_URL="http://localhost:3000"
ADMIN_EMAIL_ALLOWLIST="admin@example.com"
```
Do not commit `.env`, `.env.local` or secrets. Provide `.env.example` with placeholders only.

### 8.3 Recommended database access
Use a server-only module such as `src/lib/db/index.ts`. For a `postgres` driver, set SSL required, `prepare: false` as a conservative compatibility setting, and a small connection pool. Do not instantiate a new database pool per request. Verify behaviour using the exact Session Pooler connection string in staging.

Example shape (adapt to chosen library and current versions):
```ts
import "server-only";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

const parsed = new URL(url);
if (parsed.port !== "5432" || !parsed.hostname.includes("pooler.supabase.com")) {
  throw new Error("DATABASE_URL must use the Supabase Session Pooler on port 5432");
}

export const sql = postgres(url, {
  ssl: "require",
  prepare: false,
  max: 1,
});
```
The actual pooler hostname format should be validated against the value copied from the dashboard; do not hardcode a region. If a different supported driver is selected, preserve the same server-only, SSL, pool-size and session-pooler constraints.

### 8.4 Runtime hosting
Session Pooler mode is intended for session-oriented connections and is a better fit for a persistent Node.js process than highly ephemeral serverless functions. Deploy the Next.js app in a Node.js runtime with a compatible persistent service where practical. If deploying serverless, verify connection reuse and limits under realistic load before launch. Never switch to transaction pooler to solve a problem without explicit owner approval.

### 8.5 Data access security
- All privileged database mutations happen server-side.
- Keep the PostgreSQL credential server-only and never ship `DATABASE_URL` to the client.
- Apply least-privilege PostgreSQL roles and RLS as defense in depth; application access uses the server-side database connection.
- Validate all request bodies with Zod.
- Use parameterised SQL/ORM queries.
- Apply least-privilege policies.
- Avoid allowing anonymous clients to directly update scores, game state, room host or published content.
- Add audit logs for admin content changes and moderation actions.

## 9. Database model

Create migrations for at least these tables. Names may be adapted, but all relationships and constraints must be preserved.

### Core tables
- `profiles`: app-generated player UUID, display_name, avatar_key, created_at, updated_at.
- `guest_sessions`: player_id, hash of opaque random session capability, issued_at, expires_at, revoked_at; never store raw capability tokens.
- `rooms`: id, code (unique), host_player_id, game_section, visibility, join_policy, status, settings JSONB, max_players (default 100), created_at, expires_at.
- `room_members`: id, room_id, player_id, role, team_id nullable, ready, status, joined_at, last_seen_at, left_at.
- `teams`: id, room_id, name, colour_key, sort_order.
- `games`: id, room_id, mode, status, current_round, settings JSONB, started_at, ended_at, winner_team_id.
- `rounds`: id, game_id, round_number, mode, status, started_at, ended_at, settings JSONB.
- `turns`: id, round_id, team_id, active_player_id, started_at, ends_at, status, turn_order.
- `game_events`: id, game_id, round_id nullable, actor_player_id nullable, event_type, payload JSONB, idempotency_key, created_at.
- `score_ledger`: id, game_id, team_id, player_id nullable, points_delta, reason, source_event_id, created_at.

### Content tables
- `taboo_categories`: id, name, slug, locale, active.
- `taboo_cards`: id, target_word, forbidden_words TEXT[], category_id, difficulty, locale, status, source_note, created_at, updated_at.
- `message_categories`: id, name, slug, active.
- `message_sources`: id, source_type, title, sermon_number nullable, date nullable, location nullable, reference_url nullable, rights_status, permission_notes, created_at.
- `message_questions`: id, mode, prompt, choices JSONB, canonical_answer, accepted_answers TEXT[], explanation, category_id, difficulty, locale, source_id nullable, bible_reference nullable, bible_translation nullable, source_locator nullable, rights_status, review_status, reviewed_by nullable, published_at nullable, version, active, created_at, updated_at.
- `message_question_tags`: question_id, tag.
- `knowledge_sources`, `source_import_batches`, `sermon_documents`, `sermon_segments`, `scripture_passages`, `knowledge_topics`, `knowledge_entities`, `knowledge_relationships`, `question_sources`, `content_reviews`, `question_usage`, `knowledge_change_log` as specified in Section 6.5.3.
- `content_reports`: id, content_type, content_id, reporter_id nullable, reason, details, status, reviewed_by nullable, created_at.

### Administration and safety
- `admin_audit_logs`: id, admin_id, action, entity_type, entity_id, before JSONB, after JSONB, created_at.
- `room_reports`: id, room_id, reporter_id, reason, details, status, created_at.
- Optional `rate_limit_buckets` or use a suitable external rate limiter.

### Constraints and indexes
- Unique room code.
- Unique `(game_id, idempotency_key)` for score-changing events.
- Check `max_players BETWEEN 2 AND 100`.
- Check `forbidden_words` cardinality within agreed bounds.
- Index room code, room status/expiry, room_members room/player, games room/status, rounds game/number, turns ends_at, questions mode/status/category/difficulty, cards category/difficulty/status.
- Use foreign keys and appropriate `ON DELETE` behaviour.
- Add cleanup policy for expired rooms and transient memberships, retaining only minimal analytics required by policy.
- Use transactions for room capacity checks, team assignment and score updates.

## 10. Game engine contracts

Create a shared game engine interface so each mode can be implemented independently.

```ts
type GameSection = "TABOO" | "MESSAGE";

type GameMode =
  | "TABOO_CLASSIC"
  | "TABOO_SPEED"
  | "TABOO_ACT_IT_OUT"
  | "TABOO_CHAOS"
  | "TABOO_NAIJA"
  | "MESSAGE_COMPLETE_QUOTE"
  | "MESSAGE_GUESS_SERMON"
  | "MESSAGE_TABOO"
  | "MESSAGE_WHO_SAID_IT"
  | "MESSAGE_SCRIPTURE"
  | "MESSAGE_SERMON_BATTLE";

interface GameCommand {
  roomId: string;
  gameId: string;
  actorPlayerId: string;
  commandId: string;
  type: string;
  payload: unknown;
}

interface GameEngine {
  validateStart(context: unknown): Promise<void>;
  start(context: unknown): Promise<unknown>;
  handleCommand(command: GameCommand): Promise<unknown>;
  advance(context: unknown): Promise<unknown>;
  getPublicSnapshot(context: unknown, viewerId: string): Promise<unknown>;
}
```
Use discriminated unions for each command and response; do not leave `unknown` at production boundaries. The example is a conceptual contract to refine with concrete Zod schemas and TypeScript types.

### Command security
- Actor must be a current room member.
- Host-only commands require current host role.
- Turn actions require active player/team and a live turn.
- Command must be idempotent.
- Score delta must be computed by the server.
- Validate game status and round status.
- Reject stale or replayed commands.
- Rate-limit actions.
- Record accepted/rejected critical events for audit/debugging.

## 11. UI/UX design system

### 11.1 Visual direction
Use a premium, contemporary gaming identity:
- Deep charcoal/navy surfaces for the shared shell.
- Purple/blue accent system for TABOO.
- Warm gold/cream accent system for THE MESSAGE.
- Large readable typography.
- Rounded cards and clear spacing.
- Subtle shadows and restrained gradients.
- Motion should be purposeful and respect reduced-motion settings.
- Avoid visual clutter, excessive glow, neon overload or decorative effects that compete with gameplay.

### 11.2 Responsive breakpoints
Use mobile-first CSS and test at minimum:
- 320 × 568
- 360 × 640
- 375 × 667
- 390 × 844
- 414 × 896
- 768 × 1024
- 1024 × 768
- 1280 × 800
- 1440 × 900
- 1920 × 1080

Requirements:
- No horizontal overflow at any supported width.
- Touch targets preferably 44 × 44 CSS pixels or larger.
- Gameplay actions stay reachable with one thumb on mobile.
- Do not rely on hover for essential actions.
- Respect iOS safe areas and mobile browser viewport behaviour.
- Lobby lists and scoreboards adapt to narrow screens.
- Dialogs become full-screen sheets on small screens where appropriate.
- Avoid tiny forbidden words or answer choices.
- Support landscape phone gameplay as well as portrait.
- Desktop layouts use available space without stretching text lines excessively.
- Test zoom at 200% and text scaling.

### 11.3 Accessibility
- Semantic HTML and correct heading order.
- Keyboard navigation for all actions.
- Visible focus states.
- Screen-reader labels for icon-only controls.
- Sufficient contrast (WCAG AA target).
- Reduced-motion support.
- Do not communicate correctness by colour alone.
- Announce timer/score changes appropriately without overwhelming screen readers.
- Captions/transcripts for any future audio content.
- Clear error messages and loading states.

## 12. Admin content management

Build a protected `/admin` area:
- Admin access via server-verified allowlist/role, not a client-side hidden button.
- Dashboard counts: published cards, draft questions, review queue, active rooms, reports.
- CRUD for TABOO categories/cards.
- Bulk import/export via validated CSV/JSON.
- Duplicate detection and content validation.
- THE MESSAGE private Knowledge Bank tools: source setup, import batches, dry-run previews, validation errors, draft generation and source health.
- Private question editor with exact source/segment links, permission scope, review workflow, version comparison and game preview.
- Question bank counts by mode/category/difficulty and duplicate detection.
- Approve, reject, archive, version, retire and emergency-disable actions.
- No public Knowledge Bank search or browse interface. Internal admin search is allowed only behind server-verified admin access.
- Audit log for every content mutation.
- Never expose unpublished questions to public game clients.
- Seed content must be reviewable and editable without redeploying the application.

## 13. Security, privacy and abuse prevention

- No secrets in source control or client bundles.
- `DATABASE_URL` is server-only; there are no Supabase API/service-role credentials.
- RLS enabled on tables reachable through Supabase APIs.
- Server-side authorisation for every room/game mutation.
- Nickname length/character validation and profanity/abuse handling.
- Room creation/join rate limits.
- Guess/action rate limits.
- Prevent room-code enumeration through throttling and generic errors.
- Prevent host takeover through verified membership/role.
- Prevent duplicate score submissions with idempotency.
- Prevent client clock manipulation.
- Escape user-generated text to prevent XSS.
- Add CSP and secure headers appropriate to Next.js deployment.
- Avoid storing IP addresses or personal data unless necessary and disclosed.
- Provide privacy policy, terms, content reporting and room moderation.
- Provide a host kick/lock control and a safe way to report abusive rooms.
- Use CAPTCHA or other bot protection if abuse metrics justify it.

## 14. Performance and reliability

- Use Server Components for static/initial page content.
- Keep client bundles small; lazy-load admin and non-active game modes.
- Optimise images and fonts.
- Avoid sending full question banks or source documents to clients.
- Fetch only the active card/question and required public metadata.
- Keep Knowledge Bank source retrieval, import and question selection server-side.
- Paginate admin tables and large player lists.
- Use database transactions for capacity and scoring.
- Add indexes based on query patterns.
- Use structured server logs with room/game correlation IDs.
- Handle SSE reconnect and canonical snapshot recovery.
- On reconnect, fetch canonical snapshot before applying new events.
- Provide graceful fallback if realtime disconnects: show connection state and attempt reconnect.
- Never show a false success state when a server mutation fails.

## 15. Testing and bug-fixing requirements

The coding agent must implement tests and run them. “Looks good” is not a test result.

### 15.1 Automated checks
- `tsc --noEmit` or equivalent strict type check.
- ESLint.
- Prettier check.
- Unit tests with Vitest.
- Integration tests for database/game services.
- Playwright E2E tests.
- Production build.
- Seed-data validation.
- Migration validation against a test Supabase project using Session Pooler.

### 15.2 Required unit tests
- Room code generation and collision retry.
- Minimum/maximum player validation.
- Team balancing.
- Room join policy and lock.
- Host permissions and transfer.
- Turn eligibility.
- Timer expiry and late action rejection.
- Correct/skip/forbidden scoring.
- Idempotency and duplicate command handling.
- Complete-the-quote accepted answer normalisation.
- Guess-the-sermon clue scoring.
- Content publication filter.
- Source/rights status validation.

### 15.3 Required integration tests
- Create room and join with a second anonymous user.
- Reject 101st participant.
- Reject join to locked room.
- Require approval when configured.
- Host starts valid game.
- Non-host cannot start or alter host settings.
- Two clients receive expected lobby/game events.
- Reconnect and canonical state recovery.
- Duplicate score command does not double-score.
- Hidden answers are not exposed before reveal.
- Admin can publish reviewed content; anonymous player cannot.
- RLS prevents unauthorised direct table mutations.

### 15.4 Required Playwright E2E scenarios
1. Landing page renders both sections.
2. Create TABOO room.
3. Open invite URL in a second browser context and join.
4. Start a two-player game.
5. Complete correct, skip and forbidden-word actions.
6. Verify scores and results.
7. Rematch.
8. Create THE MESSAGE room and play each launch mode with seeded test content.
9. Verify source reveal after answer.
10. Test host disconnect and reconnect behaviour.
11. Test mobile navigation and gameplay at all required viewports.
12. Test no horizontal overflow and no clipped controls.
13. Test keyboard-only flow.
14. Test invalid nickname, invalid code, full room and locked room errors.
15. Test admin content review and publication.

### 15.5 Load and resilience tests
- Simulate 100 clients in one room.
- Simulate multiple rooms concurrently.
- Test reconnect storms and brief network interruptions.
- Verify room capacity remains correct under concurrent join attempts.
- Verify score updates remain consistent under simultaneous commands.
- Measure event latency and database query latency.
- Set a documented performance budget; record actual results rather than inventing them.
- Do not claim 100-player production readiness until a load test has passed on the target hosting and Supabase plan.

### 15.6 Bug-fix loop
For every discovered defect:
1. Reproduce it.
2. Add a regression test.
3. Identify root cause.
4. Fix the underlying issue, not only the visible symptom.
5. Re-run the targeted test.
6. Run the full test suite and production build.
7. Record the result in `docs/QA-REPORT.md`.

Do not suppress failing tests, disable lint rules globally, use `any` to bypass type errors, or mark a test as passed without running it.

## 16. Deployment and operations

- Provide `.env.example`.
- Provide local setup instructions.
- Provide Supabase project setup instructions.
- Provide SQL migrations and seed scripts.
- Provide staging and production environment checklists.
- Set the database connection to Session Pooler only.
- Use a persistent Node.js deployment/runtime where compatible with Session Pooler sessions.
- Configure HTTPS and a custom domain.
- Configure health/readiness checks.
- Configure error monitoring and structured logs.
- Configure database backups and recovery plan.
- Document Supabase quotas/Realtime limits and expected costs.
- Provide a rollback strategy for application deployments and database migrations.
- Do not run destructive production migrations without explicit owner approval.

## 17. Suggested repository structure

```text
src/
  app/
    (marketing)/
    (game)/
      taboo/
      message/
      create/
      join/
      room/[roomCode]/
    admin/
    api/
  components/
    ui/
    layout/
    room/
    lobby/
    gameplay/
    taboo/
    message/
  features/
    auth/
    rooms/
    players/
    teams/
    realtime/
    game-engine/
    taboo/
    message/
    scoring/
    admin/
  lib/
    db/
    supabase/
    env/
    validation/
    security/
    rate-limit/
    logging/
  types/
  styles/
supabase/
  migrations/
  seed/
tests/
  unit/
  integration/
  e2e/
docs/
  PRODUCT-SPEC.md
  THE-MESSAGE-KNOWLEDGE-BASE.md
  ARCHITECTURE.md
  DATABASE.md
  CONTENT-GOVERNANCE.md
  THE-MESSAGE-KNOWLEDGE-BASE.md
  SECURITY.md
  QA-REPORT.md
  DEPLOYMENT.md
```

The coding agent may refine the structure, but must preserve clear separation between UI, game rules, database access, realtime transport and content governance.

## 18. Definition of done

The platform is not complete until:
- Both TABOO and THE MESSAGE are playable end-to-end.
- TABOO contains at least 500 validated, unique cards.
- THE MESSAGE has at least 1,000 unique, reviewed, published and source-traceable questions across the launch modes, or the owner has explicitly approved a reduced launch target.
- The Knowledge Bank is private, inaccessible to public clients and has no public browse/search routes.
- A public metadata/factual-reference import route works with dry-run, idempotency, checksums, audit logs and human review.
- Source updates create versions and flag affected questions for review rather than silently overwriting them.
- Room codes and invitation links work.
- 2–100 participant rules are enforced server-side.
- No conventional account is required to play.
- Host controls and team assignment work.
- Scores and timers are server-authoritative.
- Reconnect works within documented limits.
- Admin can manage content without code changes.
- RLS and server authorisation tests pass.
- All required viewport checks pass.
- Typecheck, lint, unit, integration, E2E and production build pass.
- Load test evidence exists for the target environment.
- Setup, deployment, security and QA docs are complete.
- No unresolved critical/high-severity bugs remain.
- Any blocked external dependency (database credentials, hosting approval or separate rights for copied protected material) is documented clearly; never fake completion.

---

# 19. MASTER AUTONOMOUS IMPLEMENTATION PROMPT

Use the following prompt in Cursor, Codex or Antigravity. Attach this entire specification to the agent or save it as `docs/PRODUCT-SPEC.md`.

```text
You are the lead product engineer, senior full-stack architect, UI/UX engineer,
database engineer, security engineer and QA automation engineer for this project.

MISSION
Build the complete SAYLESS multiplayer game platform described in
docs/PRODUCT-SPEC.md. Implement it from project inspection/setup through
production-quality UI, database schema, migrations, seed content, realtime
multiplayer, game logic, admin CMS, automated tests, bug fixing and deployment
documentation.

Do not stop after creating a landing page, mockup or partial prototype.
Do not merely describe what should be built. Make the changes in the repository,
run the commands, inspect the results, fix defects and continue until the
Definition of Done is met or a genuine external blocker is reached.

NON-NEGOTIABLE STACK
- TypeScript, strict mode.
- Next.js App Router.
- Supabase PostgreSQL.
- App-managed anonymous guest identities, with opaque tokens whose hashes are stored in PostgreSQL.
- Same-origin SSE for room updates, with PostgreSQL as canonical state.
- SCSS for all styling.
- Zod validation.
- Vitest and Playwright.
- DATABASE_URL MUST use Supabase shared SESSION POOLER ONLY.
- Use the Session Pooler connection string from Supabase, normally port 5432.
- DATABASE_URL is the only PostgreSQL connection-string variable.
- Never create DIRECT_URL, never use a direct database hostname, never use
  transaction pooler port 6543, and never silently fall back to another mode.
- Never expose DATABASE_URL or service-role secrets to browser code.
- If an ORM/migration tool requires a direct URL or transaction pooler, replace
  it with a compatible approach. Do not violate the connection requirement.

PRODUCT
Build two complete sections:
1. TABOO: at least 500 unique original cards, categories, difficulty levels,
   classic gameplay, timer, teams, scoring, skip/forbidden handling, results,
   rematch, optional speed/chaos/act-it-out/Naija modes and custom decks.
2. THE MESSAGE: Complete the Quote, Guess the Sermon, Message Taboo,
   Who Said It?, Scripture Challenge and Sermon Battles.

Both sections must use one shared room engine. Rooms support 2–100 players,
short codes and shareable links, nicknames, avatars, teams, host controls,
privacy/join policies, live scores, reactions, reconnect and rematch.

PUBLIC THE MESSAGE SOURCE USE
The project owner authorizes SAYLESS to use information publicly accessible on
the official website or app. This is authorization to use public information,
not a claim of ownership or blanket permission to reproduce sermon material.
Use ordinary public pages and public metadata/factual references to create
original questions with source citations. Do not assume public availability
permits bulk extraction or republication of full transcripts, audio or
translations. Those uses require separate documented rights from the rights
holder. Never place passwords, cookies or session tokens in code, prompts, logs
or committed files.

Do not bypass authentication, CAPTCHA, rate limits, access controls or technical
restrictions. Do not reverse-engineer undocumented private APIs. Build a
provider-neutral metadata importer that records public URLs, retrieval dates,
factual locators, checksums and review history. Keep source text out of the
Knowledge Bank under the current public-use scope. Never expose copied full
source documents to players.

PRIVATE KNOWLEDGE BANK
Build the complete private Knowledge Bank described in Section 6.5. It must
never be a public product feature. No public search, browse, archive or bulk
question endpoint. Public players receive only the current mode-specific game
payload. Keep metadata, future questions and answer keys server-side. Deny
anonymous/public access to Knowledge Bank tables.

INITIAL CONTENT TARGET
Create at least 1,000 unique, reviewed, published, source-traceable THE MESSAGE
questions across all six modes. The allocation in Section 6.5.6 is a target,
not permission to fill the bank with duplicates or invented content. Generate
original drafts from public facts and metadata, validate them, and require human
review before publication. Do not report the target as complete until the actual
database records pass the validation and coverage checks.

WORKING METHOD
1. Inspect the repository before changing it. Preserve useful existing work.
2. Read docs/PRODUCT-SPEC.md fully.
3. Create docs/IMPLEMENTATION-PLAN.md with phased tasks and checkboxes.
4. Inspect package manager, runtime and current dependency versions. Use stable,
   mutually compatible versions and commit a lockfile.
5. Create/verify .env.example. Never ask the owner to paste secrets into source
   files or commit secrets.
6. Implement database migrations, constraints, indexes, RLS and seed scripts.
7. Implement server-side room/game services and typed game-engine contracts.
8. Implement anonymous player sessions and secure room membership.
9. Implement realtime presence/broadcast with canonical state in PostgreSQL.
10. Implement TABOO and THE MESSAGE end-to-end.
11. Implement admin CMS and audit trail.
12. Implement responsive UI and accessibility.
13. Add unit, integration, E2E, security and load tests.
14. Run all checks. Fix failures. Repeat.
15. Write final setup, deployment, QA and known-limitations documentation.

AUTONOMY
Work through all phases without asking for approval at every step. Make sensible
engineering decisions and record them in docs/DECISIONS.md.
Do not stop for ordinary implementation choices, missing optional assets,
placeholder branding or non-critical copy decisions.
If credentials are absent, build the integration, add clear environment
placeholders and continue with mocks/local tests where possible.
If a Supabase project is not connected, write migrations and seed scripts,
validate locally where possible, and clearly report which remote checks remain.
The owner authorizes use of public information from official website/app pages.
Implement metadata and factual-reference ingestion through ordinary public
access. Separate rights are required before importing full transcripts, audio or
translations; do not bypass technical restrictions.
Stop and request owner approval only for destructive production actions,
spending/paid service activation, publishing to production, or access/rights
decisions that only the owner can authorise.
Never claim a remote migration, deployment, load test or external integration
succeeded unless it actually ran and its result was checked.

QUALITY BAR
- Production-quality, premium interface; not a generic template.
- Mobile-first and fully responsive at 320px through 1920px.
- No horizontal overflow, clipped controls, unreadable text or hover-only
  essential interactions.
- Support portrait and landscape mobile.
- Respect safe areas, keyboard navigation, reduced motion and WCAG AA contrast.
- Use loading, empty, error, reconnecting and success states.
- Use server-authoritative scores, answers, timers and turn transitions.
- Use transactions and idempotency for room capacity and score mutations.
- Do not trust client-supplied score, answer correctness, host role or timer.
- Do not leak hidden answers or forbidden words to clients who should not see
  them.
- Validate every input with Zod.
- Enable and test RLS for exposed tables.
- Rate-limit room creation, joining and game commands.
- No secrets in client bundles or git.
- No `any` escape hatches to hide type errors.
- Do not disable tests or lint rules just to get a green build.

TESTING
Create and run:
- strict TypeScript check
- lint and formatting check
- unit tests for game rules, scoring, timers, permissions and validation
- integration tests for database, room creation/join/capacity, host controls,
  anonymous identity, RLS and idempotency
- Playwright tests for full TABOO and THE MESSAGE journeys
- viewport tests at 320x568, 360x640, 375x667, 390x844, 414x896,
  768x1024, 1024x768, 1280x800, 1440x900 and 1920x1080
- keyboard/accessibility checks
- production build
- load tests for 100 clients in one room and multiple concurrent rooms, where
  the environment allows it

For every bug: reproduce, add regression test, fix root cause, rerun targeted
test, then rerun full checks. Record actual command output/results in
docs/QA-REPORT.md. Never mark an unrun test as passed.

DELIVERABLES
- Fully working application in the repository.
- SQL migrations and seed scripts.
- At least 500 validated unique TABOO cards.
- Private THE MESSAGE Knowledge Bank and admin review workflow.
- Public metadata/factual-reference importer with dry-run, idempotency,
  versioning, content hashes, error reporting and scheduled/manual update support.
- At least 1,000 reviewed and published source-traceable THE MESSAGE questions,
  unless a documented external blocker prevents access to public facts or a
  separately rights-cleared source.
- Admin CMS.
- .env.example and complete README.
- docs/IMPLEMENTATION-PLAN.md
- docs/DECISIONS.md
- docs/ARCHITECTURE.md
- docs/DATABASE.md
- docs/CONTENT-GOVERNANCE.md
- docs/SECURITY.md
- docs/QA-REPORT.md
- docs/DEPLOYMENT.md
- Playwright tests and test instructions.

At the end, provide a concise engineering handover:
1. What is implemented.
2. How to run locally.
3. Required environment variables (names only; never print secrets).
4. Database migration/seed commands.
5. Tests actually run and pass/fail results.
6. Responsive viewport results.
7. Load-test results and environment used.
8. Known issues and external blockers.
9. Exact next steps for the owner.

Start by inspecting the repository and reading the product specification.
Then execute the implementation plan. Do not return only a plan.
```

---

# 20. Agent-specific usage

### Cursor
- Open the repository as a project.
- Save this document as `docs/PRODUCT-SPEC.md`.
- Use the master prompt in Agent mode.
- Allow terminal and file editing access.
- Review destructive commands and production actions.

### OpenAI Codex
- Add this document to the repository.
- Start a task with the master prompt.
- Ensure the agent has repository and terminal access.
- Ask it to preserve the implementation plan and QA report as it works.

### Google Antigravity
- Open the project workspace.
- Add the specification to the workspace.
- Use the master prompt in its coding agent.
- Enable appropriate terminal/browser testing capabilities.
- Require it to inspect actual browser output and test the implemented flows.

The same master prompt works across all three. Tool permissions, available compute and execution limits differ, so no prompt can guarantee that an agent will literally run forever or complete external tasks without credentials. The prompt requires it to continue through all implementable work and clearly report genuine blockers.

## 21. Technical reference links

Use current official documentation when implementing and verify version-specific APIs:

- Next.js App Router: https://nextjs.org/docs/app
- Next.js TypeScript: https://nextjs.org/docs/app/api-reference/config/typescript
- Supabase database connections: https://supabase.com/docs/guides/database/connecting-to-postgres
- Supabase Session Pooler and Prisma guidance: https://supabase.com/docs/guides/database/prisma
- Supabase anonymous sign-ins: https://supabase.com/docs/guides/auth/auth-anonymous
- Supabase Realtime Broadcast: https://supabase.com/docs/guides/realtime/broadcast
- Supabase Realtime Presence: https://supabase.com/docs/guides/realtime/presence
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Playwright: https://playwright.dev/docs/intro
- Vitest: https://vitest.dev/guide/

**Connection-mode note:** Supabase documents Session Pooler as the shared pooler session-mode connection, generally port 5432. Transaction mode is a different connection mode, generally port 6543, and must not be substituted for this project. Keep the actual connection string copied from the Supabase dashboard; do not construct it manually.
