#!/usr/bin/env python3
"""Remove grey, brown or white blotches inside the blank base: pixels whose hue departs from the local skin hue
(CIELAB a*/b* against a wide local median) are inpainted from the surrounding skin. Skin shading (lightness) is left alone.
Usage: cleanBlotches.py IN.webp OUT.webp"""
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
im = np.array(Image.open(sys.argv[1]).convert("RGBA")); H, W = im.shape[:2]
al = im[:, :, 3] > 200
inner = ndi.binary_erosion(al, iterations=3)
lab = cv2.cvtColor(im[:, :, :3], cv2.COLOR_RGB2LAB).astype(np.float32)
a_, b_ = lab[:, :, 1] - 128, lab[:, :, 2] - 128
ch = np.hypot(a_, b_)
# grey or white specks (chroma far below skin's 11-14): leftovers of the background or of removed outlines. Skin shading, even
# strongly pink or shadowed, keeps its chroma and is left alone.
bad = (ch < 8.5) & inner
bad[:300] = False
bad = ndi.binary_dilation(bad, iterations=2) & inner
# thin dark flecks inside the contact line between the left forearm and the thigh (leftover outline pieces)
L = lab[:, :, 0]; Lloc = cv2.GaussianBlur(L, (0, 0), 3)
box = np.zeros((H, W), bool); box[675:745, 108:145] = True
fl = box & inner & (L < Lloc - 6)
bad |= ndi.binary_dilation(fl, iterations=2) & inner
print("blotch px", int(bad.sum()))
rgb = cv2.inpaint(np.ascontiguousarray(im[:, :, :3]), (bad * 255).astype(np.uint8), 4, cv2.INPAINT_TELEA)
im[:, :, :3] = rgb
Image.fromarray(im).save(sys.argv[2], "WEBP", lossless=True, exact=True)
