#!/usr/bin/env python3
"""Deterministic cleanup of the composed kit layers (public/avatars/kit/*).

Every rule removes pixels that cannot belong to the character. Idempotent.
  glasses : only the frame area around the eyes (the layer carries stray body-outline
            fragments down to the knees: dashed marks beside the hips and legs).
  ink     : below the head, keep strokes on the hair outline, along the figure outline, or
            filling gaps in the garment layers (seams); marks floating over opaque cloth go.
Usage: polishKit.py check|fix [kit_dir ...]
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

K = os.path.join(os.path.dirname(__file__), "../../public/avatars/kit")
HEAD_Y = 245        # glasses frames end at y~210 on every kit (measured over 209 kits)
INK_HEAD_Y = 260    # eye/brow/lash/face strokes live above this line


def _load(d, n):
    f = os.path.join(K, d, n + ".webp")
    return (np.array(Image.open(f).convert("RGBA")), f) if os.path.exists(f) else (None, f)


def _save(arr, f):
    Image.fromarray(arr).save(f, "WEBP", lossless=True, exact=True)


CYAN_OK = {"rave", "scrubs"}  # outfits whose own colors are cyan or teal


def cyan_mask(arr):
    r, g, b = (arr[:, :, i].astype(int) for i in range(3))
    return (arr[:, :, 3] > 40) & (g > 150) & (b > 150) & (r < 110) & (b - r > 80)


def polish_dir(d, fix):
    changed = {}
    outfit = d[4:].rsplit("_", 1)[0].split("_", 1)[1]
    if outfit not in CYAN_OK:
        # a hair accessory's cyan streak was left inside the garment layers of the halfup variants
        for f in sorted(os.listdir(os.path.join(K, d))):
            n = f[:-5]
            if not f.endswith(".webp") or n in ("hair", "ink", "eyes", "glasses"): continue
            arr, fp = _load(d, n)
            m = cyan_mask(arr)
            if m.sum():
                changed[n + "_cyan"] = int(m.sum())
                if fix:
                    import cv2
                    grow = ndi.binary_dilation(m, iterations=2) & (arr[:, :, 3] > 40)
                    rgb = cv2.inpaint(np.ascontiguousarray(arr[:, :, :3]), grow.astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)
                    arr[grow, :3] = rgb[grow]
                    _save(arr, fp)
    g, gf = _load(d, "glasses")
    if g is not None:
        bad = (g[:, :, 3] > 0)
        bad[:HEAD_Y] = False
        if bad.any():
            changed["glasses"] = int(bad.sum())
            if fix: g[bad] = 0; _save(g, gf)
    ink, inf = _load(d, "ink")
    hair, _ = _load(d, "hair")
    if ink is not None and hair is not None:
        body = np.zeros(ink.shape[:2], bool)
        for n in sorted(f[:-5] for f in os.listdir(os.path.join(K, d)) if f.endswith(".webp")):
            if n in ("hair", "ink", "eyes", "glasses"): continue
            arr, _ = _load(d, n)
            if arr is not None: body |= arr[:, :, 3] > 40
        # ink is legitimate in small enclosed gaps of the garment layers (seams and folds: the layer has holes
        # exactly there) and hugging the outline; ink over opaque cloth or loose in the background is not
        holes = ndi.binary_fill_holes(body) & ~body
        hl, hk = ndi.label(holes)
        small = np.zeros_like(holes)
        if hk:
            hs = ndi.sum(holes, hl, range(1, hk + 1))
            small = np.isin(hl, [i + 1 for i, v in enumerate(hs) if v < 900])
        gap = small | (ndi.distance_transform_edt(~body) <= 2.5)  # seam holes, or hugging the figure outline
        near_hair = ndi.binary_dilation(hair[:, :, 3] > 40, iterations=4)
        a = ink[:, :, 3] > 0
        drop = a & ~gap & ~near_hair
        drop[:INK_HEAD_Y] = False
        if drop.any():
            changed["ink"] = int(drop.sum())
            if fix: ink[drop] = 0; _save(ink, inf)
    return changed


if __name__ == "__main__":
    mode = sys.argv[1]
    dirs = sys.argv[2:] or sorted(x for x in os.listdir(K) if x.startswith("kit_"))
    tot = 0
    for d in dirs:
        c = polish_dir(d, mode == "fix")
        if c:
            tot += 1
            if len(dirs) < 10: print(d, c)
    print(f"{mode}: {tot}/{len(dirs)} kits {'changed' if mode == 'fix' else 'need cleanup'}")
    sys.exit(1 if (mode == "check" and tot) else 0)
