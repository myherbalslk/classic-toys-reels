"""Make the narrator voices for a reel with Kokoro TTS (free, runs on CPU).

Usage: python scripts/voice.py <workdir> [--voice am_michael] [--speed 1.1]
Reads <workdir>/content.json and writes <workdir>/voice/hook.wav, toy0.wav ..., outro.wav
Model files are expected in models/ (scripts/get_models.sh downloads them).
"""
import argparse, json, os, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("workdir")
    ap.add_argument("--voice", default=os.environ.get("REEL_VOICE", "am_michael"))
    ap.add_argument("--speed", type=float, default=float(os.environ.get("REEL_VOICE_SPEED", "1.1")))
    ap.add_argument("--force", action="store_true", help="remake voices that already exist")
    a = ap.parse_args()

    with open(os.path.join(a.workdir, "content.json"), encoding="utf-8") as f:
        c = json.load(f)
    k = Kokoro(os.path.join(ROOT, "models", "kokoro-v1.0.int8.onnx"), os.path.join(ROOT, "models", "voices-v1.0.bin"))
    out = os.path.join(a.workdir, "voice")
    os.makedirs(out, exist_ok=True)

    jobs = [("hook", (c.get("hook") or {}).get("voice_script") or (c.get("hook") or {}).get("text", ""))]
    jobs += [(f"toy{i}", t.get("voice_script", "")) for i, t in enumerate(c["toys"])]
    jobs += [("outro", (c.get("outro") or {}).get("voice_script") or (c.get("outro") or {}).get("text", ""))]

    for name, text in jobs:
        text = (text or "").strip()
        if not text:
            continue
        dest = os.path.join(out, f"{name}.wav")
        if os.path.exists(dest) and not a.force:  # your own recording (e.g. ElevenLabs) wins
            print(f"{name}: using existing {name}.wav")
            continue
        audio, sr = k.create(text, voice=a.voice, speed=a.speed, lang="en-us")
        pad = np.zeros(int(sr * 0.08), dtype=audio.dtype)  # tiny silence so the start/end are clean
        sf.write(dest, np.concatenate([pad, audio, pad]), sr)
        print(f"{name}: {len(audio) / sr:.1f}s")


if __name__ == "__main__":
    sys.exit(main())
