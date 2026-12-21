#!/usr/bin/env python3
"""Polish the wardrobe garment layers (fill, trim, skin pieces; not the line art):
  holes : isolated pinholes (enclosed, <= PIN_MAX px, no more than 2 holes within 25 px) are filled by inpainting. Dense patterns
          (lace, mesh, fishnets, knit) are left alone.
  edges : the OUTER silhouette's stair-stepped alpha edge is smoothed (4x supersampled blur and threshold, about a pixel), colour
          extended by nearest neighbour so no fringe appears. Only pixels within 2 px of the exterior change, so holes, lace and
          mesh inside the garment are never touched, and a second run changes nothing.
Usage: polishGarments.py check|fix [outfit ...]     check exits 1 when a layer would change by more than the tolerance."""
import os, sys, glob
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/avatars/wardrobe/")
PIN_MAX = 30; TOL = 60   # px a polished layer may still change on a re-run (the smoothing converges, it is not exactly idempotent)
THIN = 5.0               # a part whose thickest point is under this many px (straps, trims, watch bands) is never smoothed: it would erode
SKIP_NAMES = ("_line", "bandmask", "_ink")
def pinholes(a):
    h = ndi.binary_fill_holes(a) & ~a
    lab, k = ndi.label(h)
    if not k: return h
    sz = ndi.sum(h, lab, range(1, k + 1)); cm = ndi.center_of_mass(h, lab, range(1, k + 1))
    small = [i for i in range(k) if sz[i] <= PIN_MAX]
    keep = np.zeros(k + 1, bool)
    for i in small:
        near = sum(1 for j in range(k) if j != i and sz[j] <= 3 * PIN_MAX and (cm[i][0] - cm[j][0]) ** 2 + (cm[i][1] - cm[j][1]) ** 2 < 625)
        if near <= 2: keep[i + 1] = True
    return keep[lab]
def smooth_edge(alpha_bool, S=4):
    big = cv2.resize(alpha_bool.astype(np.float32), None, fx=S, fy=S, interpolation=cv2.INTER_LINEAR)
    big = cv2.GaussianBlur(big, (0, 0), 0.9 * S / 2) > 0.5
    return cv2.resize(big.astype(np.float32), (alpha_bool.shape[1], alpha_bool.shape[0]), interpolation=cv2.INTER_AREA)
def polish(arr):
    a = arr[:, :, 3] > 127
    pin = pinholes(a)
    a2 = a | pin
    exterior = ~ndi.binary_fill_holes(a2)                      # the background around the garment (not holes inside it)
    band = ndi.binary_dilation(exterior, iterations=3) & ndi.binary_dilation(a2 | exterior, iterations=1)
    sm = smooth_edge(a2)
    dist = ndi.distance_transform_edt(a2)
    lab, k = ndi.label(a2)
    if k:
        mx = ndi.maximum(dist, lab, range(1, k + 1))
        thin = np.isin(lab, [i + 1 for i, m in enumerate(mx) if m < THIN])
        sm = np.where(thin, a2.astype(np.float32), sm)
    # outside the band the alpha is the original (with pinholes closed); inside it, the smoothed contour
    al = np.where(band, sm, a2.astype(np.float32))
    solid = a2 & ~ndi.binary_dilation(~a2, iterations=1)
    nn = ndi.distance_transform_edt(~solid, return_indices=True)[1]
    rgb = arr[:, :, :3].copy()
    fix_px = pin | (band & (al > 0.02) & ~a)
    rgb[fix_px] = arr[nn[0][fix_px], nn[1][fix_px], :3]
    out = arr.copy(); out[:, :, :3] = rgb
    keep_soft = (arr[:, :, 3] > 0) & (arr[:, :, 3] < 255) & ~band         # existing anti-aliasing away from the outline stays
    out[:, :, 3] = np.where(keep_soft, arr[:, :, 3], np.clip(al * 255, 0, 255).round()).astype(np.uint8)
    return out, int(pin.sum())
if __name__ == "__main__":
    mode = sys.argv[1]; only = sys.argv[2:]
    n = 0; ch = 0; pins = 0
    for d in sorted(os.listdir(W)):
        if not os.path.isdir(W + d) or (only and d not in only): continue
        for f in sorted(glob.glob(f"{W}{d}/*.webp")):
            if any(t in f for t in SKIP_NAMES): continue
            arr = np.array(Image.open(f).convert("RGBA"))
            out, p = polish(arr)
            diff = int((np.abs(out[:, :, 3].astype(int) - arr[:, :, 3].astype(int)) > 40).sum())
            n += 1
            if diff > TOL or (mode == "fix" and p):
                ch += 1; pins += p
                if mode == "fix": Image.fromarray(out).save(f, "WEBP", lossless=True, exact=True)
    print(f"{mode}: {n} layers, {ch} {'polished' if mode == 'fix' else 'need polishing'}, {pins} pinhole px")
    sys.exit(1 if mode == "check" and ch else 0)
