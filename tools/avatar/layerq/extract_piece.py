#!/usr/bin/env python3
"""Extract one drawn piece from a generated image by differencing against the locked base.
  extract_piece.py BASE_RGBA CAND OUT_PREFIX [--thr 14] [--min 3000]
Median-offset corrected, sigma-2 smoothed LAB dE; keep blobs >= --min px; fill holes; writes OUT_prefix_{mask,piece,paste}.png and prints stats."""
import sys, numpy as np, cv2
from PIL import Image
a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
thr, mn = opt("--thr", 14.0), opt("--min", 3000)
b = Image.open(a[0]).convert("RGBA"); W, H = b.size; al = np.asarray(b)[..., 3]
bg = Image.new("RGB", b.size, (236, 236, 236)); bg.paste(b, mask=b.split()[3]); B = np.asarray(bg)
_h = __import__("os").path.dirname(__import__("os").path.abspath(__file__)); sys.path.insert(0, _h + "/../lora"); sys.path.insert(0, _h + "/../transfer")
import gate_generated as G, parse as P
bimg = Image.fromarray(B); lb = P.parse(bimg)
cim = G.prep(a[1], (W, H)); cim, li = G.register(bimg, cim, lb, P.parse(cim)); C = np.asarray(cim)
lab = lambda x: cv2.cvtColor(x, cv2.COLOR_RGB2LAB).astype(np.float32)
d = lab(C) - lab(B); d -= np.median(d.reshape(-1, 3), 0)
d = cv2.GaussianBlur(d, (0, 0), 2); e = np.sqrt((d ** 2).sum(2))
skin = C[(lb == G.FACE) & (np.arange(H)[:, None] < int(H * .2))]; tone = np.median(skin, 0)   # the candidate's own skin tone (the model recolours skin)
ring = lab(C); sl = lab(np.uint8([[tone]]))[0, 0]; dsk = np.sqrt(((ring - sl) ** 2).sum(2))
bsk = np.sqrt(((lab(B) - sl) ** 2).sum(2))
m = ((e > thr) & (dsk > 16)).astype(np.uint8)   # fabric: changed AND not skin-coloured
m[int(H * .66):] = 0; m[:int(H * .235)] = 0                       # head rows are never fabric (a top's collar starts below the chin)
near = cv2.dilate((al > 128).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))) > 0
m &= near.astype(np.uint8)                                          # the piece lies within ~30 px of the body: drops the model's drop shadow
m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))   # thin outline strokes of bare arms
n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
k = np.zeros_like(m)
for i in range(1, n):
    if st[i, 4] >= mn: k[cc == i] = 1
k = cv2.morphologyEx(k, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))   # shaded fabric reads skin-coloured: bridge the holes
cnt, _ = cv2.findContours(k, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE); f = np.zeros_like(k); cv2.drawContours(f, cnt, -1, 1, -1)
f = cv2.erode(f, np.ones((3, 3), np.uint8)); soft = cv2.GaussianBlur(f.astype(np.float32), (0, 0), 1)
P = np.dstack([C, (soft * 255).astype(np.uint8)]); Image.fromarray(P).save(a[2] + "_piece.png"); Image.fromarray(f * 255).save(a[2] + "_mask.png")
out = np.asarray(bg).astype(np.float32) * (1 - soft[..., None]) + C * soft[..., None]; Image.fromarray(out.astype(np.uint8)).save(a[2] + "_paste.png")
ys, xs = np.nonzero(f); print("blobs", int(n - 1), "piece_px", int(f.sum()), "bbox", (xs.min(), ys.min(), xs.max(), ys.max()) if len(xs) else None)
