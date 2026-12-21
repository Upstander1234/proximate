#!/usr/bin/env python3
"""Cut the blank base figure out of its flat grey background into an RGBA image (alpha from distance to the grey, colour
decontaminated so no grey fringe remains). Usage: makeBaseAlpha.py IN.png OUT.webp"""
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
src = np.array(Image.open(sys.argv[1]).convert("RGB")).astype(np.float32)
bg = np.median(np.concatenate([src[:15, :15].reshape(-1, 3), src[-15:, -15:].reshape(-1, 3)]), 0)
d = np.abs(src - bg).sum(2)
solid = d > 40
holes = ndi.binary_fill_holes(solid) & ~solid                # fill only small enclosed holes; the gap between arm and torso stays open
hl, hk = ndi.label(holes)
sizes = ndi.sum(holes, hl, range(1, hk + 1)); means = ndi.mean(d, hl, range(1, hk + 1))
solid |= np.isin(hl, [i + 1 for i in range(hk) if sizes[i] < 400 and means[i] > 25])   # a hole that is still grey is background (a gap), keep it open
solid = ndi.binary_opening(solid, iterations=2)
lab, k = ndi.label(solid); sz = ndi.sum(solid, lab, range(1, k + 1)); solid = np.isin(lab, [i + 1 for i, s in enumerate(sz) if s > 3000])
inner = ndi.binary_erosion(solid, iterations=2)
a = np.clip((d - 8) / 40.0, 0, 1)                       # soft edge from the colour distance
a = np.where(inner, 1.0, np.where(ndi.binary_dilation(solid, iterations=2), a, 0.0))
a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 0.6)
a = np.where(inner, 1.0, a)
al = np.maximum(a, 1e-3)[:, :, None]
col = np.where(a[:, :, None] > 0.02, (src - (1 - a[:, :, None]) * bg) / al, src)
# edge colour: near the border take the colour from just inside (the blend with grey is not skin)
inside = ndi.binary_erosion(solid, iterations=3)
nearest = ndi.distance_transform_edt(~inside, return_indices=True)[1]
fix = (a < 0.98) & (a > 0.02)
col[fix] = src[nearest[0][fix], nearest[1][fix]]
out = np.dstack([np.clip(col, 0, 255), a * 255]).round().astype(np.uint8)
Image.fromarray(out).save(sys.argv[2], "WEBP", lossless=True, exact=True)
print("alpha px", int((a > 0.5).sum()))
