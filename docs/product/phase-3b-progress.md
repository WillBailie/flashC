# Phase 3B — voice replies beta + first fluency maintenance loop

## Outcome

The approved voice-first beta is implemented for the three curated Mandarin scenarios, with optional, separately-consented DeepSeek Speech-to-Text feedback and an offline self-check fallback. The first retention loop also ships: maintained skills now return for a refresh instead of never being scheduled again.

## Voice replies

- Scenario brief has an off-by-default **Voice replies (Beta)** switch. It applies only to spoken turns and leaves typed/choice turns unchanged.
- Each scenario has one additional voice turn mapped to an existing speaking step:
  - café: `speak_to_go` — 带走，谢谢。
  - introductions: `speak_practice` — 我想练习中文。
  - transit: `speak_got_it` — 明白了，谢谢！
- Voice mode is additive: when off, the original turn counts and typed/choice flow are unchanged.
- `ScenarioScreen` records through `expo-audio` `AudioStream` as 16 kHz mono `int16` PCM WAV (not the old m4a recorder preset), shows local replay, and deletes the temporary clip on turn exit/unmount.
- After recording, the learner can always use the existing one-point self-check. A visible AI path appears only when all three conditions are true: AI enabled, a non-empty DeepSeek key, and the separate voice-upload consent setting.
- “Check with AI” sends one audio file to DeepSeek; no upload happens on record, stop, screen focus or app start.
- A transcript match records speaking evidence with `format: 'scenario_voice'` and `[speech:deepseek-asr:<requestId>:matched]`. Self-check evidence uses `[speech:self-check:<rating>]`.
- A mismatch shows a neutral “we may have misheard / not a pronunciation score” warning, the transcript, and a targeted hint where applicable. It does **not** write an attempt or lower mastery. Learner can retry, show the model, or self-check.
- Self-check `for support` → `usedSupport: true`; `not yet` → `correct: false`, `usedSupport: true`; independent → both false. Showing the model only supports; it does not solve a voice turn without a spoken/self-check attempt.
- No raw audio/transcript persistence was added. The ASR client returns transcript only to the screen; lesson_attempts feedback stores only the provenance tag/request id, not the transcript.

## ASR client and consent

- `src/services/speechAsr.ts`: multipart `POST https://api.deepseek.com/v1/tools/asr`, Bearer key, file field, no language param, 45 s client timeout; returns `text`, `duration_ms`, `request_id`, `provider`.
- Typed failure codes: `ai_disabled`, `consent_required`, `missing_key`, `too_large`, `too_long`, `http`, `timeout`, `network`, `invalid_response`.
- Enforced before network: AI enabled, **speech uploads enabled separately**, key present, duration ≤120 s, size ≤8 MiB.
- `settings.speechUploadsEnabled` defaults false and is saved separately from `aiEnabled`; Settings shows a dedicated switch and description under the AI section.
- `getApiKey` is read from the existing setting; nothing about speech is sent unless the learner taps Check with AI.

## Recording-format gate (passed on device)

- APK installed on the Pixel 3a emulator; mic permission granted; voice toggle turned on; recorded the café voice turn for about 5 seconds and stopped.
- A real file appeared: `/data/data/com.yibeitea.flashcardapp/cache/AudioStream/stream-….wav` — **147,244 bytes, 1 channel, 2-byte samples (16-bit PCM), 16,000 Hz, 4.6 s**.
- That is the accepted WAV format and within the 8 MiB / 120 s limits. No local transcoder or ffmpeg dependency was needed.
- After choosing self-check “I said it on my own”, the screen showed the solved feedback and Finish scenario; after leaving the screen the AudioStream directory was empty (temporary clip deleted).
- The pre-check database was restored after this test, so the emulator is back at 9/25 evidence, 1 of 3 missions, café next.

## First retention loop

- New constant `MAINTENANCE_INTERVAL_DAYS = 14` in `mandarinPlan.ts`.
- `findReturnCandidate` now considers `maintained` modalities after 14 days since their latest proof, as well as `independent` after 3 days. It labels the candidate as maintenance and uses separate reason copy: “It has been N days since you last used this. A quick refresh in a new situation keeps it ready.”
- Existing weighted planner scoring makes a stale maintained skill compete with new lessons/reviews; it reuses the existing new-context return-check route and evidence, so a successful refresh keeps `maintained` and resets the 14-day horizon.
- The past-the-curriculum `done` reason now says today’s plan is complete, the Mandarin is steady, and points to using it in a scenario or coming back when a refresh is due. It no longer ends at “All three goals are complete …”.
- **First slice only:** the horizon is a fixed 14 days. Progressive 28/56/90-day stretching, next-refresh display on the Can-do path, “still yours/use soon” coaching and an explicit “keep it warm today” override are still follow-ups in `fluency-companion.md`.

## Files touched

- `src/content/mandarin/scenarios.ts` (+ index) — voice turn type and three voice turns.
- `src/services/scenarioEngine.ts` — voice transcript grading, `scenario_voice` evidence, speech provenance tags, turn-filtered summary.
- `src/services/speechAsr.ts` — ASR client + consent/limits gate.
- `src/utils/settings.ts` — separate speech-upload consent.
- `src/screens/ScenarioScreen.tsx` — voice toggle/panel, WAV recording/replay, ASR check, self-check fallback, error/fallback copy.
- `src/screens/SettingsScreen.tsx` — voice upload consent switch.
- `src/services/mandarinPlan.ts` — 14-day maintenance candidates, maintenance reason, companion done copy.
- Tests: `speechAsr.test.ts` new; scenarioEngine/settings/ScenarioScreen/capabilityEngine/mandarinPack updates.

## Verification

- `npx tsc --noEmit` passes.
- `npx jest --passWithNoTests --runInBand --silent`: **53 suites, 441 tests** pass.
- Release APK rebuilt and installed on the emulator.
- Live device checks: voice toggle changes turn count 4→5; real WAV capture; offline self-check shown with AI off/no consent; solved voice turn; temp WAV deleted on exit; DB restored.
- Real DeepSeek ASR request was **not** exercised because the emulator has AI off, no key, and no speech-upload consent. Client, consent gating, schema/fallback and UI integration are covered with mocked transport tests.
- APK SHA-256: `BFC5D63C44C4126FC5CF1CDB5736F8AB403B2BCC9BA2C7A46A9E9FCB4F8DC003`.

## Still open

- Exercise a real ASR call with a user key + speech consent and review real transcripts/accents before making accuracy claims.
- Actual pronunciation/tone intelligibility coaching (not just transcript match) requires a validated signal we do not have yet; no accent/tone score is claimed.
- Escalating maintenance intervals and the rest of the fluency-companion surfaces (next-refresh in path, weekly “still yours”, explicit maintenance override, local retention report).
- Streaming/open-ended voice conversation, more languages, bring-your-own content, sync/tutor handoff.
