TASK: Fix Taboo Game State Management, Card Advancement, and Real-Time Multiplayer Performance

You are working on an existing online multiplayer Taboo game hosted on Vercel.

Your task is to investigate, fix, and optimize the existing game architecture to deliver smooth, reliable, real-time multiplayer gameplay.

IMPORTANT: Do not immediately rewrite the application or introduce unnecessary technologies. First inspect the entire existing codebase, identify the current frontend framework, backend, database, synchronization mechanism, and game-state implementation. Work with the existing architecture wherever possible.

1. CRITICAL BUG: Repeated Card Loading

The current game has a serious issue.

When a player clicks:

* Correct +1
* Skip
* Taboo (if implemented)

The game advances to another question, but a new card-loading or generation process appears to occur. This causes interruptions, inconsistent card transitions, and gameplay problems.

Investigate the root cause.

Check for:

* Random card selection during component rendering.
* Card generation inside React components.
* Unnecessary useEffect executions.
* Incorrect dependency arrays.
* Automatic polling that replaces the entire game state.
* Database subscriptions triggering unnecessary resets.
* State being initialized again after server responses.
* Duplicate event listeners.
* Race conditions between simultaneous player actions.
* Multiple API requests triggered by one button click.
* Unnecessary page or component remounting.

Fix the underlying issue, not just its visual symptoms.

2. Implement a Persistent Card Queue

Cards must be retrieved and shuffled ONCE at the beginning of each turn.

Maintain a persistent queue for that turn.

Example:

{
turnId: “turn_001”,
cardIds: [“card_01”, “card_02”, “card_03”],
currentCardIndex: 0
}

The displayed card must always be:

cardIds[currentCardIndex]

When a player clicks Correct, Skip, or Taboo:

* Process the action.
* Update the score if applicable.
* Advance currentCardIndex exactly once.
* Display the next card immediately.
* Preserve the remaining card queue.

Never generate, fetch, or shuffle an entirely new deck after an individual card action.

A new queue should only be initialized when a genuinely new turn begins.

Ensure previously played cards do not reappear within the same turn unless the existing game rules explicitly allow it.

3. Implement Reliable Game Actions

Every game action must be processed safely.

Implement:

* Unique action IDs.
* Idempotency protection.
* Duplicate-click protection.
* Atomic score updates and card advancement.
* Server-side action validation.
* Turn ownership validation.
* Room membership validation.
* Protection against concurrent actions.
* Appropriate error handling and retry behaviour.

A repeated request must never accidentally award multiple points or advance multiple cards.

If two players submit actions simultaneously, the server must serialize or safely reject conflicting actions according to the game’s rules.

The server must remain the authority on game progression and scoring.

4. Separate the Timer From Card State

The countdown timer must never cause cards to reload.

Do not write to the database every second just to update the displayed countdown.

Instead:

* Store the authoritative turn start time.
* Store the turn duration.
* Calculate remaining time on the client.
* Validate expiration on the server.
* Broadcast turn completion when time expires.
* Ensure the turn ends only once.

If a player refreshes or reconnects, the timer should resume from the correct remaining time.

5. Improve Real-Time Synchronization

Inspect the existing synchronization implementation.

If the application currently uses frequent polling or full-state refreshes, determine whether WebSocket-based updates would be more appropriate.

Prefer an event-driven architecture.

Events should include:

GAME_STARTED
TURN_STARTED
PLAYER_JOINED
PLAYER_LEFT
CARD_ADVANCED
SCORE_UPDATED
TIMER_EXPIRED
TURN_COMPLETED
GAME_COMPLETED

When an action is processed, the server should broadcast the resulting authoritative state to all connected players.

All players in a room must see:

* The same current card.
* The same card index.
* The same scores.
* The same active team.
* The same turn.
* The same timer progression.

Do not send unnecessary full-game payloads when a smaller event is sufficient.

If using Supabase, evaluate Supabase Realtime Broadcast and Presence.

If using a custom Node.js backend, evaluate WebSockets or Socket.IO.

Preserve the existing infrastructure if it already provides reliable real-time functionality.

6. Evaluate Redis

Inspect the current application and determine whether Redis would provide a measurable benefit.

Potential uses:

* Active room-state caching.
* Temporary card queues.
* Player presence.
* Cross-server event distribution.
* Short-lived session data.
* Rate limiting.

If Redis is justified, implement it using an appropriate managed provider such as Upstash.

However:

* PostgreSQL or the existing persistent database must remain the permanent source of truth.
* Redis must not become an unnecessary dependency.
* Do not introduce Redis merely to mask inefficient queries or broken React state management.
* Handle cache invalidation correctly.
* Handle Redis unavailability gracefully.
* Do not use Redis Pub/Sub as the only mechanism for recoverable game events.

Provide a recommendation based on the actual codebase and expected traffic.

7. Support Up to 100 Players Per Room

The application must be designed to support:

* At least 100 players in one room.
* Multiple simultaneous rooms.
* Different teams.
* Synchronized game progress.
* Independent room timers.
* Independent card queues.
* Independent scoring.
* Players joining during permitted game stages.

Never allow an event from one room to affect another room.

Ensure every event and database operation is correctly scoped to its room and turn.

Do not assume that supporting 100 connected players means all 100 should be allowed to control the active team’s cards. Preserve the existing game rules and permissions.

8. Reconnection and Recovery

Implement reliable reconnection behaviour.

If a player:

* Refreshes their browser.
* Loses internet temporarily.
* Closes and reopens the tab.
* Experiences a WebSocket disconnection.

They should recover:

* Their room.
* Their team.
* Current card.
* Current scores.
* Current turn.
* Remaining time.
* Game status.

Reconnecting must never reset the game or create another card queue.

Implement appropriate state reconciliation between the server and client.

9. Performance Optimization

Inspect and optimize:

* Unnecessary database queries.
* Repeated card retrieval.
* Excessive component re-rendering.
* Duplicate subscriptions.
* Large real-time payloads.
* Inefficient room-state fetching.
* Unnecessary API requests.
* Unnecessary database writes.
* Slow server operations.

Use React memoization and state management only where they provide actual benefits.

Keep the interface responsive and visually consistent with the existing design.

Do not redesign the UI unnecessarily.

The existing interface should retain its current visual identity.

10. Security and Game Integrity

The server must validate:

* Room membership.
* Active turn.
* Player permissions.
* Allowed actions.
* Current card index.
* Score modifications.
* Game completion.
* Action uniqueness.

Never trust client-submitted scores or card indexes.

Do not expose the private question bank or prohibited words to unauthorized users.

Preserve existing room-code and room-link joining functionality.

11. Testing Requirements

Create or update automated tests covering:

CARD ADVANCEMENT:

* Correct advances exactly once.
* Skip advances exactly once.
* Taboo follows the configured penalty rules.
* Cards are not regenerated after every action.
* No duplicate cards within a turn unless explicitly permitted.

SCORING:

* Correct awards the configured points.
* Skip awards no points unless the rules specify otherwise.
* Taboo applies the configured penalty.
* Duplicate requests do not produce duplicate scores.

TIMER:

* Timer updates do not reload cards.
* Timer expiration ends a turn once.
* Reconnecting does not reset the timer.

MULTIPLAYER:

* Two clients receive the same card.
* Two clients receive the same scores.
* Concurrent actions do not corrupt game state.
* Different rooms remain isolated.
* Disconnected players can recover their sessions.

PERFORMANCE:

* Test 2, 10, 50 and 100 concurrent players in a room.
* Test multiple simultaneous rooms.
* Measure action latency and server response times.
* Identify database bottlenecks.

Target a fast, responsive card transition, ideally below 200ms under normal network conditions.

Do not claim that performance targets have been achieved unless actually tested.

12. Implementation Instructions

Work in this order:

PHASE 1: CODEBASE AUDIT

* Identify the existing technology stack.
* Trace the complete card advancement flow.
* Identify the exact cause of repeated card loading.
* Identify the current real-time synchronization mechanism.
* Identify database and hosting limitations.

PHASE 2: FIX THE BUG

* Fix card queue persistence.
* Fix card advancement.
* Fix duplicate actions.
* Fix unnecessary state resets.
* Separate timer state from card state.

PHASE 3: MULTIPLAYER OPTIMIZATION

* Improve real-time synchronization.
* Implement reconnection recovery.
* Ensure authoritative server-side state.
* Optimize room isolation.

PHASE 4: INFRASTRUCTURE

* Evaluate whether Redis is necessary.
* Implement only if justified.
* Preserve the existing deployment architecture where practical.

PHASE 5: TESTING AND REPORT

* Run tests.
* Fix regressions.
* Document all changes.
* Report any remaining limitations.

13. Important Restrictions

* Do not rewrite the application from scratch.
* Do not change the existing game rules without justification.
* Do not remove existing functionality.
* Do not expose the private question bank.
* Do not introduce unnecessary dependencies.
* Do not replace the existing database without a compelling technical reason.
* Do not implement Redis before investigating the actual bottleneck.
* Do not merely add loading delays to hide the problem.
* Do not claim something works without testing it.
* Preserve existing room codes, shareable links, team structure and UI.

FINAL DELIVERABLE

When finished, provide:

1. The exact root cause of the repeated card-loading bug.
2. The files modified.
3. The changes implemented.
4. Whether Redis was necessary and why.
5. The real-time synchronization architecture.
6. Database changes or migrations required.
7. Tests performed and their results.
8. Remaining performance bottlenecks.
9. Deployment instructions and any required environment variables.

The final result must be a stable, responsive, real-time multiplayer Taboo game that feels instantaneous to players.

Prioritize correctness, consistency, reliability and performance over adding more technologies.