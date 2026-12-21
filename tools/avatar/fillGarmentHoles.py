#!/usr/bin/env python3
"""Close torn holes inside wardrobe garment fills (the underwear shows through them as pale patches).

Only the named outfits, only small enclosed holes (< MAX_AREA px) that do not touch the neckline rows, filled by
cv2 inpainting from the surrounding fabric. Open necklines and arm gaps are not enclosed, so they stay open.
Usage: fillGarmentHoles.py check|fix
"""
import os, sys, glob
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

W = os.path.join(os.path.dirname(__file__), "../../public/avatars/wardrobe")
OUTFITS = ["emsuniform", "emscrop", "emsclassb", "patrolq", "doctor", "doctorq", "doctorq__inner", "nurse", "rave", "lifeguard"]
MAX_AREA = 1500; MIN_AREA = 20; NECK_Y = 330


CLOSE = {"emsuniform": 9, "doctor": 9, "doctorq": 9, "patrolq": 7}   # also bridge notches that are open to the edge


def holes(a0, close=0):
    """Pixels to add to alpha mask a0: enclosed small holes, plus (close > 0) notches bridged by a morphological closing."""
    a = a0
    add = np.zeros_like(a0)
    if close:   # torn notches along the chest and sides are not enclosed, so close them first
        st = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * close + 1, 2 * close + 1))
        c = cv2.morphologyEx(a0.astype(np.uint8), cv2.MORPH_CLOSE, st).astype(bool)
        c[:NECK_Y] = a0[:NECK_Y]
        lab, k = ndi.label(c & ~a0)
        for i in range(1, k + 1):
            m = lab == i
            if m.sum() < MAX_AREA: add |= m
        a = a0 | add
    h = ndi.binary_fill_holes(a) & ~a
    lab, k = ndi.label(h)
    for i, o in enumerate(ndi.find_objects(lab), 1):
        m = lab == i; s = int(m.sum())
        if MIN_AREA <= s < MAX_AREA and o[0].start >= NECK_Y: add |= m
    return add


def run(fix):
    n = 0
    for o in OUTFITS:
        for f in sorted(glob.glob(f"{W}/{o}/*_fill.webp")):
            if os.path.basename(f).startswith(("bottom",)): continue
            arr = np.array(Image.open(f).convert("RGBA"))
            h = holes(arr[:, :, 3] > 40, CLOSE.get(o, 0))
            if not h.any(): continue
            n += 1
            if fix:
                grow = ndi.binary_dilation(h, iterations=2) & (arr[:, :, 3] > 40) | h
                rgb = cv2.inpaint(np.ascontiguousarray(arr[:, :, :3]), (grow).astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA)
                arr[grow, :3] = rgb[grow]; arr[h, 3] = 255
                Image.fromarray(arr).save(f, "WEBP", lossless=True, exact=True)
    return n


if __name__ == "__main__":
    n = run(sys.argv[1] == "fix")
    print(f"{sys.argv[1]}: {n} fill layers {'closed' if sys.argv[1] == 'fix' else 'have torn holes'}")
    sys.exit(1 if sys.argv[1] == "check" and n else 0)
