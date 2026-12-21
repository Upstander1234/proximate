#!/usr/bin/env python3
"""Recolor the base's skin to a flat key colour (line art kept) for matting-style piece generation.
  mannequin.py BASE_RGBA OUT_PNG R,G,B"""
import sys, numpy as np, cv2
from PIL import Image
b = Image.open(sys.argv[1]).convert("RGBA"); A = np.asarray(b).copy(); key = [int(v) for v in sys.argv[3].split(",")]
rgb = A[..., :3]; al = A[..., 3] > 200
lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
H, W = al.shape; core = al.copy(); core[:int(H * .2)] = False; core[int(H * .62):] = False
L = lab[..., 0]; pts = lab[core & (L > 55)]
_, _, pal = cv2.kmeans(pts[::3], 4, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, .5), 2, cv2.KMEANS_PP_CENTERS)
d = np.min([np.sqrt(((lab - c) ** 2).sum(2)) for c in pal], axis=0)
skin = al & (d < 22)                                        # skin incl. its shading; dark line art (far from palette) is kept
skin = cv2.morphologyEx(skin.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)) > 0
A[skin, :3] = key; Image.fromarray(A).save(sys.argv[2]); print("skin px", int(skin.sum()), "of", int(al.sum()))
