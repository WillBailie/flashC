# Phase 1 delivery — Mandarin flagship

**Status:** implemented and verified
**Flagship language:** Mandarin Chinese (`zh-CN`)
**Goals:** order at a café · meet someone new · find your way

Phase 1 turns the Phase 0 evidence engine into a real learner loop: a goal and time-budget onboarding, a Today plan on Home, three mixed-skill Mandarin lessons with natural local audio, honest completion evidence, automatic return reviews, a busy-day fallback, and a goal-aware daily stretch.

## The learner loop now

1. **Today on Home** — with no plan, a “Your first Mandarin mission” card opens setup. With a plan, the card shows one primary action, its minutes, the current goal, progress (`n` of 3 missions), due reviews, and a short fallback when time is tight.
2. **Onboarding** — five steps: mission preview → choose your goal → starting point → daily time (5 / 10 / 15 minutes) → summary. It stores the learner profile only; it does not add curated cards to the library yet.
3. **Lesson** — each mission mixes real audio, an encounter dialogue, a notice/pattern step, tile-building, an audio comprehension check, and a speak-and-self-check step. The 15-minute path adds a shadowing round; the 5-minute path skips the standard-plus build.
4. **Proof** — the learner sees each can-do as **On your own**, **With support**, or **Needs another try**, with the evidence behind it. Nothing is marked independent if the learner needed the answer, the model, or a retry.
5. **Return** — completing a lesson creates only that lesson’s six target cards in the built-in `Mandarin Starter` deck. Due reviews take Today’s first slot; once the review queue is clear, the next unfinished lesson becomes the primary action again.

## Three curated goals

| Goal | Lesson | Why it matters |
|---|---|---|
| `first-trip-cafe` — Order at a café | `zh-cafe-01` · **Coffee or tea, please** | Order a drink, ask the price, and handle “for here or to go?” |
| `introductions` — Meet someone new | `zh-intro-01` · **Nice to meet you** | Ask names, share where you are from, say “Nice to meet you,” and ask to practise Mandarin. |
| `getting-around` — Find your way | `zh-transit-01` · **Find the subway** | Excuse yourself, ask where the subway is, follow “straight” and “turn left,” check the distance, and confirm you understood. |

The chosen goal’s lesson comes first; the other two follow in starter-path order. Editing the plan changes the order without deleting progress.

### Café targets

`你好。` · `我要一杯咖啡。` · `我要一杯茶。` · `多少钱？` · `在这儿喝。` · `带走，谢谢。`

### Introductions targets

`你叫什么名字？` · `我叫大卫。` · `很高兴认识你。` · `你是哪国人？` · `我是英国人。` · `我想练习中文。`

### Getting-around targets

`打扰一下，地铁站在哪里？` · `一直往前走。` · `在路口左转。` · `远吗？` · `走五分钟就到了。` · `明白了，谢谢！`

Each lesson also includes its own short dialogue with roles and audio; the full text, pinyin, translations, notes, steps, and can-dos live in `src/content/mandarin/`.

## Time budgets and the busy-day fallback

- `5 minutes` — core steps only; for example the café lesson skips `build_price`.
- `10 minutes` — adds the standard-plus build; this is the default.
- `15 minutes` — adds a full shadowing round.
- For learners whose daily plan is 10 or 15 minutes, Today offers a secondary **“Only got 5 minutes? Take the short lesson”** action. It opens the same lesson on the 5-minute path and completes with that path’s evidence set, so skipped can-dos are not claimed. Learners already on 5 minutes do not see a redundant fallback.

## Goal-aware daily stretch

The Today card includes one optional “Daily stretch” line from the goal the learner is working on (a dialogue line, not a target card). It rotates by local day, shows hanzi/pinyin/English, and can be played with bundled audio. For learners on the Mandarin path this is the stretch inside the plan; the legacy AI Daily Words card is hidden for them and remains available to everyone else. It never creates a card or changes scheduling.

## Honest evidence rules

- **Listening choice**: first-try correct and no answer reveal → independent; correct after a retry or with the answer shown → supported.
- **Tile build**: first check correct with no wrong attempt and no answer reveal → independent; correct after a retry or reveal → supported.
- **Speaking**: a one-point self-check after optional recording. “I said it on my own” is only selectable if the learner has not revealed the model. If the model was revealed, the attempt is supported. “Not yet” is its own status; it is never displayed as supported success and schedules that target as a lapse (`again`), not a successful review.
- Can-do rollups are conservative: every contributing step must be independent for the can-do to be independent. A standard-plus build omitted from the short path means its can-do is not reported.
- `lesson_attempts` records scored steps with step, capability, format, correctness, support used, response/feedback, timestamp, and duration. `can_do_evidence` records the rollup with evidence text. `lesson_sessions` records completion, step totals, outcome, and duration.

## Persistence, scheduling, and reliability

Migration 2 adds:

- `learner_profile` — language, chosen goal, comfort level, daily minutes.
- `pack_decks` and `pack_items` — mapping from the curated pack to its built-in deck/cards, including the owning lesson.
- `lesson_sessions`, `lesson_attempts`, `can_do_evidence` — lesson proof and attempt history.

Curated cards are created **only on lesson completion**, not during onboarding or for future lessons. Completed lessons add their own six cards; the deck accumulates 6 / 12 / 18 cards across the three goals. Completion is one queued SQLite transaction covering the session, can-do evidence, and all target-card schedules; retrying with the same session id is a no-op. Card seeding is idempotent and repairs missing cards. The built-in Mandarin deck and its cards are protected from deletion in the UI and database layer, so Today cannot be stranded by deleting its reviews.

Each completed target receives a first-interval one-day schedule through `recordDailyReview`, participating in the same `reviews`, `review_events`, streak, and workload metrics as any other card. Independent build/speak evidence gets a Good-style rating; supported evidence gets Hard; a failed speaking check gets Again. No speech-recognition claim is made: speaking evidence is explicitly learner self-report after an optional record/playback comparison.

## Existing card modes stay alongside Today

The Mandarin Today card is additive; it does not replace the flashcard modes. Home still renders the existing hero and **Practice Mode** cards for Daily Review and Freeflow, the reverse toggle, and deck-level Practice from the library:

- **Daily:** tap to flip; swipe left on the back = Again (through the same requeueing path as the Again button); swipe right on the back = peek at the front.
- **Freeflow:** tap on the back or swipe left = next card; swipe right on the back = peek at the front; no SM-2 writes.
- Decks, templates, import/export, the freeflow count picker, and deck-detail practice are unchanged in access.

## Audio

The app bundles **29 WAV clips** (about 74.5 seconds) generated locally from `assets/audio/mandarin/manifest.json` with the Apache-2.0 `hexgrad/Kokoro-82M-v1.1-zh` open-weight model, `kokoro` 0.9.4, speed 0.92, 24 kHz mono PCM. `zf_001` voices the café worker, Xiaoyu the new friend, the passer-by, and the guide’s direction lines; `zm_010` voices the customer/learner and the target phrase model. No cloud account or API key is required for playback. `scripts/generate-mandarin-audio.py` reproduces the clips; the generator dependencies are `kokoro`, `misaki[zh]`, and `soundfile`.

The previous Windows SAPI/Huihui prototype audio has been replaced. Before a public release, re-check the model card and voice provenance, and keep a human native-speaker pronunciation check in the release process.

## Architecture

- **Content** — `src/content/mandarin/cafeLesson.ts`, `introLesson.ts`, `transitLesson.ts`, `curriculum.ts`, `audio.ts`, and shared types in `src/content/lessonTypes.ts`. `getLessonSteps` enforces time-budget variants; `evaluateCanDos` is pure and unit-tested.
- **Orchestration** — `src/services/mandarinPack.ts` seeds one lesson’s cards, records evidence, and completes a lesson transactionally; `src/services/mandarinPlan.ts` derives setup / review / lesson / done states, goal-first ordering, fallback minutes, and the daily stretch.
- **UI** — `MandarinOnboardingScreen` (with goal choice), `LessonScreen` (with quick-path override and role-aware labels), `MandarinTodayCard` (progress, fallback, stretch), Home integration.
- **Audio** — `AudioButton` uses `expo-audio`; `SpeakPractice` uses its recorder and permission API. The optional recording/playback flow does not block the lesson when microphone permission is denied.
- **Dependencies/config** — `expo-audio` at the Expo SDK 58-compatible version, registered in `app.json`; the local ignored Android manifest includes `RECORD_AUDIO` for this dev checkout.

## Verification

- `npx tsc --noEmit` passes.
- `npx jest --passWithNoTests` passes: **43 suites, 389 tests** with default workers and `--runInBand`.
- `npx expo export --platform web` succeeds and includes all 29 Mandarin WAV assets.
- The standalone x86_64 release APK is rebuilt from the short-path copy with a forced release asset bundle and installed on the Pixel 3a API 33 emulator.
- Tests cover all three lesson contents and audio keys, target-key uniqueness, time-budget variants, can-do scoring, goal-based ordering, onboarding goal selection, Today card actions (including fallback and stretch), full lesson UI completion, per-lesson pack seeding, due-review priority, multi-lesson progression to done, atomic completion retry, protected pack content, and scheduling.

## Deliberate limits for this milestone

- **English explanations inside the Mandarin pack.** App chrome is translated in English and Chinese; the lesson teaching translations are English by design for an English-speaking beginner. Additional base languages are future work.
- **No automated speech scoring.** This release uses record/playback and honest self-check. Validated intelligibility feedback belongs in Phase 2/3.
- **No mid-lesson resume.** Leaving mid-lesson leaves an incomplete `lesson_sessions` row; re-entering starts a new session.
- **Review return dates are real.** The Today card counts and names the earliest actual `next_review_date`, rather than always promising “tomorrow”.
- **Review after the lesson uses the Phase 0 flip/rating player.** A mixed-skill review using the same lesson player is the next Phase 2 step.
- **No sync or accounts.** Progress lives on-device. Optional sync, scenario roleplay, voice-first conversation, and more languages remain later phases.
- **Device hardware was not exhaustively exercised.** The release APK runs on the emulator and audio playback was verified there; microphone permission/recording still needs a physical-device smoke test.
