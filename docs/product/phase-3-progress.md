# Linguivity Phase 3 — first scenario-roleplay slice

Phase 3 starts with the roadmap's first step: **scenario missions and bounded AI roleplay with a surprise turn**. This is a vertical slice, not the whole Phase 3 vision. Voice-first conversation, learner-owned menus/emails, more languages and sync remain open.

## What shipped

### Three curated scenarios

| Goal | Scenario | Turns | Surprise | Evidence written |
| --- | --- | --- | --- | --- |
| Order at a café | **No tea today** | 4 | The café is out of tea; switch from tea to coffee | `build_tea` writing (twice), `build_price` writing, `choose_here_or_to_go` listening |
| Meet someone new | **The new neighbour** | 4 | Xiaoyu's where-from question comes back to you | `build_name`, `build_nice`, `build_where_from` writing; `choose_where_from` listening |
| Getting around | **The road is closed** | 3 | The route changes because of roadworks | `build_where_subway` writing; `choose_turn` listening (twice) |

Each turn has a partner line with pinyin (and audio where a verified recording exists), a prompt, an optional hint, a model answer, and specific feedback. The surprising turn is labelled in the UI. Each scenario has a takeaway that states what the learner can now do.

### Playable flow

- New **Scenario** route and screen (`src/screens/ScenarioScreen.tsx`), reachable from:
  - **Today**: a `Try a real-world scenario` card for the active goal.
  - **Can-do path**: a `Play a scenario` button under each goal.
- A scene brief shows the curated/AI provenance, setting, character, turn count and time estimate before the learner enters.
- Typed replies accept missing keyboard punctuation and normal spacing; choice turns use clear option buttons.
- Wrong replies show a targeted hint (the same `lesson.buildHint.*` language as lesson production feedback) and allow retry.
- **Show a model answer** solves the turn but records it honestly as with support.
- Each passed turn writes a provenance-tagged attempt into the existing `lesson_attempts` stream (`format` = `scenario_typed` or `scenario_choice`; feedback suffix `[scenario:<scenarioId>:<turnId>:<source>]`). No schema migration was needed and the capability engine reads the same step/modality.
- The completion screen summarises `N turns · N on your own · N with support`, then lists the can-do/modality before → after levels that this scenario touched.
- Back navigation exits cleanly; an unfinished scenario writes no unsent-turn evidence.

### Bounded optional AI variation

- The only AI action is **Vary the setting with AI** on the scenario brief.
- It uses the existing optional BYO-key DeepSeek client and only runs when AI is enabled in Settings and a key is present. It never runs on app start or during a turn.
- The model receives the five framing fields (base title/subtitle/setting/partner name/role), not the Mandarin lines, replies, grading or can-do content.
- The response must be strict JSON with exactly the five allowed string fields, each non-empty and within length limits (title ≤80, subtitle ≤180, setting ≤280, names ≤40). Extra fields are ignored; malformed/oversized replies are rejected.
- On success the scenario swaps only title/subtitle/setting/partner framing, tagged with `provenance { source: 'ai', provider: 'DeepSeek', model: 'deepseek-flash', generatedAt, validation: 'scenario-framing-v1' }`. The turns, accepted replies, grading and evidence mapping stay the curated object. `deepseek-flash` is the current API model ID for DeepSeek-V4.1-Flash-1214; the old `deepseek-v4-flash` name is only a legacy compatibility alias.
- The UI shows the provenance line and allows **Use the curated setting** to revert.
- With AI disabled, no key, network/unavailable, or an invalid response, the curated scene remains active. The UI explains the fallback and no AI reply is silently treated as content.
- Real-provider generation was not exercised in this run (the emulator has AI off and no key); transport/schema/fallback paths are covered by mocked tests. The offline curated path was smoke-tested on the emulator.

## Files

- `src/content/mandarin/scenarios.ts` — scenario schema, three missions, provenance type.
- `src/services/scenarioEngine.ts` — reply normalization/grading, evidence draft/provenance, recording into `lesson_attempts`, before/after evidence summary.
- `src/services/scenarioAi.ts` — prompt builder, strict framing parser/validator, optional DeepSeek call, curated fallback, variation application/provenance.
- `src/screens/ScenarioScreen.tsx` — brief, turns, retry/reveal, completion proof.
- Entry wiring: `src/components/MandarinTodayCard.tsx`, `src/screens/HomeScreen.tsx`, `src/screens/CanDoPathScreen.tsx`, `src/navigation/AppNavigator.tsx`.
- Tests: `src/services/__tests__/scenarioEngine.test.ts`, `src/services/__tests__/scenarioAi.test.ts`, `src/screens/__tests__/ScenarioScreen.test.tsx`, plus entry assertions in existing Today/Can-do tests.

## Verification

- `npx tsc --noEmit` passes.
- `npx jest --passWithNoTests --runInBand --silent`: **52 suites, 433 tests** pass.
- Release APK rebuilt and installed on Pixel 3a emulator.
- Live smoke test: Today shows `Try a real-world scenario → No tea today`; brief shows curated provenance, AI-off fallback message, and Enter; first turn shows the barista line, pinyin, audio button, typed input, hint, model-answer link and Check.
- Artifact: `linguivity-mandarin-x86_64-release.apk` (workspace parent), SHA-256 `8FB82A87CE63AA99820A6880B1C3B638207B9615CF6F0B34AA0AF792644858D7`.

## Still open

- Live AI provider call with a real key and manual evaluation across scenarios.
- Voice-first conversation, targeted pronunciation/intelligibility coaching.
- Bring-your-own menu/email/article/subtitle scenarios.
- More languages and goal packs; sync/accounts/sharing/tutor hand-off.
- Free-form generated dialogue: intentionally out of scope. AI may only rewrap framing today.
