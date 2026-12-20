# Phase 1 delivery — Mandarin flagship

**Status:** implemented and verified
**Flagship language:** Mandarin Chinese (`zh-CN`)
**First mission:** order a coffee or tea, ask the price, and handle “for here or to go?”

Phase 1 turns the Phase 0 evidence engine into a first real learner loop: a goal and time-budget onboarding, a Today plan on Home, one complete mixed-skill lesson with bundled Mandarin audio, honest completion evidence, and automatic return reviews.

## The learner loop now

1. **Today on Home** — if no plan exists, a “Your first Mandarin mission” card opens setup. With a plan, the same card shows today’s one next action, estimated minutes, and progress.
2. **Onboarding** — a four-step setup: mission preview → starting point → daily time (5 / 10 / 15 minutes) → summary. It stores the learner profile only; it does not add curated cards to the library yet.
3. **Lesson** — `Coffee or tea, please` mixes real audio, an encounter dialogue, a notice/pattern step, tile-building, an audio comprehension check, and a speak-and-self-check step. The 10-minute path has seven steps. The 5-minute path skips the price-building exercise; the 15-minute path adds a shadowing round.
4. **Proof** — the learner sees each can-do either **On your own**, **With support**, or **Needs another try**, with the evidence behind it. Nothing is marked independent if the learner needed the answer, the model, or a retry.
5. **Return** — all six target phrases become cards in a built-in `Mandarin Starter` deck and are scheduled through the Phase 0 SM-2 engine for tomorrow. Next day, the Today card becomes “Review your Mandarin phrases” and opens the existing daily review for that deck.

## Existing card modes stay alongside Today

The Mandarin Today card is additive; it does not replace the flashcard modes. Home still renders the existing hero and **Practice Mode** cards for Daily Review and Freeflow, the reverse toggle, and deck-level Practice from the library. The existing flip/swipe player remains usable:

- **Daily:** tap to flip; swipe left on the back = Again (now through the same requeueing path as the Again button); swipe right on the back = peek at the front.
- **Freeflow:** tap on the back or swipe left = next card; swipe right on the back = peek at the front; no SM-2 writes.
- Decks, templates, import/export, the freeflow count picker, and deck-detail practice are unchanged in access.

The Today card is layered above that existing Home content. When the Mandarin path has nothing due, the library modes are still available below it.

## What is in the first Mandarin pack

### Target phrases

| Key | Hanzi | Pinyin | English |
|---|---|---|---|
| `hello` | 你好。 | Nǐ hǎo. | Hello. |
| `order_coffee` | 我要一杯咖啡。 | Wǒ yào yì bēi kāfēi. | I’d like a cup of coffee. |
| `order_tea` | 我要一杯茶。 | Wǒ yào yì bēi chá. | I’d like a cup of tea. |
| `how_much` | 多少钱？ | Duōshao qián? | How much is it? |
| `for_here` | 在这儿喝。 | Zài zhèr hē. | For here. |
| `to_go` | 带走，谢谢。 | Dài zǒu, xièxie. | To go, thank you. |

The lesson also exposes the four-line café dialogue: the worker asks “您好，您要点什么？”, you order a coffee, the worker asks “您在这儿喝还是带走？”, and you answer “to go, thank you” and ask the price. The notice step explains the `我要一杯…` frame, `杯` as a measure word, and the tone change `yī → yì` before `bēi`.

### Lesson steps

| Step | Kind | What it checks / teaches |
|---|---|---|
| `mission` | Mission framing | Sets the real-world task |
| `meet_dialogue` | Dialogue with per-line audio | Encounter before testing |
| `notice_order_pattern` | Notice / teach | Phrase audio, pattern, pinyin, tone note |
| `build_tea` | Build from tiles | `我要一杯茶。` (recall) |
| `build_price` | Build from tiles | `多少钱？` (recall; skipped in the 5-minute path) |
| `choose_here_or_to_go` | Listen + choose | What is the worker asking? (listening) |
| `speak_to_go` | Record/playback, model audio, self-check | Answer with `带走，谢谢。` (speaking) |
| `shadow_dialogue` | Play and repeat | Extra rhythm practice (15-minute path only) |

The lesson uses ten bundled `zh-CN` WAV clips generated locally with the open-weight Kokoro-82M-v1.1-zh model (voices `zf_001` for the café worker and `zm_010` for the customer/target phrases, speed 0.92). Audio is offline once the app is installed; no cloud account or API key is required.

## Honest evidence rules

- **Listening choice**: first-try correct and no answer reveal → independent; correct after a retry or with the answer shown → supported.
- **Tile build**: first check correct with no wrong attempt and no answer reveal → independent; correct after a retry or reveal → supported.
- **Speaking**: a one-point self-check after optional recording. “I said it on my own” is only selectable if the learner has not revealed the model. If the model was revealed, the attempt is supported. “Not yet” is its own status; it is never displayed as supported success and schedules that target as a lapse (`again`), not a successful review.
- Can-do rollups are conservative: every contributing step must be independent for the can-do to be independent.
- `lesson_attempts` records scored steps with step, capability, format, correctness, support used, response/feedback, timestamp, and duration. `can_do_evidence` records the rollup with evidence text. `lesson_sessions` records completion, step totals, outcome, and duration.

## Persistence and scheduling

Migration 2 adds:

- `learner_profile` — language, goal, comfort level, daily minutes.
- `pack_decks` and `pack_items` — mapping from the curated pack to its built-in deck/cards.
- `lesson_sessions`, `lesson_attempts`, `can_do_evidence` — lesson proof and attempt history.

Curated cards are created **only on lesson completion**, not during onboarding. That keeps the general Daily Review queue free of Mandarin cards before the lesson has taught them. Completion is one SQLite transaction covering the session, can-do evidence, and all target-card schedules; retrying with the same session id is a no-op. Card seeding is idempotent and repairs missing cards. The built-in Mandarin deck and its cards are protected from deletion in both the UI and database layer, so Today cannot be stranded by deleting its review cards.

Each completion schedules all six target cards with `recordDailyReview` (first interval: one day) so they participate in the same `reviews`, `review_events`, streak, and workload metrics as any other card. Cards whose exercise was independent receive a Good-style rating; exposed or supported targets get Hard. No speech-recognition claim is made: speaking evidence is explicitly learner self-report after an optional record/playback comparison.

## Architecture

- **Content** — `src/content/mandarin/cafeLesson.ts`, `audio.ts`, and shared types in `src/content/lessonTypes.ts`. `getLessonSteps` enforces the time-budget variants; `evaluateCanDos` is pure and unit-tested.
- **Audio** — `AudioButton` uses `expo-audio`; `SpeakPractice` uses its recorder and permission API. The optional recording/playback flow works without blocking the lesson when microphone permission is denied.
- **Orchestration** — `src/services/mandarinPack.ts` seeds cards, records evidence, and completes a lesson; `src/services/mandarinPlan.ts` derives setup / lesson / review / done states for Home.
- **UI** — `MandarinOnboardingScreen`, `LessonScreen`, `MandarinTodayCard`, Home integration, new stack routes.
- **Dependencies/config** — added `expo-audio` at the Expo SDK 58 compatible version with `expo install`; its config plugin is registered in `app.json`. The local ignored Android manifest was also given `RECORD_AUDIO` for this dev checkout (a fresh prebuild would add it from the plugin).

## Verification

- `npx tsc --noEmit` passes.
- `npx jest --passWithNoTests` passes: **43 suites, 381 tests** with `--runInBand` and default workers.
- `npx expo export --platform web` succeeds and includes all ten Mandarin WAV assets in the exported bundle (re-run after an audio replacement).
- Tests cover Mandarin content integrity, audio-key coverage, time-budget step selection, independent/supported/not-yet can-do scoring, onboarding walkthrough, Today card actions, full 10-minute lesson UI completion, lesson-data persistence, atomic completion retry, pack seeding, protected pack content, scheduling, and Today state transitions.

## Deliberate limits for this milestone

- **One complete lesson, not a full curriculum.** The pack infrastructure supports more lessons, but only one is authored now. The next step is another high-value Mandarin mission using the same pipeline.
- **English explanations inside the Mandarin pack.** App chrome is translated in English and Chinese; the lesson’s teaching translations are English by design for an English-speaking beginner. Additional base languages are future work.
- **No automated speech scoring.** This release uses record/playback and honest self-check. Validated intelligibility feedback belongs in Phase 2/3.
- **No mid-lesson resume.** Leaving mid-lesson leaves an incomplete `lesson_sessions` row; re-entering starts a new session.
- **Review return dates are real.** The Today card now counts and names the earliest actual `next_review_date`, rather than always promising “tomorrow”.
- **Audio provenance.** WAVs were generated from `assets/audio/mandarin/manifest.json` using the Apache-2.0 `hexgrad/Kokoro-82M-v1.1-zh` open-weight model, run locally with `kokoro` 0.9.4 (voices `zf_001` and `zm_010`, speed 0.92). No cloud account is required. The previous Windows Huihui SAPI clips were a prototype and have been replaced. Re-check the model card/voice provenance before public release and keep a native-speaker pronunciation check. Regeneration script: `scripts/generate-mandarin-audio.py`.
- **Review behaviour after the lesson uses the Phase 0 flip/rating player.** A mixed-skill review using the same lesson player is the next Phase 2 step.
- **Device hardware was not exercised in this environment.** `expo-audio` is mocked in Jest and the web export bundles successfully; microphone permission and actual native playback/recording still need a device smoke test.
