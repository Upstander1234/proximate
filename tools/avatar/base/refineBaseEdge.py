#!/usr/bin/env python3
"""Give the blank base a clean, continuous silhouette: smooth the jagged alpha, replace the speckled colour in the outer band with
the colour just inside, and draw one continuous anti-aliased outline below the neck (the head already carries its own).
Usage: refineBaseEdge.py IN.webp OUT.webp"""
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
im = np.array(Image.open(sys.argv[1]).convert("RGBA")); H, W = im.shape[:2]
S = 4
m = (im[:, :, 3] > 127)
# gaps narrower than ~6 px between two parts of the body (forearm against thigh) are contact, not background: close them
closed = ndi.binary_closing(m, structure=cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)).astype(bool))
new = closed & ~m
if new.any():
    im[:, :, :3] = cv2.inpaint(np.ascontiguousarray(im[:, :, :3]), (new * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
    m = closed
big = cv2.resize(m.astype(np.float32), (W * S, H * S), interpolation=cv2.INTER_LINEAR)
big = cv2.GaussianBlur(big, (0, 0), 2.2 * S / 2)                 # smooth contour (about 1.1 source px)
sil = big > 0.5
alpha = cv2.resize(sil.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
# colour: outer band replaced by the nearest colour from 4 px inside
inner = ndi.binary_erosion(alpha > 0.99, iterations=4)
idx = ndi.distance_transform_edt(~inner, return_indices=True)[1]
band = (alpha > 0.01) & ~inner
rgb = im[:, :, :3].copy(); rgb[band] = im[idx[0][band], idx[1][band], :3]
rgb = cv2.GaussianBlur(rgb.astype(np.float32), (0, 0), 0.7)
rgb = np.where((alpha > 0.01)[:, :, None] & ~inner[:, :, None], rgb, im[:, :, :3])
# outline: a ring of width about 1.3 px just inside the silhouette, in a darker skin tone
dist = ndi.distance_transform_edt(sil) / S                       # source px from the edge, measured inside
ring = np.clip(1.5 - dist, 0, 1)
ring = cv2.resize(ring.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
ramp = np.clip((np.arange(H)[:, None] - 285) / 40.0, 0, 1)       # none on the head, full from y 325
line = np.array([138, 92, 88], np.float32)
strength = 0.8 * ring * ramp
rgb = rgb * (1 - strength[:, :, None]) + line * strength[:, :, None]
out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).round().astype(np.uint8)
Image.fromarray(out).save(sys.argv[2], "WEBP", lossless=True, exact=True)
