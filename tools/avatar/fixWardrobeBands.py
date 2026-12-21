#!/usr/bin/env python3
"""Wardrobe `band` repair. The renderer hides the kit body between a worn bottom's/dress's band[0] and band[1] (the
garment brings its own legs). Where a garment draws nothing in the lower part of that band (shorts, skirts, short dresses
whose own legs stop above band[1]), the body's legs were hidden and nothing replaced them: black voids under the hem.
`bandRows` (rows of the band where the garment covers >= 60% of the body's width) is added to each banded item; the
renderer hides the body only there, so the kit's own legs show wherever the garment draws none.
  fixWardrobeBands.py check   report items whose band reaches past their own artwork (exit 1 if any)
  fixWardrobeBands.py fix     rewrite public/avatars/wardrobe/index.json"""
import json, sys, os
import numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(here, "../../public/avatars/wardrobe/")
MIN_PX = 40; SLACK = 12

def coverage_rows(it, bodyw, cover=None):
    """rows (as [a, b] intervals) where the item's own artwork covers >= COVER of the body's width"""
    cnt = None
    for l in it["layers"]:
        a = (np.array(Image.open(W + l["file"]).convert("RGBA"))[..., 3] > 40).sum(axis=1)
        cnt = a if cnt is None else cnt + a
    ok = (cnt >= (COVER if cover is None else cover) * np.maximum(bodyw, 1)) & (bodyw > 30)
    iv = []; y = 0; n = len(ok)
    while y < n:
        if ok[y]:
            y0 = y
            while y < n and ok[y]: y += 1
            iv.append([y0, y])
        else: y += 1
    merged = []
    for a_, b_ in iv:
        if merged and a_ - merged[-1][1] < 24: merged[-1][1] = b_
        else: merged.append([a_, b_])
    return [m for m in merged if m[1] - m[0] >= 15]

COVER = 0.3
HIPS = 600   # above this the band hides the body torso under the worn top regardless of the garment

def main(mode):
    ix = json.load(open(W + "index.json")); bad = []
    bodyw = (np.array(Image.open(W + ix["body"]).convert("RGBA"))[..., 3] > 40).sum(axis=1)
    for it in ix["items"]:
        b = it.get("band")
        if not b: continue
        # a dress brings the whole torso, neckline included: the body is hidden only where the dress covers it (above the
        # neckline the kit's chest shows; hiding it left a black hole at the neck of every square-neck dress)
        lo = b[0] if it["slot"] == "dress" else max(b[0], HIPS)
        cov = coverage_rows(it, bodyw, 0.9 if it["slot"] == "dress" else None)   # straps and sleeves are not coverage
        iv = [[max(lo, y0), min(b[1], y1)] for y0, y1 in cov if min(b[1], y1) > max(lo, y0)]
        rows = ([[b[0], min(b[1], HIPS)]] if (b[0] < HIPS and it["slot"] != "dress") else []) + iv
        hid = sum(y1 - y0 for y0, y1 in rows)
        void = (b[1] - b[0]) - hid          # rows of the band where the body is hidden but the garment covers < COVER of it
        if (void > 40 and mode == "check" and "bandRows" not in it) or (void > 40 and mode == "fix"):
            bad.append((it["id"], list(b), void))
        if mode == "fix": it["bandRows"] = rows or [list(b)]
    for x in bad: print("hidden body rows with little garment cover:", *x)
    print(len(bad), "items")
    if mode == "fix": json.dump(ix, open(W + "index.json", "w"), indent=1)
    return 1 if (bad and mode == "check") else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "check"))
