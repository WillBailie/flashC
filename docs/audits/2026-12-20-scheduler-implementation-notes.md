# Flashcard scheduler improvements — implementation notes

**Original worktree:** `flashC-worktrees/flashcard-scheduler`
**Branch:** `flashcard-scheduler` (merged into `main`)
**Base:** `f4bb5d1`, integrated with the later visual-redesign and Phase 3B commits
**Date:** 20 December 2026

This work implements the high-priority findings from the [flashcard scheduling audit](2026-12-20-flashcard-scheduling-audit.md). It was developed in a separate worktree because another agent was concurrently changing the visual layer on `main`, then merged after those changes were pushed.

## What changed

### 1. The rating buttons now have immediate, distinct meaning

The scheduler in `src/utils/spacedRepetition.ts` remains an SM-2-derived day scheduler, but it is no longer the plain four-grade variant with identical passing intervals.

For a new card:

| Rating | First interval | Ease change |
|---|---:|---:|
| Again | 10 minutes (relearning) | -0.20 once per lapse episode |
| Hard | 1 day | -0.14 |
| Good | 2 days | no change |
| Easy | 3 days | +0.10 |

Later successful reviews use the existing repeated-success cadence as a starting point: 6 days at repetition 1, then the current interval times ease for Good, with Hard at 80% and Easy at 130%. The final intervals are ordered `Hard < Good < Easy`. Preview buttons use the same scheduler, explicit timestamp and per-card fuzz seed as the saved rating.

Ease is clamped to 1.3–3.0. Long intervals have deterministic ±5% fuzz seeded by card id, so cards started together do not all return together. Intervals are capped at 36,500 days. Day intervals now preserve the learner's local time of day instead of snapping to midnight.

### 2. Again is a durable, timed relearning step

A lapsed or failed card gets `learning_step = 1`, `interval = 0`, and a stored due timestamp 10 minutes after the actual review. It leaves the active practice queue. `PracticeScreen` holds it in a separate relearning list, displays a countdown when no active cards remain, and re-inserts it only after the saved due time. A card that has reached its relearning due time is prioritized ahead of ordinary overdue cards when the queue is rebuilt.

Repeated Again presses inside the same lapse episode neither compound the ease penalty nor increment lapses. A later successful rating during relearning graduates the card back to the normal day schedule.

### 3. New-card admission is adaptive and interleaved

`src/utils/studyPlan.ts` contains a pure admission policy used by the daily queue, workload forecast and guided lessons:

- The remaining daily new-card budget is reduced by cards introduced today.
- A soft daily review capacity (`max(20, new-card limit × 3)`) sets due pressure.
- New cards are at full budget up to 0.75 pressure, throttle linearly to zero at 1.5, and pause beyond that.
- With at least 10 recent daily attempts, a 28-day recall below 90% reduces new intake; below 70% pauses it.
- Admitted new cards are interleaved evenly among due reviews instead of being placed after every due card.
- Unseen cards rotate deterministically by local day and are selected round-robin across decks, so one deck's old backlog cannot permanently hide all fresh words.

The built-in Today planner and Stats screen read the same allowance. The practice queue reads it directly in the database transaction path for normal reviews.

### 4. Guided lessons no longer overstate recall or bypass the cap

`src/services/mandarinPack.ts` now only produces a rating where an included, scored build or speak step exists. Dialogue or notice exposure alone is not stored as a successful Hard review. Where a target has multiple scored steps, the worst result wins.

The completion transaction receives the current admission allowance as `maxNewCards`; unseen target cards beyond it are skipped and remain new for a later session. The transaction returns the number actually scheduled. A retry with the same session id remains a no-op.

### 5. Retention and workload reporting are more useful

- `computeStudyAnalytics` now reports daily-attempt recall over the last 28 days.
- `GlobalStats` reports the admitted new count, admission reason, due pressure, recent recall and leech count.
- Home uses the controller's actual planned-new count instead of independently displaying the static limit as if those cards would certainly be shown. It also explains when backlog or recent recall reduced new material.
- Stats adds 28-day recall and "words to rewrite" (leeched cards).
- The workload forecast keeps scheduled due reviews separate from `plannedNew` and `projectedNewReviews`. The projection is explicitly a hypothetical Good-path first review two days later; it is not counted as committed due work.
- A fourth distinct lapse sets `leeched`. The practice screen shows a rewrite notice. Editing the card clears the leech/lapse counter while retaining historical events.

### 6. Daily Words intake quality

- The target difficulty no longer averages zero intervals from unseen cards.
- Anchors must have at least one successful repetition; merely recent failures no longer serve as anchors.
- Suggestions are NFKC/lowercase normalized with harmless surrounding punctuation removed for deduplication, within a batch and against all known fronts. Accents are preserved.
- Previously suggested fronts are stored in settings (last 500, case-insensitively unique) and sent to the model on the next request as avoid terms.
- Empty model candidates are dropped and complexity is clamped to 1–5.

### 7. Schema and event history

Migration version 3 adds:

- `reviews.learning_step`, `reviews.lapses`, `reviews.leeched`
- matching before/after columns on `review_events`

The migration checks `PRAGMA table_info` before each `ALTER TABLE`. It does not swallow real SQLite errors and records version 3 only after all required columns exist. The in-memory SQLite mock now supports those PRAGMAs and `ALTER TABLE ... ADD COLUMN`, so tests exercise the new columns rather than falling back to defaults.

### 8. Preview and deterministic scheduling

`scheduleReview` accepts an explicit `reviewedAt`, so scheduling no longer reads an implicit clock. `previewAllRatings` uses one shared timestamp for all four buttons, and the practice rating path passes the same per-card fuzz seed as the preview. Compatibility `calculateSM2(...)` remains for numeric callers and maps quality to the four ratings.

## Verification

In the worktree:

- `tsc --noEmit`: passed.
- Full Jest suite with `--runInBand`: **53 suites, 463 tests passed**.
- Existing tests were updated where old SM-2 interval semantics were explicitly asserted; new tests cover all four first/second/mature rating outcomes, repeated Again, relearning graduation, timer release, leech threshold, fuzz ordering, local-time preservation, admission throttling/pausing, interleaving, cross-deck rotation, guided lesson caps, unassessed target exclusion, history, deduplication, rolling recall, and migration columns.
- The v3 ALTER/INSERT statements were also checked against an in-memory Python `sqlite3` database.
- A read-only independent review found two blocking issues (in-session Again requeue bypassed the timer; migration caught all errors and could record an incomplete v3). Both were fixed and a follow-up review was requested.

## Deliberately not included

- A full FSRS rewrite with stability/difficulty parameters. The implemented changes are an incremental SM-2-derived policy and keep migration risk much lower.
- Persisted candidate provenance/complexity on imported cards and per-source recall analytics. The AI pipeline improvements cover bias, deduplication and suggestion memory, but not a full candidate inbox.
- A configurable desired-retention percentage in Settings. Recent recall currently drives admission guardrails using fixed thresholds.
- A redesign of the new visual layer. The scheduler's Home integration was ported onto the redesigned screen instead: `getGlobalStats` now receives the saved limit, the home plan shows `plannedNewToday`, and `HomePracticeSection` renders the optional admission notice.

## Integration with the visual redesign

The merge preserves the redesigned Home components while hooking them up to the new scheduler. The only manual conflict resolution was in `HomeScreen`, `mandarinPack.test.ts` and `settings.test.ts`; other scheduler and visual/voice changes auto-merged. Integrated-main verification: **57 suites, 501 tests passed**, with `tsc --noEmit` clean.
