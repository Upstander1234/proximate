#!/usr/bin/env python3
"""Remove stray dark specks and dashes from the bare base, once. Writes a copy (bare_base_seed2_clean.png); the original stays.
  clean_specks.py [IN OUT]"""
import os, sys, numpy as np, cv2
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
src, out = (sys.argv[1:3] if len(sys.argv) > 2 else (H + "/bare_base_seed2.png", H + "/bare_base_seed2_clean.png"))
a = np.asarray(Image.open(src).convert("RGBA")).copy()
solid = (a[..., 3] > 40).astype(np.uint8)
flat = a[..., :3].copy(); flat[solid == 0] = 236
g = cv2.cvtColor(flat, cv2.COLOR_RGB2GRAY).astype(np.int16)
dark = ((g < cv2.medianBlur(g.astype(np.uint8), 15).astype(np.int16) - 35) & (solid > 0)).astype(np.uint8)
rim = cv2.erode(solid, np.ones((17, 17), np.uint8)) == 0
n, cc, st, _ = cv2.connectedComponentsWithStats(dark, 8)
bad = np.zeros_like(dark)
for i in range(1, n):
    comp = cc == i
    if st[i, 4] < 8 or (st[i, 4] < 30 and rim[comp].any()):      # long line art is one big component and stays
        bad[comp] = 1
bad = cv2.dilate(bad, np.ones((3, 3), np.uint8))
# ticks joined to real line art, so no size rule finds them: listed once by position (this is the one locked base)
for x, y, r in ((252, 254, 4), (276, 263, 3), (315, 301, 3)):
    spot = np.zeros_like(bad); cv2.circle(spot, (x, y), r, 1, -1)
    bad |= spot & dark
a[..., :3] = np.where(bad[..., None] > 0, cv2.inpaint(flat, bad, 4, cv2.INPAINT_TELEA), a[..., :3])
# outline: drop protrusions a few px wide
o = cv2.morphologyEx((a[..., 3] > 128).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
n, cc, st, _ = cv2.connectedComponentsWithStats(o, 8)
o = (cc == 1 + st[1:, 4].argmax()).astype(np.float32)
a[..., 3] = np.minimum(a[..., 3], (cv2.GaussianBlur(o, (0, 0), 0.7) * 255).round().astype(np.uint8))
Image.fromarray(a).save(out); print("specks repainted px", int(bad.sum()), "->", out)
