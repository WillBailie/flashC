# Linguivity as a fluency companion

**Status:** direction approved. The first maintenance loop shipped with the Phase 3B voice beta (see `phase-3b-progress.md`). Escalating intervals, coach/path changes and a full companion home remain follow-up work.

## The shift

The current app is good at getting a learner from “I know nothing” to a few useful Mandarin missions. That is a course shape: lessons are completed, goals finish, and the learner can reasonably ask “now what?”

The next version should have a second shape: **keep what I learned usable**. A language is not a curriculum you finish; it is a set of capabilities you keep in circulation. The app should become the place that brings those capabilities back at the right moment, in the right context, without manufacturing more new content to feel productive.

## What the app already has

- A can-do path with separate recognition, listening, writing and speaking evidence.
- A mastery ladder ending in `maintained`, earned by a delayed independent proof.
- Weekly coach data and a due-review queue.
- Curated scenarios with a surprise turn and evidence into the same capability state.
- A Today planner that explains its choices and offers alternatives.

These are strong foundations. The missing piece is what happens **after** a can-do becomes independent/maintained.

## The gap in today’s loop

1. `findReturnCandidate` only considers modalities whose current level is `independent`. Once a return check succeeds and the level becomes `maintained`, that skill is never scheduled again by the planner.
2. When all three lessons are done and no vocabulary is due, Today’s final state is `done` with the message “All three goals are complete and no reviews are due today.” That reads like an ending, not a companion.
3. The weekly coach primarily reports new independent can-dos and due review cards. It does not answer “what can I still do, and what should I use soon before it fades?”
4. Scenarios exist and are reusable, but they are optional links; they are not part of a deliberate maintenance rhythm.
5. Progress language still centers new content (“0 of 3 missions complete”, next lesson). Time-to-fluency is more than content coverage.

## The fluency companion model

Think in three recurring modes rather than one course funnel:

### Build

Guided lesson missions continue to introduce new capabilities. This remains the main path for a new learner.

### Use

Scenarios and “real-world” variations put already-learned Mandarin into different contexts, with a surprise turn. Voice replies will make this a spoken exchange. These are not new grammar lessons; they are ways to make the language available under a little pressure.

### Keep

A light maintenance loop resurfaces can-dos that are at risk of going quiet, and keeps a small number of productive skills warm. This mode should work even after a learner has “finished” every lesson, and should be enough by itself on a busy day.

Today should choose among Build, Use and Keep by evidence, learner intent and time budget. The plan should not always prefer new content when a meaningful maintenance need is due.

## Maintenance principles

- **Maintained is a phase, not a shelf.** Any independent or maintained can-do gets a next-use horizon.
- **Space it out, then keep spacing it.** Early checks are closer together; successful proofs lengthen the interval. The goal is durable access, not daily drilling.
- **Use it, not only recognise it.** Productive capabilities (writing/speaking) should come back through short production tasks and scenarios, not only review cards.
- **Same can-do, new situation.** Refresh through changed context and surprise, not verbatim repetition. This is where return checks and scenarios meet.
- **Protect against overload.** At most one primary maintenance action per Today plan; no infinite queue. A skipped maintenance check goes back into the pool without guilt or “falling behind”.
- **Make the value visible.** Show “still yours” evidence: what you used recently, what you can still do, when something was last proved. Do not reduce progress to streak or new-lesson count.
- **Learner control.** A learner can choose “keep it warm today” instead of another new lesson. After the core goals, expansion content should be optional, not the only reason to return.

## Concrete loop to build

### 1. A maintenance clock

For each can-do/modality that is `independent` or `maintained`, derive a next-maintenance due date from the attempt history:

- first independent proof → return check after at least 3 days (current behaviour);
- first delayed successful proof → maintained, next refresh after ~14 days (**shipped as the first fixed horizon**);
- each further spaced success → longer interval (for example 28, 56, 84 days, capped around 90);
- if a later proof falls to `with_support` or `seen`, the clock shortens again.

The exact intervals are a product hypothesis to validate. The important parts are: repeated use, expanding gaps and evidence-based rescheduling.

### 2. Today in maintenance mode

- When a maintained skill is due, it becomes a scored Today candidate (same weighted planner) with a reason such as “You proved this 16 days ago. Use it once in a new café situation to keep it warm.”
- Opening it should use a **changed-context** challenge (scenario/return check), not a replay of the original lesson step.
- After all lessons are complete, there is no dead-end `done` state. Today says what is steady, what is due for a refresh, and offers a short way to use Mandarin right now. A scenario counts as the Use path even when no maintenance check is due.
- A learner can choose “just keep it warm today” as an explicit override; Today offers a maintenance/scenario option before pushing optional expansion.

### 3. Fluency-aware coach and path

- Weekly coach gains “still yours” (recently used independent/maintained capabilities) and “use soon” (oldest clean proof whose refresh is approaching).
- Can-do path shows last proof and the next refresh horizon, not only a static level badge.
- Leaderboard-like or streak metrics stay secondary. Primary metrics: capabilities kept usable, successful changed-context use, and return after a week away.

### 4. A companion lifecycle

- **First week:** learn and use a first scenario; return checks begin.
- **Weeks 2–4:** interleave new missions with short changed-context uses; weekly coach shows what is becoming durable.
- **After the core goals:** maintenance mode is the default home, with optional expansion goals/new languages. The app is useful without anything new being added.
- **After time away:** the app returns with a short, achievable refresh path rather than a wall of backlog and shame.

## What “working” means

Primary measures:

- **Retained can-dos:** share of independent capabilities still successfully used after 30 and 90 days.
- **Maintenance success:** will this can-do still be usable after a gap? Track independent success in a changed context.
- **Post-curriculum weekly use:** learners who keep using Mandarin after completing the three core missions.
- **Return after gap:** likelihood of a useful session after 7+ days away, and time to first successful use in that session.
- **Proof coverage, not review volume:** how many capabilities have recent evidence of being usable, not how many cards were reviewed.
- **Workload health:** maintenance due count stays small; agreement between planned and completed maintenance; no growing guilt backlog.

Guardrails:

- Maintenance does not become infinite Anki debt.
- A single noise/accent/recogniser failure does not reduce a mastery claim.
- New-content pushes do not crowd out due maintenance when learning value is roughly equal.
- A learner can stop new lessons without losing the value of the app.

## First implementation slice (shipped with the voice beta)

Keep it small and testable:

1. **Done:** `findReturnCandidate` now also returns `maintained` skills once 14 days have passed since their last proof, with a distinct "quick refresh" reason. The plan reuses the existing return-check route and changed-situation content.
2. **Done:** the all-clear `done` message no longer reads as an ending: it says today’s plan is complete, the Mandarin is steady, and points to using it in a scenario or coming back for a refresh.
3. **Shipped first fixed horizon:** 14 days for maintained skills. Progressive 28/56/90-day stretching is designed but not implemented yet.
4. **Still next:** expose the next-refresh horizon on CanDo path, add “still yours / use soon” to the weekly coach, add an explicit “just keep it warm today” override, and track a local retention report. Longer interval progression needs proof-count/history beyond the current derived state.

The voice-first slice already in `phase-3-voice-slice-scope.md` is the **Use** path for this model. It should not create a new mastery dimension; it should make learned speaking capabilities easier to reuse.

## Explicit non-goals

- A generic streak/XP system that rewards attendance without use.
- Infinite new lessons as the only reason to return.
- Endless revision of every card; maintenance is a small, spaced, productive loop.
- Guilt notifications or “you’re falling behind” language.
