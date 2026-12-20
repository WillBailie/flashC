# Flash C flashcard scheduling audit

**Date:** 20 December 2026  
**Scope:** the core daily-review scheduler, rating buttons, due/new queue, session re-queueing, review history, workload reporting, and the AI Daily Words intake path.  
**Method:** static source review, a focused test run, and small calculations from the current formula. No device profiling or modification of production code was performed.

## Executive assessment

The core is a recognisable **SM-2 variant** with one mutable schedule per card and an append-only `review_events` history. The surrounding safety work is good: due filtering no longer treats unseen cards as due, new cards have a daily budget, schedules and history are written atomically, and a same-session Again followed by Good now uses the post-lapse state rather than a stale snapshot. The six focused test suites pass: **155/155 tests**.

The main problem is not that the arithmetic is wrong. It is that several coarse rules interact badly with the product goal:

1. **New words are admitted without regard to the actual due workload.** All due reviews are put in front of new cards, with no session or daily due cap. A growing backlog can therefore starve new-word practice indefinitely.
2. **The rating buttons do not control the next interval.** At any given card state, Hard, Good and Easy produce exactly the same next due date. They only change hidden ease, which affects intervals after future reviews.
3. **Again has no timed relearning step and is repeatedly punitive.** It is re-queued immediately at the end of the in-memory queue, while its persisted next review is tomorrow. Two Again presses in one session can already take a new card's ease from 2.5 to the 1.3 floor.

Those three issues should be addressed before adding more AI-generated words. The existing history gives the app enough data to calibrate a better policy.

## Current algorithm

### 1. Rating and interval calculation

The four UI ratings map to SM-2 qualities as follows: Again `0`, Hard `3`, Good `4`, Easy `5` (`src/utils/ratings.ts:15–20`). `calculateSM2` then does the following (`src/utils/spacedRepetition.ts:10–48`):

- For quality below 3: set repetitions to 0 and interval to 1 day.
- For quality 3 or above: use 1 day when repetitions is 0, 6 days when it is 1, otherwise `round(interval * easeFactor)`; then increment repetitions.
- Always adjust ease by `0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)`, clamped to a minimum of 1.3.
- Convert the interval in days to an ISO timestamp at **local midnight** that many calendar days from now.

The user's review time is stored separately. The due timestamp is not "now plus N × 24 hours".

Starting from a fresh card with ease 2.5 and repeating the same rating, the intervals are:

| Rating | Quality | Ease after first review | Consecutive intervals, starting with a new card |
|---|---:|---:|---|
| Again | 0 | 1.70 | 1d, 1d, 1d, ... and repetitions stay at 0 |
| Hard | 3 | 2.36 | 1d, 6d, 13d, 27d, 52d, 94d, ... |
| Good | 4 | 2.50 | 1d, 6d, 15d, 38d, 95d, 238d, ... |
| Easy | 5 | 2.60 | 1d, 6d, 16d, 45d, 131d, 393d, ... |

These are values produced by the current code, not empirical guarantees. The rows diverge only because repeating the same choice accumulates different ease values. **At a single rating moment, Hard, Good and Easy all return the same interval**: 1 day from a new card, 6 days from repetitions 1, and `round(currentInterval * currentEase)` thereafter. The tests deliberately assert this for a mature card at interval 10 and ease 2.5: all three passing ratings return 25 days (`src/utils/__tests__/ratings.test.ts:13–22`). A fresh card has an actual elapsed retry gap between roughly one minute and almost 24 hours for its "1d" review, depending on when it was rated.

### 2. Building the daily queue

`getCardsDueForReview` (`src/storage/database.ts:625–663`) does the following:

1. Loads cards and their schedules.
2. Selects started cards (`last_review_date !== null`) whose due timestamp is at or before now.
3. Sorts those due cards by oldest due timestamp, then by card id.
4. Unless the caller opted out of new cards, calculates the remaining global new-card allowance as the configured limit minus distinct cards whose first daily review happened today.
5. Selects unseen cards by oldest `created_at`, then lowest id, and appends them **after every due review**.

There is no limit on due reviews, no account of expected response time, and no interleaving of new and due cards. The settings copy explicitly says: "Due reviews always appear; this only limits new material" (`src/i18n/translations/en.json:278`). That is a deliberate retention-first policy, but its interaction with new-word acquisition is the product risk.

The default new-card limit is 10 per day. It is global across decks and is configurable from 0 to 100. Daily lesson completions in the Mandarin path also append `daily` events with `wasNew` and therefore consume the same allowance (`src/storage/database.ts:1634–1682`, `src/services/mandarinPack.ts:150–173`). Lesson completion does not itself check the limit; see F10.

### 3. Session behaviour on Again

For a daily rating, the screen computes the new schedule, writes the schedule and event, updates the in-memory card, then passes the quality to `advanceOnRate` (`src/screens/PracticeScreen.tsx:255–314`). On Again, the card is removed from its current position and appended to the end of the in-memory array; the index stays on the card that slid into its place (`src/utils/practiceSession.ts:94–120`). It is therefore shown again after the other cards currently in the session. If it is the only card, it can be shown again immediately.

This is better than a fixed delay in one respect: the delay adapts to the number of remaining cards. It is not a time-based learning step, though. Leaving the session after pressing Again means the card is not offered again later that day; its persisted next review is tomorrow. The "retry now" label is also inaccurate when many cards sit between the two showings (`src/i18n/translations/en.json:268`).

The existing event log records rating, mode, before/after ease/interval/repetitions, timestamps, session id and response time. It is a strong foundation for evaluating any replacement.

## Findings

### F1 — High — Again can exhaust a card's ease without giving it a useful relearning interval

**Evidence:** `src/utils/spacedRepetition.ts:20–37`, `src/utils/ratings.ts:15–20`, `src/utils/practiceSession.ts:100–111`, `src/screens/PracticeScreen.tsx:290–300`.

Every Again applies the full quality-0 ease penalty. For a card at 2.5, two Again ratings in one session produce 1.7 and then 1.3; the third and later ratings cannot lower it further. That can happen just by retrying a difficult new card twice within a few minutes. The low ease then depresses every later successful interval. Conversely, if the learner leaves after the first Again, there is no later-today relearning pass.

**Why it matters:** a few poor minutes can permanently slow a card's schedule, while a lapse gets less timely reinforcement than its "retry now" label suggests. This is likely to distort both retention and the difficulty signal used for future scheduling.

**Suggested change:** introduce explicit learning/relearning steps measured in minutes. A first Again could make the card due in, for example, 10 minutes (or after a configurable number of intervening cards), with one ease adjustment per lapse episode rather than one per retry. Only graduate it to a multi-day review after it is recalled successfully at the relearning step. Track lapse count and repeated leeches.

### F2 — High — Hard, Good and Easy are indistinguishable in their next due date

**Evidence:** `src/utils/spacedRepetition.ts:24–37`; `src/utils/__tests__/ratings.test.ts:13–22`; the interval previews in `src/screens/PracticeScreen.tsx:758–819`.

All three passing ratings follow the same 1-day, 6-day, then `round(interval * oldEase)` branches. They differ only in the new ease value, and that new value is not used until a later rating. The buttons therefore show the same next interval for a new card, the second review, and every mature review. The Easy button has no easy bonus in the current interval, and Hard has no short-term penalty beyond eventually reducing future ease.

**Why it matters:** a learner cannot use the buttons to schedule a genuinely easy card farther out or a difficult one sooner. The app records a difficulty choice, but every passing button gives the same immediately visible result. That weakens trust in the buttons and means the chosen signal can only affect the schedule indirectly, after later reviews.

**Suggested change:** make all four buttons produce distinct outcomes from the start. If retaining SM-2, add explicit Hard and Easy interval modifiers (and an easy bonus) before or alongside the 1/6-day rules. A four-button FSRS-style scheduler is the stronger long-term option. In either case, show the actual next interval and let outcome data validate the modifiers.

### F3 — High — Unbounded due-first sessions can starve new words

**Evidence:** `src/storage/database.ts:633–662`, `src/screens/PracticeScreen.tsx:121–134`, `src/screens/StatsScreen.tsx:98–103`.

Every started card that is due is included in the session before any new card. The queue has no due-review cap, no time estimate, and no reserved new-card slot. The fixed new allowance is based only on whether cards were introduced today, not on how large or overdue the review backlog is. New cards are also selected by oldest creation time across all eligible cards.

**Why it matters:** after a few missed days, a learner may have more due reviews in one session than they can finish. New words sit at the end and are never reached. Importing or generating fresh words does not help if older unseen cards and overdue reviews are always ahead of them. Conversely, raising the new-card limit when retention is already under pressure worsens the backlog. The priority order protects existing knowledge in the short term but can starve acquisition and lead to abandonment in the long term.

**Suggested change:** separate **admission** (should a new word be introduced at all today?) from **ordering** (how should today's due and admitted new cards be mixed?). Admit fewer new cards when the due burden or recent lapse rate is high; when the burden is normal, reserve a visible, bounded share of the session for new words and interleave them among due reviews. Do not simply put new cards first: protect overdue retention first, but make the new-word allowance adaptive rather than binary "after all due work".

A concrete starting policy:

1. Estimate workload from due count and expected time per card, with extra pressure for heavily overdue or low-ease cards.
2. Define a bounded session plan from the learner's available time, while keeping overdue cards accessible in a separate catch-up path.
3. Reserve a small number of new-word slots inside that plan (for example, a configurable share of the session) only when due pressure is below an agreed threshold.
4. When pressure is high, throttle or pause new introductions and tell the learner why. Do not silently hide due cards or claim new cards are "planned for today" when they cannot fit.
5. Re-evaluate the controller from observed retention and completion, rather than leaving it at a single fixed new-card limit.

### F4 — Medium — "Days" means local calendar-day boundaries, not elapsed days

**Evidence:** `src/utils/spacedRepetition.ts:39–48`; due comparisons in `src/storage/database.ts:633–642`.

The next due timestamp is local midnight of the target date. A card rated at 00:01 with interval 1 is due almost 24 hours later; one rated at 23:59 is due about a minute later. DST transitions change elapsed hours too. Due comparisons correctly compare instants, so this is **not a timezone conversion bug**. It is an unstated product definition of "1 day". It matters most for day-one learning and for any short relearning delay.

**Suggested change:** decide explicitly whether reviews are day-bucketed or elapsed-time scheduled. For short learning steps and consistent "again in N days" promises, store a `due_at` timestamp and compute it from an explicit review timestamp. If calendar-day semantics are intended, name them in the UI and keep due dates as local dates rather than ISO instants that happen to encode midnight.

### F5 — Medium — The schedule has no load smoothing, leech handling, or capacity bound

**Evidence:** deterministic interval calculation at `src/utils/spacedRepetition.ts:24–31`; repetition reset at lines 20–22; unbounded daily queue at `src/storage/database.ts:633–662`.

A whole batch of cards started on the same day receives exactly the same 1, 6, 15/16/13, ... day cadence. That creates synchronized review spikes. A card that keeps failing is re-queued indefinitely with no leech flag, suspension, or alternative action; it can consume a large share of every session. The scheduler also has no notion of a sustainable daily review budget.

**Suggested change:** add small deterministic interval fuzz (for example a stable ±5–10%, tuned and tested) to spread mature cards; cap or smooth daily workload while keeping overdue debt visible; define a leech rule after repeated Again/lapses (flag, lower priority, prompt for a card rewrite or temporary suspension). Any cap should be an admission/ordering policy, not deletion of due work.

### F6 — Medium — AI-generated new words are ranked from biased signals and do not feed a managed new-word queue

**Evidence:** `src/utils/dailyWords.ts:76–96,128–186`, `src/storage/database.ts:1725–1759`, `src/screens/HomeScreen.tsx:616–645`.

The Daily Words path can be useful, but its difficulty targeting is weak:

- `getAvgIntervalByLanguage` averages `reviews.interval` for every card. Cards have a review row with interval 0 from creation (`src/storage/database.ts:496–499`), so a large unseen inventory drags the average down. Target complexity is `ceil(avgInterval / 7)` capped at 5, a very coarse and easily biased proxy.
- The anchors are the three most recently reviewed cards, regardless of whether they were recalled successfully. A just-failed "Again" card can shape the next suggestions.
- Deduplication only compares the exact lower-cased, trimmed front against existing fronts. It does not dedupe within the candidate batch, handle punctuation/diacritics, or persist rejected/suggested words. The retry prompt says to avoid prior suggestions, but those words are not actually sent to the model.
- Complexity is self-assigned by the model. The imported card loses the `complexity` value and any candidate provenance, so the app cannot later learn which generated words worked.
- All five suggestions are imported as ordinary cards. Once admitted they compete by oldest creation time and global budget, not by a managed "new words to introduce" priority. Regenerating or discarding does not build a persistent, evaluated candidate pool.

**Suggested change:** separate a candidate inbox from cards. Rank candidates by usefulness/frequency, novelty against known vocabulary, prerequisites, diversity, and a calibrated difficulty estimate, not just the nearest self-rated complexity. Exclude recently lapsed items as anchors and compute level from successful/started cards (or a distribution rather than a zero-heavy mean). Normalise and deduplicate within and across suggestions, persist suggestion history and provenance, and measure first-review pass rate and later retention by candidate source so ranking can be improved from outcomes. Only admitted candidates should enter the flash-card queue.

### F7 — Medium/Low — Retention and workload reporting are too coarse to guide the trade-off

**Evidence:** `src/utils/reviewAnalytics.ts:57–77`, `src/storage/database.ts:1082–1141`, `src/screens/StatsScreen.tsx:244–337`.

The headline long-interval recall rate is lifetime data for cards whose previous interval was at least 21 days. It has no recency window, confidence interval, or breakdown by interval, ease, new/relearning state, or source. That makes it a poor steering signal for changing limits or intervals. The seven-day forecast does include already-scheduled reviews, but its new-card projection only adds today's planned new cards to tomorrow's count; it does not model later reviews or uncertainty, and it labels the hypothetical as "due". Those are useful planning simplifications but should not be read as a full retention forecast.

**Suggested change:** compute rolling (for example 28-day) retention overall and by interval bucket, first-review pass rate, lapse/leech rate, overdue age, and completion/workload. Show planned-new separately from scheduled due. Use these as guardrails for the admission controller and for tuning desired retention. The current event log already captures most of what is needed.

### F8 — Low — Scheduling is caller-computed and reads an implicit clock, weakening testability and concurrency safety

**Evidence:** `src/utils/spacedRepetition.ts:39–48`, `src/screens/PracticeScreen.tsx:264–274`, `src/storage/database.ts:835–902`.

`calculateSM2` calls `new Date()` internally, and `recordDailyReview` writes a `next` result supplied by the caller from an in-memory card snapshot. The recorded `reviewedAt` can differ from the time used to compute the due date. In normal single-device use this is fine, and the write queue plus atomic transaction protects against partial writes. It does mean tests cannot pin the due date reliably without injecting a clock, and two clients or a retried submission could last-write-wins an older schedule.

**Suggested change:** make the review timestamp/clock an explicit input to the scheduler, compute the transition inside the serialized write path from the latest stored state, and attach an idempotency key/session-plus-card identity. This also makes table-driven tests for DST, midnight boundaries, and replay straightforward.

### F9 — High for data integrity — Guided lesson targets without recall evidence are recorded as successful Hard reviews

**Evidence:** `src/services/mandarinPack.ts:109–128,150–173`; `src/content/lessonTypes.ts:136–145`; `src/content/mandarin/cafeLesson.ts:161–223`; `src/services/__tests__/mandarinPack.test.ts:144–155`; `src/utils/ratings.ts:15–20`.

Lesson completion starts by assigning `hard` to **every** target phrase, then overwrites the rating only for targets that have a scored `build` or `speak` step in the included lesson path. The remaining targets never had an individual recall assessment, and with a five-minute lesson a target whose only build step is `standard-plus` is skipped yet still remains `hard`. In SM-2 terms quality 3 is a successful, effortful recall: it increments repetitions, sets a first interval, changes ease and causes the event to count toward `reviewsToday`. A test explicitly confirms that the café lesson's unassessed `hello` target is recorded as `hard`.

**Why it matters:** exposure in a dialogue, pattern notice or skipped exercise is being represented as demonstrated recall. That overstates retention, consumes new-card budget, and feeds misleading evidence into any future calibration. The delivery notes say the short path should not claim skipped can-do evidence, so the card-scheduling data currently sends a different message from the can-do rollup.

**Suggested change:** only apply SM-2 ratings to target phrases with a scored recall/speaking result. Give merely introduced or supported-without-recall targets an explicit `introduced` or `unassessed` state, or schedule a first exposure review without incrementing the successful-repetition count. Do not default unknown results to Hard.

### F10 — Medium — Guided lessons are a second, uncapped admission path for new cards

**Evidence:** `src/services/mandarinPack.ts:150–175`; `src/storage/database.ts:1634–1683`; `src/storage/database.ts:646–660`; `src/screens/HomeScreen.tsx:95–100`; `docs/product/phase-1-delivery.md:68–70`.

Completing a Mandarin lesson schedules every target card directly, without checking `dailyNewCardLimit`. Even with the setting at 0, the lesson introduces its full target set. Because those first reviews are stored as `daily` events with `wasNew`, they then reduce the general flash-card allowance shown elsewhere on Home. The guided allowance is undocumented as such and has no explicit cap or workload forecast.

**Why it matters:** two paths make the same "new card today" decision under different rules. The lesson path can overrun the learner's stated capacity and starve the ordinary deck queue; a limit of 0 does not actually mean no new cards that day. A deliberate guided-lesson allowance could be reasonable, but it should be a policy rather than an accident of implementation.

**Suggested change:** route every first exposure through one admission controller. Either count guided targets against the same daily cap (while letting the learner continue the lesson and leaving overflow cards pending), or define a separate guided allowance with its own user-visible limit and workload accounting. Recheck the budget at commit time, not only when building a practice queue.

### Other lower-priority edges worth recording

- The new-card budget is keyed to the local-date string stamped on each event. Travelling across a date boundary or changing the device clock can refill or shift that budget (`src/storage/database.ts:843–844`, `src/utils/reviewAnalytics.ts:41–55`). If this matters, define an explicit study-day boundary independent of clock travel.
- Legacy history backfill marks all events `was_new = 0` (`src/storage/database.ts:205–240`). That honestly avoids inventing an introduction timestamp, but on the migration day it also lets previously introduced cards escape the new-card budget. Treat it as a one-time intentional tradeoff.
- The legacy `updateReview` helper silently updates zero rows if a schedule row is missing (`src/storage/database.ts:728–740`). The real daily path detects and repairs this; the unused helper remains a footgun for tests or future callers.
- `advanceOnSwipeLeft` still models daily swipe-left as advancing without scheduling, while its tests describe that behaviour (`src/utils/practiceSession.ts:64–80`, `src/utils/__tests__/practiceSession.test.ts:68–100`). The live screen intercepts the gesture and calls the Again path correctly, so this is stale helper/test debt rather than current user behaviour.

## What already works

- Unseen cards are excluded from the due list despite their 1970 placeholder date.
- New cards are counted only after their first daily review and the remaining day's allowance is subtracted.
- Due reviews are deterministic and oldest-first; ties are broken by id.
- Daily scheduling uses a serialized write queue and a transaction, and every attempt is appended with before/after state.
- The stale-snapshot bug after Again then Good is covered by regression tests and the fix is sound.
- Free-flow practice is explicitly non-scheduling and is logged separately.
- The key scheduling paths have focused tests, all passing (6 suites, 155 tests).

## Prioritised improvement plan

### Do first: make the daily contract credible

1. **Implement timed relearning and cap repeated-lapse penalties.** Add learning/relearning state and a due-at timestamp; schedule Again for minutes, re-queue it by due time rather than merely array position, apply at most one ease hit per lapse episode, and graduate after a successful relearning step. Add leech flagging.
2. **Give Hard, Good and Easy distinct immediate outcomes.** Fix the degenerate 1/6-day behaviour, show the exact next due date, and validate the chosen modifiers from observed retention. Prefer evaluating a four-button FSRS-style model rather than indefinitely patching SM-2.
3. **Replace the static "all due, then fixed new" rule with an adaptive admission and session plan.** Use due pressure, recent retention, and available time to decide how many new words to introduce; reserve and interleave those slots when pressure is manageable. Preserve access to all due work via a catch-up path.
4. **Make guided-lesson scheduling honest and put it under the same admission policy.** Do not turn unassessed exposure into a successful Hard recall. Either count guided targets against the shared daily limit or give them an explicit, forecast and user-visible allowance.

### Do next: improve intake and load quality

5. **Turn Daily Words into a persistent candidate pipeline.** Deduplicate properly, remove the zero-interval bias from the level estimate, stop using recently failed cards as anchors, persist complexity/provenance and suggestion history, and rank by usefulness plus novelty. Measure first-pass recall and retention by source.
6. **Add load spreading and fairness.** Deterministic fuzz, cross-deck rotation or weighted priority for new cards, and a sustainable per-day workload allowance. Do not let the oldest unseen cards in one deck permanently hide a newly added useful word.
7. **Add an explicit desired-retention target and calibration loop.** Use recent review history to tune intervals/ease modifiers/daily limits; report retention by interval and new-card source. Lower new intake when retention or completion falls; raise it only when there is headroom.
8. **Upgrade forecasting and observability.** Separate scheduled due from hypothetical new work, project mature review load over the horizon, and show rolling retention, overdue age, leeches, and throughput. Keep the existing append-only history as the source for these measures.

### Engineering guardrails for the changes

9. **Make time explicit and add table-driven tests.** Inject a clock/review time, write scheduler transitions from current stored state, and cover: all four first/second/third-review paths, repeated Again in one session, closing after Again, due at local midnight vs elapsed 24 hours, DST, multi-deck fairness, backlog throttling, and replay/concurrency. Assert invariants such as `Hard interval ≤ Good interval ≤ Easy interval` (with any intended exceptions documented) and bounded daily new introductions.

Suggested success measures after rollout: new words introduced per active day and completion of planned new slots; due backlog age and completion; 7/28-day recall for new versus mature cards; lapse and leech rate; and the share of sessions that end before reaching the admission limit. Compare against a baseline before changing defaults.

## Limitations

- This is a source audit, not a controlled learning experiment. The interval examples are arithmetic from the code and do not claim that those exact gaps produce the best retention.
- The focused test run is evidence that current intended behaviour is covered, not that the learning policy is effective. There were no tests pinning timezone/midnight boundaries or the elapsed-time meaning of "1 day".
- No runtime profiling was performed. The queue and stats functions load all relevant cards/events into memory, so large libraries may eventually need SQL-side pagination and indexing as a separate performance workstream.
