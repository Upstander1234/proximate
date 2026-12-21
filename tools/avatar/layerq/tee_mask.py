#!/usr/bin/env python3
"""Procedural short-sleeve tee mask from the region map: torso to the hips, upper arms to mid-sleeve, crew neckline carved at the neck base.
  tee_mask.py REGIONS_PNG BASE_RGBA OUT_MASK [--hem 0.585 --sleeve 0.43 --grow 14 --neck 7]"""
import sys, numpy as np, cv2
from PIL import Image
a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
R = np.asarray(Image.open(a[0])); H, W = R.shape; al = np.asarray(Image.open(a[1]).convert("RGBA"))[..., 3] > 128
hem, sl, gr, nk = opt("--hem", 0.585), opt("--sleeve", 0.40), opt("--grow", 14), opt("--neck", 7)
rows = np.arange(H)[:, None]
t = np.isin(R, [2, 3, 4]) & (rows < H * hem)
arms = np.isin(R, [5, 6, 9, 10]) & (rows < H * sl)
m = (t | arms).astype(np.uint8)
m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * gr + 1,) * 2))
neck = R == 19; ys, xs = np.nonzero(neck); cx = int(xs.mean()); yb = int(np.percentile(ys, 95)); hw = min(int((xs.max() - xs.min()) * .5), 44)   # neck half width (region includes shoulder slope: clamp)
ell = np.zeros_like(m); cv2.ellipse(ell, (cx, yb - 18), (hw + nk, 34 + nk), 0, 0, 360, 1, -1)   # crew neckline: round, dips ~22 px below the neck base
m[ell > 0] = 0; m[:int(H * .255)] = 0
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); m[~cv2.dilate(al.astype(np.uint8), np.ones((61, 61), np.uint8)).astype(bool)] = 0
Image.fromarray(m * 255).save(a[2]); print("px", int(m.sum()), "neck cx,yb,hw", cx, yb, hw)
b = np.asarray(Image.open(a[1]).convert("RGB")).copy(); b[m > 0] = (b[m > 0] * .4 + np.array([255, 0, 0]) * .6).astype(np.uint8); Image.fromarray(b[150:700]).save(a[2].replace(".png", "_ovl.png"))
