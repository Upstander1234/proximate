"""makeFurnitureTextures.py: the in-house grain and weave that furniture shows (photoreal art direction,
docs/design/3d.md: we make what we can ourselves). Each is one small near-white albedo that multiplies
the piece's own color, so a red couch stays red. No normal or roughness map, to keep the frame cost to
one texture read. Deterministic (fixed seeds).

    python3 tools/textures/makeFurnitureTextures.py

Real widths are in render/surfaces.js (DETAIL).
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "textures", "pbr")
N = 256


def noise(seed, cx, cy):
    """Tiling smoothed value noise in 0..1 with cx by cy cells."""
    g = np.random.default_rng(seed).random((cy, cx))

    def axis(cells):
        p = np.linspace(0, cells, N, endpoint=False)
        i = np.floor(p).astype(int)
        f = p - i
        return i, (i + 1) % cells, f * f * (3 - 2 * f)

    y0, y1, fy = axis(cy)
    x0, x1, fx = axis(cx)
    top = g[np.ix_(y0, x0)] * (1 - fx) + g[np.ix_(y0, x1)] * fx
    bottom = g[np.ix_(y1, x0)] * (1 - fx) + g[np.ix_(y1, x1)] * fx
    return top * (1 - fy)[:, None] + bottom * fy[:, None]


def save(name, value):
    img = (np.clip(value, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(img, "L").convert("RGB").save(os.path.join(OUT, f"{name}_Color.jpg"), quality=88)
    print(name, "mean", round(float(value.mean()), 3))


# Wood: growth rings running along u, wandering a little, with fine pores.
v = np.linspace(0, 1, N, endpoint=False)[:, None] * np.ones((1, N))
warped = v + 0.09 * (noise(1, 3, 5) - 0.5) + 0.03 * (noise(2, 6, 14) - 0.5)
rings = np.abs(np.sin(np.pi * warped * 11)) ** 3
wood = 0.93 - 0.17 * rings * (0.4 + 0.6 * noise(3, 2, 9)) - 0.10 * (noise(4, 24, 128) - 0.5) - 0.08 * (noise(5, 3, 7) - 0.5)
save("FurnitureWood", wood)

# Cloth: a plain weave, 32 threads across, with uneven yarn.
x, y = np.meshgrid(np.arange(N) * 32 / N, np.arange(N) * 32 / N)
over = (np.floor(x) + np.floor(y)) % 2
thread = np.where(over == 0, np.sin(np.pi * (x % 1)), np.sin(np.pi * (y % 1)))
cloth = 0.78 + 0.20 * thread + 0.10 * (noise(6, 64, 64) - 0.5) + 0.08 * (noise(7, 6, 6) - 0.5)
save("FurnitureCloth", cloth)
