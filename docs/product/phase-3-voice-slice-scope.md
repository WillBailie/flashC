# Phase 3B scope — voice-first conversation (proposed)

**Status:** approved and implemented as the Phase 3B voice beta (see `phase-3b-progress.md`). First gate passed on the Android emulator.

**Recommended next slice:** add a small voice-first **speaking reply** to each existing scenario, with optional DeepSeek Speech-to-Text intelligibility feedback. Keep the existing text/choice path and offline record/playback self-check intact.

## Why this is the next slice

The roadmaps for Phase 3 are:

1. scenario missions and bounded AI roleplay with a surprise turn — **done**;
2. voice-first conversation with targeted pronunciation and intelligibility coaching;
3. bring your own menu/email/article/subtitle;
4. more languages and goal packs;
5. optional sync/accounts/sharing.

Voice is the next capability layer on the same scenario loop. It uses existing speaking can-dos and evidence, while the other options would mostly add new content surfaces or infrastructure.

## Outcome

A learner can enter an existing scenario, hear the partner, **say one reply aloud**, and get:

- a local record/playback + self-check path that works offline;
- optional transcript-based feedback about whether the recogniser heard the expected words;
- a transparent fallback whenever AI, microphone permission, upload, or recognition is unavailable;
- speaking evidence only where the can-do already has a speaking step.

This is a **beta coach**, not an accent judge and not a pronunciation score.

## V1 scope — one spoken reply per scenario

Add one voice reply turn to each existing scenario, mapped to an existing speaking step:

| Scenario | New spoken reply | Phrase | Existing speaking step | Can-do |
| --- | --- | --- | --- | --- |
| No tea today | Answer the barista: you want it to go | 带走，谢谢。 | `speak_to_go` | Handle “for here or to go?” |
| The new neighbour | Say why you are learning Mandarin | 我想练习中文。 | `speak_practice` | Keep the conversation going |
| The road is closed | Show you understood and thank Chen | 明白了，谢谢！ | `speak_got_it` | Confirm and thank someone |

Partner lines reuse the existing curated audio; no TTS is needed for this slice. The existing task prompt, scenario framing, surprise turns, typed/choice replies, and capability engine stay intact. Text/choice remains available at every turn.

### UX flow

1. On the scenario brief, an optional **Voice replies (Beta)** toggle enables spoken turns. It is off by default.
2. On a voice turn, the partner line stays visible/playable. The learner taps **Record**, speaks, taps **Stop**, and can replay their clip locally.
3. Two feedback paths:
   - **Offline self-check:** the existing one-point self-check (on my own / used the model or needed a retry / not yet), exactly like speaking steps today.
   - **Transcript check (optional):** when AI is enabled, a DeepSeek key is set, and the learner has opted into voice upload, the clip is sent for transcription. The app shows the transcript and compares it with the expected reply.
4. A mismatch is shown as **“We may have misheard — accents and microphones vary”**, with retry, hear-model, and self-check/continue-without-evidence choices. A mismatch never silently lowers an existing mastery level and never calls the accent an error.
5. Every voice screen can be left; partial recordings are not uploaded or persisted. Skip voice without blocking core progress.

### What “intelligibility feedback” means here

DeepSeek Speech-to-Text returns a transcript and duration; it does **not** return a confidence score or phoneme/tone scoring. So the first slice reports:

- **Heard as the target** — recogniser transcript matches an accepted phrase after spacing/punctuation normalisation.
- **A piece is missing / extra / out of order / different** — targeted textual feedback using the existing `missing_piece` / `extra_piece` / `word_order` / `word_choice` vocabulary where it maps cleanly.
- **Not matched** — a neutral “could not confirm this take” state with retry or self-check, never a claim that the learner pronounced a tone incorrectly.

No tone labels, accent labels, phoneme scores, or percentages are shown as pronunciation truth in V1. Those require separate validation and are out of scope.

## Evidence rules

Voice evidence is written only for the three speaking steps above, from the same speaking can-dos already defined.

- A **transcript match on the first try, with no model shown** can be recorded as independent speaking evidence (`usedSupport:false`).
- Using the model / self-check support is recorded honestly as `usedSupport:true`.
- An ASR mismatch is **not** automatically recorded as a negative attempt. Retry, hear the model, or continue without evidence.
- A success after a learner-chosen retry is still support if the learner used the model; microphone/recogniser retries without support stay independent. Do not punish accent/noise via a mastery downgrade.
- No voice attempt changes writing or listening evidence.
- The existing `lesson_attempts` stream remains the source of mastery. Voice attempts use `format: 'scenario_voice'` and a feedback provenance suffix such as `[speech:deepseek-asr:<request_id>:matched]`.

## API and privacy boundary

DeepSeek Speech-to-Text is a separate tool endpoint, **not** the `deepseek-flash` chat model:

- `POST https://api.deepseek.com/v1/tools/asr`
- multipart field `file`; 16-bit PCM WAV or Ogg Opus; mono or stereo (left channel only); ≤8 MiB; ≤120 seconds;
- response: `request_id`, `text`, `duration_ms`; language auto-detected; no streaming and no confidence field.

Guardrails:

- Opt in **per user** to voice uploads; generic `aiEnabled` alone is not enough. Default off. Screen copy says what is uploaded, to whom, and why.
- Upload only after a learner explicitly taps **Check my speech**; never upload on record/stop or app start.
- BYO DeepSeek key, like the other AI calls. No managed/paid speech service this slice.
- Local audio is for same-session playback only; do not add it to the card library, export, or backup. Delete the temporary clip after the attempt or screen exit.
- Do not persist raw transcripts or audio by default. Store only derived outcome, expected phrase key, provider/request id, audio duration, time and support flag (or a minimal local speech-attempt record) for explanation.
- If a real recording must be kept for debugging, it is explicit, local, and deletable—not the default.
- Settings: add a separate `speechUploadsEnabled` switch and a plain-language “DeepSeek receives this recording to transcribe it” notice. Never hide the network boundary behind a generic AI label.

## First technical spike (gate)

The existing `expo-audio` recorder is used for local recording/playback. Do not assume its default output file is accepted by the ASR endpoint.

Initial code inspection (to verify on device): `expo-audio` 58 exposes a real-time `AudioStream` API. `stream.startFileRecordingAsync({ format: 'wav' })` and `stream.stopFileRecordingAsync()` write PCM wrapped in a WAV container with metadata (sample rate, channels, encoding, size, duration). A candidate voice capture setup is `encoding: 'int16'`, mono, 16 kHz or 24 kHz, with a hard 120-second/size cap. This would avoid a local transcoder if the native Android/iOS path produces a valid 16-bit PCM WAV in the emulator.

Before building UI, prove on the Android emulator that the recorder can produce a file that is one of the accepted formats (16-bit PCM WAV or Ogg Opus) and remains ≤8 MiB/≤120s. If native recording cannot produce a supported format, either add a small local conversion step or ship only the offline voice practice path until conversion is available. A failed format check must not silently send an unsupported file or fake a transcript.

The network client is a thin, testable service:

- `transcribeSpeech({ uri, apiKey, mimeType })` using multipart form data;
- explicit timeouts and typed failures for permission, file format/size, 400, 413, 429, 503/504 and network errors;
- request id stored for provenance; transcript used for display/comparison only within the attempt.

## Tests and acceptance criteria

Automated:

- pure transcript normalisation/matching tests, including accepted variants, spacing/punctuation, empty transcript, missing/extra/order mismatch;
- ASR client tests with mocked multipart requests, error codes, timeout, and no-key/AI-off no-call guards;
- evidence tests: only speaking steps; ASR mismatch writes no negative attempt; skip writes nothing; provenance tag present; no writing/listening changes;
- settings tests: speech upload opt-in default off and cannot be bypassed by generic AI being on;
- screen tests: mic permission denied, recording error, offline self-check fallback, mismatch → retry → self-check, model shown → support, voice turn skipped;
- existing suite stays green; typecheck and rebuilt APK.

Manual/live:

- offline smoke: record/play/self-check works without AI or network;
- with a real DeepSeek key and explicit opt-in, one café voice reply returns a transcript and a matched result; record the actual provider/request id in the release notes;
- test at least a few different speakers/accents before making any accuracy claim; keep the Beta label until then.

Definition of done for V1:

1. All three existing scenarios have a playable voice reply mapped to an existing speaking step.
2. Offline self-check path is usable on the emulator and does not require network.
3. Optional ASR path is opt-in, verified against the real endpoint when a key is supplied, and fails closed to self-check.
4. No raw audio/transcript persistence by default; provenance and evidence receipts are visible and honest.
5. Tests, typecheck, and rebuilt APK pass; docs list the measured limits.

## Explicitly out of scope

- Open-ended chat or free-form generated conversations.
- Streaming recognition / real-time conversation.
- Automated tone, phoneme, accent, or pronunciation scores.
- Voice cloning, AI-generated partner voices, or replacing curated audio with TTS.
- Speech upload without explicit consent; storing recordings in the library/backup/export.
- Syncing voice data server-side.

## Open decisions for the user

1. Approve the recommendation to put **one voice reply per existing scenario** (the three existing speaking can-dos) before attempting every turn voice-first.
2. Approve **BYO-key DeepSeek Speech-to-Text + a separate opt-in** for transcript feedback; offline self-check remains the default path.
3. Accept that V1 gives **intelligibility/transcript feedback only**, not tone/accent scoring, until there is a validated pronunciation signal.

If approved, implement in this order: recording-format spike → transcript matcher + feedback copy → ASR client + settings/consent → voice turn UI/fallback → speaking evidence wiring → tests and rebuilt APK.
