"""
DEMO construction stages for the progress timeline (src/progress.js).
---------------------------------------------------------------------------
Real projects use real 360° photos shot from the same spot at each stage.
Until those exist, this script SIMULATES earlier stages from the finished
photos so the timeline can be demonstrated. The tour labels them "DEMO".

    python tools/make-demo-stages.py              # spots listed in SPOTS below
    python tools/make-demo-stages.py porch aisle  # only these spots

Output: public/panos/progress/<spot>-<stage>.jpg (3072 × 1536)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "panos"
OUT = SRC / "progress"
SPOTS = ["porch", "aisle", "stairFoot", "upperEast", "council", "banquet"]
SIZE = (3072, 1536)
rng = np.random.default_rng(7)


def luminance(a):
    return a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


def grain(shape, strength, blur):
    """Fine mottled texture (concrete / fresh plaster), tileable enough for a demo"""
    n = rng.normal(0, 1, shape[:2]).astype(np.float32)
    img = Image.fromarray(np.uint8(np.clip(n * 40 + 128, 0, 255))).filter(ImageFilter.GaussianBlur(blur))
    return (np.asarray(img, np.float32) - 128) / 40 * strength


def tint(gray, rgb):
    """Map a 0..1 grey image onto a colour ramp (shadows -> rgb -> light)"""
    c = np.array(rgb, np.float32)[None, None, :] / 255
    g = gray[..., None]
    return np.where(g < 0.5, 2 * g * c, 1 - 2 * (1 - g) * (1 - c))


def structure(a):
    """Bare concrete shell: no colour, flat light, coarse grey texture"""
    blurred = np.asarray(Image.fromarray(np.uint8(a)).filter(ImageFilter.GaussianBlur(2.2)), np.float32)
    g = luminance(blurred) / 255
    g = 0.30 + (g - 0.5) * 0.62 + 0.22  # low contrast, mid grey
    g += grain(a.shape, 0.05, 1.2) + grain(a.shape, 0.035, 6)
    out = tint(np.clip(g, 0, 1), (150, 152, 156)) * 0.92
    return np.clip(out * 255, 0, 255)


def walls(a):
    """Walls up, services in: plaster tones, little colour left"""
    blurred = np.asarray(Image.fromarray(np.uint8(a)).filter(ImageFilter.GaussianBlur(1.1)), np.float32)
    g = luminance(blurred) / 255
    g = 0.5 + (g - 0.5) * 0.78 + 0.06
    g += grain(a.shape, 0.025, 1.5)
    plaster = tint(np.clip(g, 0, 1), (196, 182, 160))
    colour = blurred / 255
    out = plaster * 0.82 + colour * 0.18
    return np.clip(out * 255, 0, 255)


def finishing(a):
    """Final finishes going in: colour back but muted, dusty haze"""
    f = a / 255
    g = luminance(a)[..., None] / 255
    out = g + (f - g) * 0.55  # 55 % saturation
    out = 0.5 + (out - 0.5) * 0.86 + 0.05  # lighter, softer
    haze = np.array([0.93, 0.90, 0.85])[None, None, :]
    out = out * 0.88 + haze * 0.12
    return np.clip(out * 255, 0, 255)


STAGES = {"structure": structure, "walls": walls, "finishing": finishing}


def main(spots):
    OUT.mkdir(parents=True, exist_ok=True)
    for spot in spots:
        src = Image.open(SRC / f"{spot}.jpg").convert("RGB").resize(SIZE, Image.LANCZOS)
        a = np.asarray(src, np.float32)
        for stage, fn in STAGES.items():
            dst = OUT / f"{spot}-{stage}.jpg"
            Image.fromarray(np.uint8(fn(a))).save(dst, quality=80, optimize=True, progressive=True)
            print(f"{dst.relative_to(ROOT)}  {dst.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1:] or SPOTS)
