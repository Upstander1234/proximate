"""makeTreeTextures.py: the in-house textures for the city's trees and shrubs (world/trees.js).
Broadleaf sprigs, pine sprigs and palm fronds as cut-out cards (RGBA), and tiling bark. All drawn
here from scratch, so nothing needs a license. Written to public/textures/trees/. Deterministic.

    python3 tools/textures/makeTreeTextures.py
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "textures", "trees")
S = 2  # supersample


def bleed(img):
    """Carry the leaf color out under the clear pixels, so mipmaps do not fringe dark or white."""
    a = np.asarray(img).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    col, w = rgb * (al > 0.5), (al > 0.5).astype(np.float32)
    mean = col.sum((0, 1)) / max(w.sum(), 1)
    out = np.where(al > 0.02, rgb, 0)
    filled = (al > 0.02)[..., 0].copy()
    for _ in range(24):
        if filled.all():
            break
        acc = np.zeros_like(out); n = np.zeros(filled.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            f = np.roll(filled, (dy, dx), (0, 1))
            acc += np.roll(out, (dy, dx), (0, 1)) * f[..., None]; n += f
        new = (~filled) & (n > 0)
        out[new] = acc[new] / n[new][:, None]
        filled |= new
    out[~filled] = mean
    return Image.fromarray((np.concatenate([out, al], -1) * 255).astype(np.uint8), "RGBA")


def leaf(d, x, y, ang, length, width, color):
    """One pointed leaf from its stalk at (x, y), with a midrib."""
    ca, sa = math.cos(ang), math.sin(ang)
    def at(u, v):
        return (x + u * ca - v * sa, y + u * sa + v * ca)
    edge = [(t, math.sin(math.pi * t ** 0.8) * (1 - 0.25 * t)) for t in [i / 10 for i in range(11)]]
    top = [at(t * length, w * width / 2) for t, w in edge]
    bot = [at(t * length, -w * width / 2) for t, w in reversed(edge)]
    d.polygon(top + bot, fill=color + (255,))
    # The half toward the light is a shade brighter.
    hi = tuple(min(255, int(c * 1.14)) for c in color)
    d.polygon(top + [at(length, 0), at(0, 0)], fill=hi + (255,))
    rib = tuple(min(255, int(c * 1.35)) for c in color)
    d.line([at(0, 0), at(length * 0.9, 0)], fill=rib + (255,), width=S)


def broadleaf():
    n = 512 * S
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rnd = random.Random(11)
    c = n / 2
    greens = [(78, 112, 46), (92, 128, 52), (66, 99, 42), (108, 140, 56), (84, 118, 44), (58, 88, 38)]
    # Twigs from the middle, leaves along them; drawn outer and darker first, so it reads as depth.
    twigs = []
    for i in range(11):
        a = i / 11 * 2 * math.pi + rnd.uniform(-0.25, 0.25)
        r = rnd.uniform(0.25, 0.40) * n
        twigs.append((a, r))
    for a, r in twigs:
        d.line([(c, c), (c + math.cos(a) * r, c + math.sin(a) * r)], fill=(92, 74, 52, 255), width=4 * S)
    for layer, k in enumerate((0.72, 0.9, 1.08)):
        for a, r in twigs:
            for _ in range(6):
                t = rnd.uniform(0.12, 1.0)
                x, y = c + math.cos(a) * r * t + rnd.uniform(-22, 22) * S, c + math.sin(a) * r * t + rnd.uniform(-22, 22) * S
                col = tuple(min(255, int(v * k * rnd.uniform(0.92, 1.08))) for v in rnd.choice(greens))
                ln = rnd.uniform(44, 68) * S
                leaf(d, x, y, a + rnd.uniform(-1.5, 1.5), ln, ln * rnd.uniform(0.5, 0.66), col)
    return bleed(img.resize((512, 512), Image.LANCZOS))


def pine():
    n = 512 * S
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rnd = random.Random(23)
    c = n / 2
    greens = [(46, 82, 48), (58, 96, 56), (38, 70, 44), (70, 104, 58)]
    for i in range(13):
        a = i / 13 * 2 * math.pi + rnd.uniform(-0.2, 0.2)
        r = rnd.uniform(0.30, 0.45) * n
        ex, ey = c + math.cos(a) * r, c + math.sin(a) * r
        d.line([(c, c), (ex, ey)], fill=(84, 66, 46, 255), width=4 * S)
        for j in range(70):
            t = rnd.uniform(0.08, 1.0)
            x, y = c + (ex - c) * t, c + (ey - c) * t
            na = a + rnd.choice((-1, 1)) * rnd.uniform(0.45, 1.15)
            ln = rnd.uniform(30, 52) * S * (1.1 - 0.4 * t)
            d.line([(x, y), (x + math.cos(na) * ln, y + math.sin(na) * ln)], fill=rnd.choice(greens) + (255,), width=3 * S)
    return bleed(img.resize((512, 512), Image.LANCZOS))


def frond():
    """A palm frond along the u axis: stalk on the left, tip on the right."""
    w, h = 1024 * S, 320 * S
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rnd = random.Random(31)
    mid = h / 2
    greens = [(86, 116, 48), (104, 132, 54), (72, 102, 44), (122, 140, 58)]
    for i in range(62):
        t = i / 62
        x = 30 * S + t * (w - 120 * S)
        span = h * 0.48 * math.sin(math.pi * (0.12 + 0.8 * t)) + 20 * S
        for side in (-1, 1):
            ex = x + rnd.uniform(70, 120) * S
            ey = mid + side * span * rnd.uniform(0.82, 1.0)
            col = rnd.choice(greens) + (255,)
            d.polygon([(x - 7 * S, mid), (x + 8 * S, mid), (ex, ey)], fill=col)
    d.line([(0, mid), (w - 30 * S, mid)], fill=(150, 140, 80, 255), width=7 * S)
    return bleed(img.resize((1024, 320), Image.LANCZOS))


def tiling_noise(rng, n, cx, cy):
    g = rng.random((cy, cx))
    ys = np.linspace(0, cy, n, endpoint=False); xs = np.linspace(0, cx, n, endpoint=False)
    y0 = ys.astype(int); x0 = xs.astype(int); fy = ys - y0; fx = xs - x0
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    y1 = (y0 + 1) % cy; x1 = (x0 + 1) % cx
    a = g[np.ix_(y0, x0)]; b = g[np.ix_(y0, x1)]; c = g[np.ix_(y1, x0)]; e = g[np.ix_(y1, x1)]
    return (a * (1 - fx) + b * fx) * (1 - fy)[:, None] + (c * (1 - fx) + e * fx) * fy[:, None]


def bark():
    """Furrowed bark, 0.6 m square: long vertical ridges broken by cracks."""
    n = 512
    rng = np.random.default_rng(5)
    warp = tiling_noise(rng, n, 6, 5) - 0.5
    xx = np.arange(n)[None, :] / n + warp * 0.09
    ridges = np.abs(np.sin(xx * math.pi * 13 + (tiling_noise(rng, n, 9, 4) - 0.5) * 5))
    height = np.clip(ridges ** 0.55, 0, 1) * (0.75 + 0.25 * tiling_noise(rng, n, 40, 12))
    cracks = tiling_noise(rng, n, 14, 40)
    height *= np.where(cracks > 0.7, 0.55, 1)
    height = 0.8 * height + 0.2 * tiling_noise(rng, n, 96, 96)
    dark, light = np.array([52, 41, 32]), np.array([142, 122, 100])
    col = dark + (light - dark) * height[..., None]
    col *= (0.85 + 0.3 * tiling_noise(rng, n, 5, 5))[..., None]
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5
    dr = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
    nx, ny, nz = -dx * 7, dr * 7, np.ones_like(height)
    L = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal = (np.stack([nx / L, ny / L, nz / L], -1) * 0.5 + 0.5) * 255
    return Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)), Image.fromarray(normal.astype(np.uint8))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    broadleaf().save(os.path.join(OUT, "leaves.png"), optimize=True)
    pine().save(os.path.join(OUT, "needles.png"), optimize=True)
    frond().save(os.path.join(OUT, "frond.png"), optimize=True)
    color, normal = bark()
    color.save(os.path.join(OUT, "bark_Color.jpg"), quality=90)
    normal.save(os.path.join(OUT, "bark_NormalGL.jpg"), quality=90)
