#!/usr/bin/env python3
"""Fit a bottom garment's fill to the blank base: extend the fill outward (colour by inpainting) over the strip of body that sticks out
beside the garment (at most MAX_PX), so the ragged garment edge no longer leaves a hole or a bare hip beside it.
Usage: fitBottomToBase.py OUTFIT [fix]   (e.g. loosetee)"""
import os, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/avatars/")
MAX_PX = 12; ROWS = (596, 940)
o = sys.argv[1]; f = f"{R}wardrobe/{o}/bottom_fill.webp"
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "base/garment_src", f"{o}_bottom_fill.webp")   # the unfitted original, kept so the fit is repeatable
if not os.path.exists(SRC): os.makedirs(os.path.dirname(SRC), exist_ok=True); Image.open(f).save(SRC, "WEBP", lossless=True, exact=True)
fill = np.array(Image.open(SRC).convert("RGBA")); base = np.array(Image.open(R + "base/base_skin.webp").convert("RGBA"))[:, :, 3] > 200
g = fill[:, :, 3] > 40
Y = np.arange(1024)[:, None]
# horizontal distance to the garment within the same row (rows above the waistband have no garment, so nothing is added there)
d = np.full(g.shape, 1e9); cols = np.arange(g.shape[1])
for y in range(*ROWS):
    xs = np.where(g[y])[0]
    if not len(xs): continue
    lo, hi = xs.min(), xs.max()                                      # only outside the garment's own span: the gap between the legs stays open
    d[y] = np.where(cols < lo, lo - cols, np.where(cols > hi, cols - hi, 1e9))
leg = ~(Y < ROWS[0]) & (Y < ROWS[1])
new = base & ~g & (d <= MAX_PX) & leg
new = ndi.binary_opening(new, iterations=1)
# the garment's own edge is ragged (notches and teeth where its drawing meets the old hand): close notches up to ~8 px, but only on
# body (never across the gap between the legs or the gap between the hand and the thigh, which are background in the base)
ext = g | new
st = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)).astype(bool)
closed = ndi.binary_closing(ext, structure=st) & ~ext & leg & ndi.binary_dilation(base, iterations=2)
new = new | closed
# the garment's outermost pixels carry colour bled from the old body (a pink rim on blue jeans): recolour a rim pixel from the solid
# garment just inside when it differs a lot, and colour the added pixels from that solid interior too (not from the rim)
solid = ndi.binary_erosion(g, iterations=4)
nn = ndi.distance_transform_edt(~solid, return_indices=True)[1]
rim = g & ~solid
labv = cv2.cvtColor(fill[:, :, :3], cv2.COLOR_RGB2LAB).astype(np.float32)
near = labv[nn[0], nn[1]]
bad = rim & (np.sqrt(((labv - near) ** 2).sum(2)) > 22)
fill[bad, :3] = fill[nn[0][bad], nn[1][bad], :3]
fill[new, :3] = fill[nn[0][new], nn[1][new], :3]; fill[new, 3] = 255
cur = np.array(Image.open(f).convert("RGBA"))
stale = int(((cur[:, :, 3] > 40) != (fill[:, :, 3] > 40)).sum()); stale = 0 if stale < 400 else stale    # pixels where the shipped file differs from a fresh fit
print(o, "px added", int(new.sum()), "stale", stale)
if len(sys.argv) > 2 and sys.argv[2] == "fix":
    Image.fromarray(fill).save(f, "WEBP", lossless=True, exact=True); stale = 0
sys.exit(1 if stale else 0)
