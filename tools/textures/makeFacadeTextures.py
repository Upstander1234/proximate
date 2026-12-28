"""makeFacadeTextures.py: the in-house tiling PBR sets for building walls and roofs (photoreal art
direction, docs/design/3d.md: we make what we can ourselves). Each set is an albedo, an OpenGL normal
map and a roughness map, 512 px square, written to public/textures/pbr/ as <Name>_Color.jpg,
_NormalGL.jpg and _Roughness.jpg, the layout render/surfaces.js reads. Deterministic (fixed seeds).

    python3 tools/textures/makeFacadeTextures.py

Sizes are [A] ordinary US and Japanese building materials; each set's real width is in surfaces.js.
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "textures", "pbr")
N = 512

def noise(seed, scale, octaves=4):
    """Tiling value noise in 0..1 (sums of periodic grids, smoothed)."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((N, N)); amp = 1.0; tot = 0.0
    for o in range(octaves):
        cells = max(2, int(scale * 2 ** o))
        g = rng.random((cells, cells))
        # bilinear upsample with wraparound
        ys = np.linspace(0, cells, N, endpoint=False); xs = ys
        y0 = np.floor(ys).astype(int); x0 = y0; fy = ys - y0; fx = fy
        y1 = (y0 + 1) % cells; x1 = y1
        fy = fy * fy * (3 - 2 * fy); fx = fy
        a = g[np.ix_(y0, x0)]; b = g[np.ix_(y0, x1)]; c = g[np.ix_(y1, x0)]; d = g[np.ix_(y1, x1)]
        v = (a * (1 - fx)[None, :] + b * fx[None, :]) * (1 - fy)[:, None] + (c * (1 - fx)[None, :] + d * fx[None, :]) * fy[:, None]
        acc += amp * v; tot += amp; amp *= 0.5
    return acc / tot

def normal_from(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5
    drow = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5
    nx = -dx * strength; ny = drow * strength; nz = np.ones_like(height)
    L = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / L, ny / L, nz / L], -1)

def save(name, albedo, height, rough, strength):
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray((np.clip(albedo, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, f"{name}_Color.jpg"), quality=88)
    n = normal_from(height, strength)
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(os.path.join(OUT, f"{name}_NormalGL.jpg"), quality=90)
    r = (np.clip(rough, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.stack([r, r, r], -1)).save(os.path.join(OUT, f"{name}_Roughness.jpg"), quality=90)

yy, xx = np.mgrid[0:N, 0:N] / N  # 0..1, row 0 at the top (the top of the wall)

def brick():
    # Running bond, US modular: 4 bricks across and 12 courses in 0.8 m (203 x 67 mm with joints).
    rows, cols, joint = 12, 4, 0.012 / 0.8 * 12
    r = np.floor(yy * rows); u = xx * cols + 0.5 * (r % 2); c = np.floor(u)
    fu = u - c; fv = yy * rows - r
    jx = 0.012 / 0.8 * cols * 0.8
    mortar = (fu < jx) | (fv < joint * 0.9)
    rng = np.random.default_rng(7)
    tone = rng.random((rows, cols + 1))
    t = tone[r.astype(int) % rows, c.astype(int) % (cols + 1)]
    base = np.stack([0.55 + 0.12 * t, 0.27 + 0.07 * t, 0.2 + 0.05 * t], -1)
    grain = noise(11, 24, 4)[..., None]
    alb = base * (0.82 + 0.3 * grain)
    alb = np.where(mortar[..., None], np.array([0.66, 0.64, 0.6]) * (0.9 + 0.15 * noise(12, 40, 2))[..., None], alb)
    h = np.where(mortar, 0.0, 1.0) + 0.15 * noise(13, 30, 3)
    rough = np.where(mortar, 0.95, 0.82 + 0.1 * noise(14, 20, 2))
    save("FacadeBrick", alb, h, rough, 3.0)

def siding():
    # Lap siding: 4 boards of 178 mm (7 in) exposure; each board's lower edge throws a shadow line.
    boards = 4
    v = yy * boards; f = v - np.floor(v)
    grain = noise(21, 6, 3)
    paint = 0.86 + 0.06 * noise(22, 60, 2)
    shade = np.clip(0.55 + 0.45 * (1 - f) ** 0.25, 0, 1)  # darker toward each board's top under the lap
    alb = np.stack([paint * shade] * 3, -1) * (0.97 + 0.03 * grain[..., None])
    h = f * 0.6 + 0.04 * grain   # thicker at the butt (bottom) of each board
    h = np.where(f > 0.97, 0.0, h)
    rough = 0.6 + 0.08 * noise(23, 30, 2)
    save("FacadeSiding", alb, h, rough, 6.0)

def shingles():
    # Three-tab asphalt shingles: 7 courses of 143 mm in 1 m, tabs 333 mm, slots offset each course.
    courses, tabs = 7, 3
    r = np.floor(yy * courses); fv = yy * courses - r
    u = xx * tabs + 0.5 * (r % 2); fu = u - np.floor(u)
    slot = fu < 0.025
    edge = fv > 0.93
    rng = np.random.default_rng(31)
    tone = rng.random((courses, tabs + 1))
    t = tone[r.astype(int), np.floor(u).astype(int) % (tabs + 1)]
    gran = noise(32, 90, 2)
    lum = 0.42 + 0.08 * t + 0.1 * (gran - 0.5)
    lum = np.where(slot | edge, lum * 0.45, lum)
    alb = np.stack([lum, lum * 0.98, lum * 0.95], -1)
    h = np.where(slot, 0.0, 0.6 + 0.4 * (1 - fv)) + 0.08 * gran
    rough = 0.9 + 0.05 * gran
    save("FacadeShingle", alb, h, rough, 4.0)

def corrugated():
    # Corrugated steel: 10 ribs of 76 mm across 0.76 m; ribs run up the wall.
    ribs = 10
    phase = xx * ribs * 2 * np.pi
    h = 0.5 + 0.5 * np.cos(phase)
    streak = noise(41, 3, 3)
    lum = 0.72 + 0.12 * (streak - 0.5) + 0.05 * np.cos(phase)
    alb = np.stack([lum, lum * 1.01, lum * 1.02], -1)
    rough = 0.45 + 0.2 * noise(42, 12, 3)
    save("FacadeCorrugated", alb, h, rough, 8.0)

def brownstone():
    # Ashlar sandstone: blocks 600 x 300 mm with fine joints, two across and four courses in 1.2 m.
    rows, cols = 4, 2
    r = np.floor(yy * rows); u = xx * cols + 0.5 * (r % 2); fu = u - np.floor(u); fv = yy * rows - r
    joint = (fu < 0.008) | (fv < 0.012)
    vein = noise(51, 5, 5); fine = noise(52, 50, 3)
    rng = np.random.default_rng(53); tone = rng.random((rows, cols + 1))
    t = tone[r.astype(int), np.floor(u).astype(int) % (cols + 1)]
    base = np.array([0.42, 0.29, 0.22])
    alb = base[None, None, :] * (0.85 + 0.2 * vein[..., None] + 0.1 * t[..., None] + 0.08 * fine[..., None])
    alb = np.where(joint[..., None], base * 0.7, alb)
    h = np.where(joint, 0.0, 1.0) + 0.25 * fine
    rough = 0.88 + 0.06 * fine
    save("FacadeBrownstone", alb, h, rough, 2.5)

def tile():
    # Japanese facade tile: 45 x 95 mm with 5 mm joints, laid in stack bond; 5 across, 10 up in 0.5 m.
    cols, rows = 5, 10
    fu = xx * cols - np.floor(xx * cols); fv = yy * rows - np.floor(yy * rows)
    joint = (fu < 0.05) | (fv < 0.1)
    rng = np.random.default_rng(61); tone = rng.random((rows, cols))
    t = tone[np.floor(yy * rows).astype(int), np.floor(xx * cols).astype(int)]
    lum = 0.82 + 0.1 * t + 0.04 * noise(62, 80, 2)
    alb = np.stack([lum, lum * 0.98, lum * 0.94], -1)
    alb = np.where(joint[..., None], np.array([0.6, 0.6, 0.58]), alb)
    h = np.where(joint, 0.0, 1.0)
    rough = np.where(joint, 0.9, 0.3 + 0.1 * t)
    save("FacadeTile", alb, h, rough, 2.0)

def sidewalk():
    # Poured concrete sidewalk: 1.5 m (5 ft) squares with tooled joints, 3 m to the tile.
    u, v = (xx * 2) % 1, (yy * 2) % 1
    edge = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * 1.5  # m to the nearest joint
    joint = edge < 0.008
    tooled = np.clip((edge - 0.008) / 0.05, 0, 1)  # the smooth band the edging tool leaves
    rng = np.random.default_rng(71)
    slab = rng.random((2, 2))[(yy * 2).astype(int) % 2, (xx * 2).astype(int) % 2]
    grain = noise(72, 180, 2) - 0.5
    broom = noise(73, 90, 2) - 0.5
    blotch = noise(74, 5, 5) - 0.5
    lum = 0.6 + 0.05 * (slab - 0.5) + 0.11 * blotch + 0.14 * grain * (0.5 + 0.5 * tooled)
    lum = lum + 0.03 * (1 - tooled)
    # Dark grit and the odd flat spot of old gum.
    lum = np.where(rng.random((N, N)) > 0.992, lum * 0.7, lum)
    for _ in range(14):
        cx, cy, r = rng.random(), rng.random(), rng.uniform(0.004, 0.009)
        dx = np.abs(xx - cx); dy = np.abs(yy - cy)
        lum = np.where(np.minimum(dx, 1 - dx) ** 2 + np.minimum(dy, 1 - dy) ** 2 < r * r, lum * 0.72, lum)
    alb = np.stack([lum, lum * 0.985, lum * 0.95], -1)
    alb = np.where(joint[..., None], np.array([0.34, 0.33, 0.31]), alb)
    h = np.where(joint, 0.0, 0.6 + 0.25 * grain * tooled + 0.1 * broom * tooled)
    rough = np.where(joint, 0.95, 0.82 + 0.1 * grain)
    save("Sidewalk", alb, h, rough, 1.6)

for f in (brick, siding, shingles, corrugated, brownstone, tile, sidewalk):
    f()
    print("made", f.__name__)
