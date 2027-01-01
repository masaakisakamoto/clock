"""Check the encoded README files with an independent QR decoder.

Run python3 -B clock/tests/media_decode.py with FFmpeg and ZBar installed.
"""
import subprocess
from qr_decode import ROOT, decode_gray

EXPECTED = b"https://clock.masaaki.ai"
media = ROOT.parent / "media"
for name, second, native in [
    ("clock.mp4", 37, 1080),
    ("clock.gif", 9, 676),
    ("clock.png", 0, 1080),
]:
    for width in (native, 480, 360, 320):
        height = width * 5 // 4
        pixels = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(media / name),
            "-ss", str(second), "-frames:v", "1", "-vf",
            f"scale={width}:{height}:flags=lanczos,format=gray",
            "-f", "rawvideo", "-threads", "1", "-",
        ])
        value = decode_gray(width, height, pixels)
        if value != EXPECTED:
            raise ValueError(f"Unexpected destination in {name} at width {width}")
        print(f"{name} at {width}px verified")
