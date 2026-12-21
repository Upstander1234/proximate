#!/usr/bin/env python3
"""Erase the fake fill in the gap between the right arm and the torso.

composeKit's hole filling painted the background gap between the hanging right arm and the
waist (about x 295-361, y 445-580) with each outfit's own colors, giving a star-shaped
radial gradient (crop, flannel, jogging), a gray shadow (chefedit) or a dark wedge (blazer).
The gap is background in the source pose, so those pixels are made transparent. Only pixels
that lie outside the naked-body silhouette (the underwear kit) are touched, and only in the
named outfits, whose arm pose leaves that gap open.
Usage: eraseArmGap.py check|fix
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

K = os.path.join(os.path.dirname(__file__), "../../public/avatars/kit")
OUTFITS = ["chefedit", "crop", "flannel", "jogging", "police_long", "polkadress"]
BOX = (slice(445, 581), slice(295, 362))
WIDE = {"polkadress": slice(295, 392)}  # its fill spilled further right (cyan rays out to x 379)
SKIP = {"hair", "ink", "eyes", "glasses"}


def body(d):
    m = None
    for f in os.listdir(os.path.join(K, d)):
        if f.endswith(".webp") and f[:-5] not in SKIP:
            a = np.array(Image.open(os.path.join(K, d, f)).convert("RGBA"))[:, :, 3] > 40
            m = a if m is None else m | a
    return m


def run(fix):
    base = ndi.binary_dilation(body("kit_halfup_underwear_g"), iterations=5)
    n = 0
    for d in sorted(os.listdir(K)):
        if not d.startswith("kit_") or d[4:].rsplit("_", 1)[0].split("_", 1)[1] not in OUTFITS:
            continue
        for f in os.listdir(os.path.join(K, d)):
            if not f.endswith(".webp") or f[:-5] in SKIP | {"skin"}:
                continue
            p = os.path.join(K, d, f)
            arr = np.array(Image.open(p).convert("RGBA"))
            wedge = np.zeros(arr.shape[:2], bool)
            box = (BOX[0], WIDE.get(d[4:].rsplit("_", 1)[0].split("_", 1)[1], BOX[1]))
            wedge[box] = (arr[box][:, :, 3] > 0) & ~base[box]
            if wedge.sum():
                n += 1
                if fix:
                    arr[wedge] = 0
                    Image.fromarray(arr).save(p, "WEBP", lossless=True, exact=True)
    return n


if __name__ == "__main__":
    n = run(sys.argv[1] == "fix")
    print(f"{sys.argv[1]}: {n} layers {'erased' if sys.argv[1] == 'fix' else 'carry the fake gap fill'}")
    sys.exit(1 if sys.argv[1] == "check" and n else 0)
