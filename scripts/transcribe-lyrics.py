#!/usr/bin/env python3
"""Make a timed lyrics file from an mp3, on YOUR computer (free).

    pip install faster-whisper
    python scripts/transcribe-lyrics.py public/music/Comet.mp3

Writes public/music/Comet.lrc with word-by-word timing (the site highlights each word as it is sung).
Singing over music is transcribed imperfectly: open the .lrc in a text editor, fix any wrong words
(keep the <mm:ss.xx> tags), or use the site's /lyric-sync page to time lines yourself.
"""
import sys, pathlib
from faster_whisper import WhisperModel

src = pathlib.Path(sys.argv[1])
model = WhisperModel("medium", device="cpu", compute_type="int8")   # use "large-v3" for better accuracy if your PC can handle it
segments, info = model.transcribe(str(src), word_timestamps=True, vad_filter=False, condition_on_previous_text=False)
ts = lambda t: "%02d:%05.2f" % (int(t // 60), t % 60)
out = []
for seg in segments:
    words = [w for w in (seg.words or []) if w.word.strip()]
    if not words:
        continue
    out.append("[%s]" % ts(words[0].start) + "".join("<%s>%s" % (ts(w.start), w.word) for w in words))
src.with_suffix(".lrc").write_text("\n".join(out) + "\n", encoding="utf-8")
print("wrote", src.with_suffix(".lrc"), "- language:", info.language)
