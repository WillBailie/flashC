# Phase 2 progress — capability engine

**Status:** first slice implemented and verified; Phase 2 continues
**Scope:** Mandarin flagship · three goals · 11 curated can-dos
**Built on:** `b424990` (completed Phase 1)

Phase 2 starts by changing what the app can honestly claim. The Phase 1 rollup still exists for each lesson session, but it is no longer the only evidence model: a derived capability state now keeps listening, sentence building, and speaking separate for every can-do.

## Modality-separated evidence

`src/services/capabilityEngine.ts` derives state from append-only `lesson_attempts` and successful Daily review events; it never overwrites history. The current can-do map has 25 can-do/modality pairs:

- **Recognition** — successful Daily review cards mapped to the can-do's target phrases.
- **Listening** — the choice step in a lesson.
- **Sentence building** (`writing`) — the tile-build step, the app's first productive writing format.
- **Speaking** — the record/playback + self-check step.

Recognition is deliberately conservative: every mapped phrase must be at least recognised before the can-do earns recognition. A failed latest review falls back to `seen`; a successful review after a six-day (or longer) gap promotes recognition to `maintained`.

For each step, the **latest attempt** sets the current state:

| Level | How it is earned here |
|---|---|
| `not_started` | No attempt for that can-do/modality |
| `seen` | Attempted, but the latest attempt was not correct or there is no result yet |
| `recognised` | Listening first-try success or a successful mapped Daily review card (receptive evidence is not counted as a production win) |
| `with_support` | Correct after a retry, answer reveal, model, or supported self-check |
| `independent` | Production success with no support |
| `maintained` | A later independent success separated from an earlier independent success by at least three days |

Writing builds and speaking self-checks never bleed into each other. A failed speaking check remains “Seen” even when the listening check was recognised. When a future lesson has more than one step for the same modality, the least advanced step is reported rather than overstating.

## Can-do path and receipts

New stack screen: **Can-do path** (`src/screens/CanDoPathScreen.tsx`), opened from **“See what you can do”** at the bottom of the Mandarin Today card.

- Summary: skills with evidence (`n/25`), independent or maintained skills, maintained skills.
- Each goal lists its can-dos; each can-do shows one row per modality with a level badge, a plain-language receipt, and the latest attempt date.
- Rows with no evidence show “Not started” rather than an inferred claim.
- The screen also contains the weekly coach card described below.

## Weekly coach

`src/services/weeklyCoach.ts` builds a seven-day report from real attempts, evidence rows, sessions, and today's plan:

- **This week** — completed mission sessions and scored attempts in the last seven local days.
- **What changed** — can-dos whose first independent evidence occurred in the window. It does not count repeated evidence as new.
- **What needs attention** — modalities whose latest evidence is `seen` or `with_support`, plus the due review count when the planner sees overdue cards.
- **Next step** — the planner's title and explanation.

The builder is pure and unit-tested. Empty history returns empty change/attention lists, not celebratory or invented text.

## Explainable planner and delayed return checks

`getMandarinTodayPlan` now scores the valid activities instead of using only a fixed priority order. Each score is `0.50 × forgetting risk + 0.30 × skill gap + 0.20 × goal value`, multiplied by a time-fit factor (a candidate that would exceed the daily budget is discounted). The weights live in a small exported `scorePlannerCandidate` function and are unit-tested. The planner returns a `reason` for every non-setup state.

Candidates:

- **Due reviews** — risk rises with due count and overdue days; the minutes estimate is capped within the daily budget.
- **Next incomplete lesson** — chosen-goal-first ordering; gap comes from the evidence state of its can-do/modalities.
- **Delayed return check** — any can-do/modality whose latest independent proof is at least three days old and not yet maintained; risk rises with those days.
- **Done** — no candidate exists.

The best-scoring candidate becomes the primary Today action. Every other valid candidate is shown under **“Other good options”** with its own reason, giving the learner an explicit override. A single due review can edge out a brand-new selected-goal lesson; an older independent proof can outrank the next lesson when its forgetting risk is higher; due-review volume pushes review clearly ahead. All of these rankings are covered by tests.

The **return check is now a new situation, not a replay of the mission**. `src/content/mandarin/returnChallenges.ts` gives every can-do a fresh scenario, prompt, tip, and target phrase. Writing can-dos rebuild the target phrase with tiles; speaking can-dos use the existing record/playback + self-check in the new scenario. The screen records the attempt against the original lesson step (and modality), so a later independent success ≥3 days after the first independent proof advances that same can-do/modality to `maintained`. Showing the answer or a corrected mistake records `with_support`; a failed speaking self-check records `seen`; these stay in practice rather than claiming maintenance. The return check then clears from Today.

The Today card shows the reason, a separate return-check state, the other-options list, and the progress link in all active states. The busy-day 5-minute fallback still sits under the lesson state. The stretch follows the goal of the chosen activity.

## Production feedback

Wrong builds now get one high-leverage correction instead of a generic retry message. `src/utils/productionFeedback.ts` classifies the gap as missing piece, extra piece, word order, punctuation, or word choice; the lesson shows the matching hint while keeping the answer hidden and the retry open. When a corrected attempt is recorded, its existing `feedback` text includes the error tag that was encountered (for example `[error:word_order]`), so the attempt history retains what went wrong.

Build steps offer three **additive** production modes, with tiles still the default:

- **Tiles** — the original build interaction, unchanged.
- **Type it** — type the whole sentence in Chinese. Input is trimmed, spaces ignored, and ASCII or full-width punctuation accepted. Wrong answers use the same targeted hints and retry loop.
- **Fill in the blank** — type only the missing word/phrase in a cloze version of the sentence. Every build step has a validated cloze where `before + answer + after = full answer`.

Recorded attempts keep the format (`build`, `typed`, `cloze`) in `lesson_attempts.format`; the capability engine still treats them as the same writing step/can-do because the step, not the input method, defines the modality.

The speaking step now has a **speech feedback beta** panel after self-check. It reacts to the learner's rating (independent / support / not yet), gives a concrete focus for another take, and offers **Record another take** (clears the rating and model reveal) or **Skip extra take**. It explicitly states that it uses the recording, model comparison, and self-check — it does not claim automatic pronunciation scoring or ASR confidence. The existing record/playback + self-check flow remains the source of speaking evidence.

## Files added or changed

- `src/services/capabilityEngine.ts` + tests — pure derivation of modality state, totals, receipts.
- `src/services/weeklyCoach.ts` + tests — pure seven-day report builder and loader.
- `src/screens/CanDoPathScreen.tsx` + test — can-do path and weekly coach UI.
- `src/screens/ReturnCheckScreen.tsx` + test — new-situation return proof for writing tiles and speaking self-check; records against the original step/modality.
- `src/content/mandarin/returnChallenges.ts` — 11 changed-context return challenges (one per can-do).
- `src/screens/MandarinTodayCard.tsx` — reason block, return-plan state, alternative-option rows (explicit override), progress link; tests updated.
- `src/services/mandarinPlan.ts` — weighted planner scoring, alternative candidates, evidence-aware stretch; tests updated.
- `src/storage/database.ts` — `getAllLessonAttempts` and `getAllCanDoEvidence` readers.
- `src/content/mandarin/*Lesson.ts` — `recognitionPhraseKeys` map all 18 target phrases to can-do statements.
- `src/navigation/AppNavigator.tsx`, translations, docs.
- `src/utils/productionFeedback.ts` + tests — pure error diagnosis; LessonScreen shows the hint and tags the recorded feedback.
- `src/utils/productionFeedback.ts` — typed-answer normalization plus same-tag diagnosis; `src/content/mandarin/*Lesson.ts` carry cloze metadata and speech focus tips; `LessonScreen` exposes the three production modes and the speech beta card.

## Verification

- `npx tsc --noEmit` passes.
- `npx jest --passWithNoTests`: **49 suites, 421 tests** pass with `--runInBand`.
- New tests cover: empty path, recognition/listening/writing/speaking separation, latest-attempt replacement, support vs independent, three-day maintenance threshold, recognition from successful/partial/failed/spaced reviews, totals, return candidate timing, weekly new-independent logic, weak-modality attention, empty coach, planner weights and time-fit penalty, due-review-vs-lesson and old-proof-vs-next-lesson ranking, alternatives/override, return → maintained → done, the new-context return challenges (one per can-do, fresh speaking scenarios), ReturnCheckScreen writing and speaking recording, the can-do path UI, targeted build-feedback diagnosis, typed normalisation/diagnosis, cloze validity for every build, typed and cloze lesson recording, and the speech beta panel.
- The standalone release APK is rebuilt and installed on the Pixel 3a emulator after this slice.
- Live emulator smoke test: with a four-day-old independent proof, Today offered a return check; the station-kiosk writing task recorded `build_tea` as independent and showed **Maintained**. The emulator state was then restored to the previous 9/25 evidence and café-next plan.
- Live format smoke test: the café build step shows **Tiles · Type it · Fill in the blank**; the cloze view renders “我要一杯＿＿＿。” with the missing-part input. The pre-check database was restored afterward.

## Still open in Phase 2

- Bounded, managed AI with provenance and validation inside the loop; the offline core remains the default.
