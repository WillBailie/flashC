# Mandarin audio (prototype)

These 29 WAV clips are generated from `manifest.json` for the three Mandarin
goal lessons. They are bundled offline, so lesson playback does not depend on a
remote TTS service.

Generation: the open-weight
[`hexgrad/Kokoro-82M-v1.1-zh`](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)
model (Apache-2.0 on its model card), run locally with `kokoro` 0.9.4 on
Python 3.12. No cloud account or API key is used.

- `zf_001` (10 clips) — the café worker, Xiaoyu the new friend, the passer-by,
  and the guide’s direction phrases (`go_straight`, `turn_left`, `five_min_walk`).
- `zm_010` (19 clips) — the customer/learner voice and the target-phrase model
  for café and introductions; the learner’s questions and thanks in the
  getting-around lesson.
- Speed `0.92`, 24 kHz mono, 16-bit PCM WAV, about 74.5 seconds total.

To regenerate:

```powershell
python -m pip install "kokoro>=0.8.2" "misaki[zh]>=0.8.2" soundfile
python scripts/generate-mandarin-audio.py
```

The first run downloads the weights (about 400 MB) and the two voices. Keep
the filenames in `src/content/mandarin/audio.ts` in sync if clips are replaced.

This replaced the robotic Windows SAPI/Huihui prototype audio. Before a public
release, re-check the model card and voice provenance, and keep a human
native-speaker pronunciation check in the release process. The same pipeline
can be switched to studio-recorded human clips later without touching lesson
logic.
