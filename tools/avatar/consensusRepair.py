#!/usr/bin/env python3
"""Repair body layers of the composed kits by voting across hairstyles.

All kits of one outfit share one registered body (composeKit.mjs builds them from the same
outfit source), so below the head the body layers of any two hairstyles agree except where
a hairstyle covers the body or the compositing smeared pixels. For each variant V, a pixel is
  EXTRA   if V has it and at most 20% of the voters do  -> removed
  MISSING if V lacks it and at least 80% of the voters do -> filled with the voters' mean color
where a voter is a sibling variant whose own hair does not cover that pixel (need >= 4).
(Two variants can share the same defect, so unanimity would let them vouch for each other.)
Pixels under V's own hair are left alone. Idempotent. Head (y < HEAD_Y) is never touched.
Usage: consensusRepair.py check|fix [--min N] [outfit ...]
"""
import sys, os, collections
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

K = os.path.join(os.path.dirname(__file__), "../../public/avatars/kit")
HEAD_Y = 260
NOT_BODY = {"hair", "ink", "eyes", "glasses"}  # every other layer is body or clothing (top, bottom, shirt, pants, dress, fixed, skin)


def load(d, n):
    f = os.path.join(K, d, n + ".webp")
    return np.array(Image.open(f).convert("RGBA")) if os.path.exists(f) and os.path.getsize(f) else None


def groups():
    g = collections.defaultdict(list)
    for d in sorted(os.listdir(K)):
        if not d.startswith("kit_"):
            continue
        parts = d[4:].rsplit("_", 1)[0].split("_", 1)  # hair, outfit
        g[(parts[1], d[-1])].append(d)  # same outfit and same glasses flag
    return g


def repair_group(ids, fix, min_px):
    out = []
    hair = np.array([ndi.binary_dilation(load(i, "hair")[:, :, 3] > 40, iterations=3) for i in ids])
    names = sorted(f[:-5] for f in os.listdir(os.path.join(K, ids[0])) if f.endswith(".webp") and f[:-5] not in NOT_BODY)
    for n in names:
        A = [load(i, n) for i in ids]
        if any(a is None for a in A):
            continue
        P = np.array([a[:, :, 3] > 40 for a in A])
        for v, vid in enumerate(ids):
            vot = [w for w in range(len(ids)) if w != v]
            nv = (~hair[vot]).sum(0)
            pres = (P[vot] & ~hair[vot]).sum(0)
            extra = P[v] & (nv >= 4) & (pres * 5 <= nv) & ~hair[v]
            miss = ~P[v] & ~hair[v] & (nv >= 4) & (pres * 5 >= nv * 4)
            extra[:HEAD_Y] = False
            miss[:HEAD_Y] = False
            e, m = int(extra.sum()), int(miss.sum())
            if e + m < min_px:
                continue
            out.append((vid, n, e, m))
            if fix:
                arr = A[v]
                arr[extra] = 0
                if m:
                    ys, xs = np.where(miss)
                    cols = np.zeros((len(ys), 4), float)
                    cnt = np.zeros(len(ys))
                    for w in vot:
                        ok = P[w][ys, xs] & ~hair[w][ys, xs]
                        cols[ok] += A[w][ys, xs][ok].astype(float)
                        cnt += ok
                    arr[ys, xs] = (cols / cnt[:, None]).round().astype(np.uint8)
                    arr[ys, xs, 3] = 255
                Image.fromarray(arr).save(os.path.join(K, vid, n + ".webp"), "WEBP", lossless=True, exact=True)
    return out


if __name__ == "__main__":
    mode = sys.argv[1]
    args = sys.argv[2:]
    min_px = 1
    if "--min" in args:
        i = args.index("--min"); min_px = int(args[i + 1]); del args[i:i + 2]
    tot = 0
    for (outfit, flag), ids in sorted(groups().items()):
        if args and outfit not in args or len(ids) < 4:
            continue
        for r in repair_group(ids, mode == "fix", min_px):
            tot += 1
            if "-v" in sys.argv or tot < 60: print(r)
    print(f"{mode}: {tot} layer repairs")
    sys.exit(1 if (mode == "check" and tot) else 0)
