#!/usr/bin/env python3
"""Generate the bundled Mandarin lesson WAVs locally with Kokoro.

Requires:
    python -m pip install "kokoro>=0.8.2" "misaki[zh]>=0.8.2" soundfile

The first run downloads the Apache-2.0 `hexgrad/Kokoro-82M-v1.1-zh` weights
(about 400 MB) and the requested voices. The script then writes 24 kHz mono
WAV files next to the manifest, overwriting the clips of the same name.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline


REPO_ID = "hexgrad/Kokoro-82M-v1.1-zh"
SAMPLE_RATE = 24000
ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "assets" / "audio" / "mandarin" / "manifest.json"


def main() -> None:
    clips = json.loads(MANIFEST.read_text(encoding="utf-8"))
    pipeline = KPipeline(lang_code="z", repo_id=REPO_ID)

    for clip in clips:
        voice = clip["voice"]
        speed = float(clip.get("speed", 0.92))
        chunks: list[np.ndarray] = []
        for result in pipeline(clip["text"], voice=voice, speed=speed):
            audio = result.audio
            chunks.append(
                audio.detach().cpu().numpy()
                if hasattr(audio, "detach")
                else np.asarray(audio)
            )
        wav = np.concatenate(chunks).astype("float32")
        out = MANIFEST.parent / f"{clip['key']}.wav"
        sf.write(out, wav, SAMPLE_RATE, subtype="PCM_16")
        print(f"{clip['key']}: {len(wav) / SAMPLE_RATE:.2f}s ({voice})")


if __name__ == "__main__":
    main()
