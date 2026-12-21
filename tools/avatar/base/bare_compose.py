#!/usr/bin/env python3
"""Compose the bare base from the underwear render and one model candidate, changing as little of the original drawing as possible.
Repaint mask = the garment pixels themselves (underwear fill dilated a few px) + off-skin patches inside the body (pink rims and stains that the
underwear layer leaves next to the garment). Everything else stays the ORIGINAL pixels, so line art and shading match the underwear model.
Inside the mask the candidate is colour-matched (gain+offset per LAB channel fitted on untouched skin) and lightly smoothed, then pasted with a soft edge.
  bare_compose.py RENDER_PNG RAW_PNG OUT_PNG [--grow 3] [--smooth 1] [--feather 1.5]"""
import os, sys, numpy as np, cv2
from PIL import Image
a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
grow, smooth, feather = opt("--grow", 3), opt("--smooth", 1), opt("--feather", 1.5)
R = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + "/../../..")
src = Image.open(a[0]).convert("RGBA"); W, H = src.size; alpha = np.asarray(src)[..., 3]
C = np.asarray(Image.composite(src.convert("RGB"), Image.new("RGB", src.size, (236, 236, 236)), src.split()[3]))
fill = (np.asarray(Image.open(f"{R}/public/avatars/wardrobe/underwear/underwear_fill.webp").convert("RGBA").resize((W, H)))[..., 3] > 10).astype(np.uint8)
line = (np.asarray(Image.open(f"{R}/public/avatars/wardrobe/underwear/underwear_line.webp").convert("RGBA").resize((W, H)))[..., 3] > 10).astype(np.uint8)   # strap and hem outlines drawn outside the fill
body = cv2.erode((alpha > 200).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
lab = lambda x: cv2.cvtColor(x, cv2.COLOR_RGB2LAB).astype(np.float32); Lc = lab(C)
g0 = cv2.cvtColor(C, cv2.COLOR_RGB2GRAY)
near = cv2.dilate(fill, np.ones((41, 41), np.uint8)) > 0
ref = body & ~(cv2.dilate(fill, np.ones((15, 15), np.uint8)) > 0) & near & (g0 > 120)                         # untouched skin around the garment
_, _, pal = cv2.kmeans(Lc[ref][::2], 5, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS)
dpal = np.min([np.sqrt(((Lc - c) ** 2).sum(2)) for c in pal], axis=0)
head = np.zeros((H, W), bool); head[: int(H * 0.25)] = True; legs = np.zeros((H, W), bool); legs[int(H * 0.72):] = True
offskin = body & (dpal > 14) & (g0 > 110) & ~head & ~legs                                                   # pink rims/stains: off-skin colour, not ink, not face
offskin = cv2.morphologyEx(offskin.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)); offskin = cv2.dilate(offskin, np.ones((5, 5), np.uint8))
mask = ((cv2.dilate(fill | cv2.dilate(line, np.ones((5, 5), np.uint8)), np.ones((2 * grow + 1, 2 * grow + 1), np.uint8)) > 0) | (offskin > 0)) & body
shoulders = np.zeros((H, W), bool); shoulders[int(H * 0.235): int(H * 0.37)] = True      # strap remnants live in the original's shoulder art: the model's shoulders are clean, so take the whole band
mask |= shoulders & cv2.erode(body.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)
mask = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
Rm = np.asarray(Image.open(a[1]).convert("RGB"))[:H, :W]; Lr = lab(Rm); Lg = Lr.copy()
for ch in range(3):
    x, y = Lr[..., ch][ref], Lc[..., ch][ref]; g = float(np.clip(y.std() / max(x.std(), 1e-3), 0.5, 2.0)) if ch == 0 else 1.0
    Lg[..., ch] = (Lr[..., ch] - x.mean()) * g + y.mean()
G = cv2.cvtColor(Lg.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
for _ in range(smooth): G = cv2.bilateralFilter(G, 7, 12, 5)
w = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), feather)[..., None]
out = (C * (1 - w) + G * w).astype(np.uint8)
Image.fromarray(np.dstack([out, alpha])).save(a[2]); print("repaint mask", int(mask.sum()), "px of body", int(body.sum()), f"({100 * mask.sum() / body.sum():.1f}%)")
