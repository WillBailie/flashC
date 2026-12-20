# Phase 0 delivery — truthful engine

**Status:** implemented and verified
**Scope:** the “Make the engine true” phase of [From flashcards to fluency](linguivity-vision.md)

Phase 0 makes every claim the app currently makes about memory and activity correct and traceable. It deliberately does not yet add the Today plan, mixed-skill practice, or can-do evidence model from Phase 1.

## What changed

### 1. Ratings now mean what the UI says

- **Again** = quality 0: the only lapse. It re-queues the card in the session and stores a one-day interval.
- **Hard** = quality 3: a successful but effortful recall; it no longer takes the failure branch.
- **Good** = quality 4; **Easy** = quality 5.
- The three non-Again buttons show the **real next interval** calculated from the current card state, not fixed `~1d / ~3d / ~7d` labels.
- The current card is updated in memory before an Again card is re-queued. A later Good in the same session now calculates from the post-lapse state and cannot silently erase the lapse.
- Daily swipe-left now uses the same Again path as the button, so the two gestures cannot disagree.
- Review writes are atomic (`reviews` snapshot + event). If saving fails, the learner sees an alert, the card is reset to a usable state, and the session does not advance on unrecorded evidence.

### 2. Append-only review history

`review_events` records every attempt:

- card, mode (`daily` / `freeflow`), rating and quality;
- reviewed timestamp and the local-calendar date at review time;
- whether the card was new;
- ease, interval, repetitions and next-review date **before and after**;
- session id and elapsed time.

`reviews` remains the current-state snapshot for scheduling. It is no longer the only history. Freeflow is logged without changing SM-2 state, so it is visible in activity but does not masquerade as a scheduled review.

A small `schema_migrations` table records applied migrations. Migration 1 creates the event log and backfills one `legacy` event per previously reviewed card from the old mutable row, where possible. Legacy events have no claimed quality: they preserve activity dates but do not invent memory outcomes.

`review_events` is a historical log, so it intentionally has no cascading foreign key to cards. Deleting a card or deck removes the content and its `reviews` snapshot, but preserves the attempts already recorded (so a 30-day streak cannot vanish because a deck was tidied up, and deleting a new card cannot refill today's new-card budget). Events contain ids and scheduling values, not card text. An explicit data-erasure flow remains future work.

### 3. Metrics derived from evidence

- **reviewsToday** = distinct cards with at least one successful daily rating today.
- **attemptsToday** = all logged attempts today, including lapses and freeflow.
- **newCardsIntroducedToday** = distinct cards first reviewed today (daily mode).
- **streak** = consecutive local-calendar days with any logged study event, ending today or yesterday. One card reviewed each day now builds the streak; multiple reviews on one day count once.
- **long-interval recall** = success share of daily reviews whose previous interval was at least 21 days, with no result invented when there is no data.

The fake streak multiplier is gone from the learner-facing UI. “Mastered” and “average ease” are no longer presented as language progress; existing fields remain available for diagnostics during migration.

### 4. Workload control

- Unseen cards are no longer treated as due because of the 1970 placeholder date.
- The daily queue is now: **due review cards (oldest due first) + new cards up to the remaining daily budget**.
- The default daily new-card budget is 10. It is adjustable from Settings (0–100); 0 still returns due reviews, just no new cards.
- Introducing a new card consumes that day’s budget; continuing the same card does not consume it again.
- Stats shows a **Next 7 days** forecast of scheduled reviews plus today’s remaining new-card budget. Day 0 includes overdue reviews so a backlog is visible. Today’s planned new cards are projected into tomorrow’s workload because the current first interval is always one day.

## Architecture notes

- New pure modules: `src/utils/dates.ts`, `src/utils/ratings.ts`, `src/utils/reviewAnalytics.ts`.
- Database changes live in `src/storage/database.ts`; the existing SQLite library and current content model were preserved rather than replaced.
- `getDatabase()` caches the initialization promise, clears it on failure, and returns only a fully migrated database. Review writes are serialized through a module-level queue so a fire-and-forget freeflow insert cannot slip inside an open daily-review transaction.
- Saving a daily review repairs a missing `reviews` row rather than reporting success while leaving the card permanently new.
- `src/utils/practiceSession.ts` now exports `applySchedulingResult` so the stale-card fix is testable.
- The in-memory SQLite mock now understands multiline updates so the new storage behavior is covered by the default Jest path; tests explicitly assert history retention after deletion.

## Verification

- `npx tsc --noEmit` passes.
- `npx jest --passWithNoTests` passes: **37 suites, 354 tests** (both with default workers and `--runInBand`; baseline was 35 suites / 336 tests).
- `npx expo export --platform web` completes successfully, so the changed screens also bundle through Metro for the web target.
- New tests cover rating semantics, actual interval previews, the Again → Good chain, append-only event fields, freeflow logging, event-derived streak/attempt metrics, daily new-card budget, zero budget, seven-day forecast (including tomorrow's projected first reviews), history retention after card/deck deletion, missing-schedule repair, and migration version presence.
- Existing scheduler/session, import/export, daily-words, deck, screen, theme, and component tests remain green.

## Deliberately left for the next phase

- Capability-level scheduling (recognition/listening/production as separate evidence channels).
- A Today plan, goal onboarding, mixed-format practice, and one flagship language pack.
- AI inside the learning loop and can-do mastery/evidence screens.
- Replacing SM-2 with a more advanced memory model. The current SM-2 behavior is now truthful; changing the algorithm should be justified by real event data, not done in the same change as the measurement fix.
