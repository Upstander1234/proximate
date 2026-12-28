# Draws the hair card atlas, tools/blender/hair_cards.png: every column is one card, its strands
# running down the image (v along the card, from the root at the top to the tip at the bottom).
#   blender -b -P tools/blender/hair_texture.py
# Strands are drawn one by one, oversampled 2x and filtered down, each with its own shade (hair is not
# one color strand to strand), a slight wave, a taper and its own length, so a card's lower end thins
# out the way a real lock does. Color stays near white: the game multiplies in the hair color.
import os
import numpy as np
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W, H, COLS = 2048, 2048, 8
SS = 2  # oversampling
rng = np.random.default_rng(7)

# (strands across, how far in from the card edge they gather, shortest strand as a fraction, flyaway)
KINDS = [
    (420, 0.06, 0.84, 0.0), (420, 0.06, 0.82, 0.0), (380, 0.08, 0.76, 0.0),   # dense: the body of the hair
    (240, 0.1, 0.68, 0.0), (200, 0.12, 0.62, 0.0),                             # thinner layers
    (90, 0.16, 0.45, 0.0),                                                     # wisps, for the outside
    (22, 0.25, 0.4, 0.0),                                                      # a few strands
    (6, 0.3, 0.3, 1.0),                                                        # flyaways
]


def tile(n, inset, shortest, fly):
    w, h = (W // COLS) * SS, H * SS
    rgb = np.zeros((h, w), np.float32)
    ro = np.zeros((h, w), np.float32)
    a = np.zeros((h, w), np.float32)
    v = np.arange(h, dtype=np.float32) / h  # 0 at the root
    cols = np.arange(w, dtype=np.float32)
    # Strands lie in sub-locks a few millimeters wide, with thin gaps between: the structure that is
    # still there when the texture is seen small (a fine-strand-only texture blurs to a flat strip).
    nsub = max(1, int(round(n / 45)))
    subs = [((0.5 + (rng.beta(2.0, 2.0) - 0.5) * (1 - 2 * inset) * 2) * w, rng.uniform(0.045, 0.085) * w,
             rng.uniform(shortest, 1.0), np.clip(rng.normal(0, 0.07), -0.15, 0.15), rng.normal(0, 0.03) * w) for _ in range(nsub)]
    for k in rng.permutation(n):
        sx, sw, send, sshade, sdrift = subs[k % nsub]
        x0 = sx + rng.normal(0, sw) if not fly else (0.5 + (rng.random() - 0.5) * (1 - 2 * inset)) * w
        end = min(1.0, send * rng.uniform(0.85, 1.08)) if not fly else rng.uniform(0.5, 1.0)
        start = rng.uniform(0, 0.04)
        drift = (sdrift + rng.normal(0, 0.01) * w) if not fly else rng.normal(0, 0.09) * w
        wave_a = rng.uniform(0.002, 0.008) * w * (3 if fly else 1)
        wave_f, ph = rng.uniform(2, 6), rng.uniform(0, 6.3)
        x = x0 + drift * v ** 1.6 + wave_a * np.sin(v * wave_f * 6.283 + ph)
        width = rng.uniform(0.75, 1.15) * SS  # hair is 50 to 100 microns: a pixel or so at card scale
        shade = np.clip(rng.normal(0.86 + sshade, 0.06), 0.5, 1.0)
        # Each strand its own gloss: cuticle wear differs hair to hair, and the lighter ones are duller.
        rough = np.clip(rng.normal(0.47, 0.08) + (shade - 0.86) * 0.4, 0.3, 0.7)
        if fly:  # a lone strand standing out of the hair catches the light along its length: smooth cuticle
            rough = np.clip(rough - 0.2, 0.22, 0.4)
        # Coverage along the strand: fades in at the root, tapers to nothing at its own tip.
        along = np.clip((v - start) / 0.02, 0, 1) * np.clip((end - v) / (0.1 * end), 0, 1) ** 0.8
        live = np.nonzero(along > 0.003)[0]
        if not len(live):
            continue
        xs = x[live]
        lo = np.clip(np.floor(xs - 3 * width).astype(int), 0, w - 1)
        for d in range(int(np.ceil(6 * width)) + 2):
            c = np.clip(lo + d, 0, w - 1)
            cov = np.exp(-0.5 * ((cols[c] - xs) / width) ** 2) * along[live] * 0.92
            # "over": this strand on top of what is already there
            rgb[live, c] = shade * cov + rgb[live, c] * (1 - cov)
            ro[live, c] = rough * cov + ro[live, c] * (1 - cov)
            a[live, c] = cov + a[live, c] * (1 - cov)
    # Shadowing inside the clump: deeper (more covered) regions are darker, roots a little darker too.
    from_root = np.clip(v / 0.1, 0, 1)[:, None]
    rgb = np.where(a > 1e-4, rgb / np.maximum(a, 1e-4), 0) * (0.82 + 0.18 * from_root)
    ro = np.where(a > 1e-4, ro / np.maximum(a, 1e-4), 0.55) + (1 - from_root) * 0.08  # roots duller
    # Filter down the oversampled tile.
    rgb = rgb.reshape(h // SS, SS, w // SS, SS).mean(axis=(1, 3))
    a = a.reshape(h // SS, SS, w // SS, SS).mean(axis=(1, 3))
    ro = ro.reshape(h // SS, SS, w // SS, SS).mean(axis=(1, 3))
    return rgb, a, ro


out = np.zeros((H, W, 4), np.float32)
mr = np.ones((H, W, 4), np.float32)  # glTF metallic-roughness: G roughness, B metallic (0)
mr[..., 0] = 1.0
mr[..., 2] = 0.0
tw = W // COLS
for i, kind in enumerate(KINDS):
    rgb, a, ro = tile(*kind)
    mr[:, i * tw:(i + 1) * tw, 1] = ro
    out[:, i * tw:(i + 1) * tw, 0] = rgb
    out[:, i * tw:(i + 1) * tw, 1] = rgb * 0.93   # a warm brown undertone, even in black hair
    out[:, i * tw:(i + 1) * tw, 2] = rgb * 0.86
    out[:, i * tw:(i + 1) * tw, 3] = a
# Color under transparent texels: the neighbors' color, so filtering does not darken the edges.
filled = out[..., :3].copy()
mean = filled[out[..., 3] > 0.05].mean(axis=0)
filled[out[..., 3] <= 0.05] = mean
out[..., :3] = np.where(out[..., 3:4] > 0.05, out[..., :3], filled)

img = bpy.data.images.new("hair_cards", W, H, alpha=True)
img.pixels.foreach_set(out[::-1].ravel())  # Blender's rows run bottom up
img.filepath_raw = os.path.join(ROOT, "tools", "blender", "hair_cards.png")
img.file_format = "PNG"
img.save()
print("wrote", img.filepath_raw, "coverage by column", [round(float(out[:, i * tw:(i + 1) * tw, 3].mean()), 3) for i in range(COLS)])

img = bpy.data.images.new("hair_cards_mr", W, H, alpha=True)
img.pixels.foreach_set(mr[::-1].ravel())
img.filepath_raw = os.path.join(ROOT, "tools", "blender", "hair_cards_mr.png")
img.file_format = "PNG"
img.save()
print("wrote", img.filepath_raw)
