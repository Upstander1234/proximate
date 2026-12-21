#!/usr/bin/env python3
"""Triangulation matting with the generator as the camera: one piece drawn over two flat key colours (same seed, prompt).
  matte_pair.py KEY1_IMG KEY2_IMG R,G,B R,G,B OUT_PREFIX
alpha = 1 - |C1-C2| / |K1-K2| (per pixel), colour = (C1 - (1-alpha) K1) / alpha. Prints agreement stats; writes OUT_alpha.png, OUT_piece.png (RGBA)."""
import sys, numpy as np
from PIL import Image
a = sys.argv[1:]; K1 = np.array([int(v) for v in a[2].split(",")], np.float32); K2 = np.array([int(v) for v in a[3].split(",")], np.float32)
C1 = np.asarray(Image.open(a[0]).convert("RGB")).astype(np.float32); C2 = np.asarray(Image.open(a[1]).convert("RGB")).astype(np.float32)
bg = np.array([236, 236, 236], np.float32)
al = np.clip(1 - np.linalg.norm(C1 - C2, axis=2) / np.linalg.norm(K1 - K2), 0, 1)
col = (C1 - (1 - al[..., None]) * K1) / np.maximum(al[..., None], 1e-3)
print("opaque px", int((al > .95).sum()), "partial px", int(((al > .05) & (al <= .95)).sum()))
Image.fromarray((al * 255).astype(np.uint8)).save(a[4] + "_alpha.png")
Image.fromarray(np.dstack([col.clip(0, 255), al * 255]).astype(np.uint8)).save(a[4] + "_piece.png")
