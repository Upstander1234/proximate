#!/usr/bin/env python3
"""Put back garment pixels the wardrobe export lost.

splitparts/exportwardrobe sometimes loses large parts of a garment (the printed scrubs had a shirt of about 400 px left; an
EMS polo missed its chest and left side). The complete garment is still in derived/medic_bun_x_<key>/top.webp (same
registration). For each listed outfit this adds the derived `top` pixels that the wardrobe fill lacks, except where the
garment's own skin pieces (arms) are, with the derived pixel colors.
Usage: restoreFromDerived.py check|fix
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
W = ROOT + "/public/avatars/wardrobe/"; D = ROOT + "/tools/avatar/derived/medic_bun_x_"
OUTFITS = ["scrubs", "scrubsprint", "scrubsteal", "scrubshijab", "emsuniform", "emscrop", "emsclassb", "patrolq", "doctor", "nurse", "lifeguard"]
MIN_NEW = 300   # ignore trivial differences
PANTS_TOP = 600  # the printed scrubs trousers start under the shirt hem


def load(f): return np.array(Image.open(f).convert("RGBA"))


def split_scrubsprint(fix):
    """The parser put the printed scrubs' shirt into the `bottom` layer (shirt and trousers in one piece, 145k px). Cut it at the
    plain scrubs' hem row (same pose and cut) into the shirt (top_fill) and the trousers (bottom_fill)."""
    der = load(f"{D}scrubsprint/bottom.webp"); ref = load(f"{D}scrubs/top.webp")
    hem = int(np.where((ref[:, :, 3] > 40).any(axis=1))[0].max())
    shirt = der.copy(); shirt[hem + 1:] = 0
    pants = der.copy(); pants[:PANTS_TOP] = 0
    skin = load(f"{W}scrubsprint/top_skin.webp")[:, :, 3] > 40
    shirt[ndi.binary_dilation(skin, iterations=2)] = 0
    cur = load(f"{W}scrubsprint/top_fill.webp")
    changed = (shirt[:, :, 3] > 40).sum() > (cur[:, :, 3] > 40).sum() * 2
    if fix and changed:
        Image.fromarray(shirt).save(f"{W}scrubsprint/top_fill.webp", "WEBP", lossless=True, exact=True)
        Image.fromarray(pants).save(f"{W}scrubsprint/bottom_fill.webp", "WEBP", lossless=True, exact=True)
        print(f"  scrubsprint: shirt {int((shirt[:, :, 3] > 40).sum())} px split off at row {hem}")
    return changed


def run(fix):
    n = int(split_scrubsprint(fix))
    for o in OUTFITS:
        ff, sf, df = f"{W}{o}/top_fill.webp", f"{W}{o}/top_skin.webp", f"{D}{o}/top.webp"
        if not (os.path.exists(ff) and os.path.exists(df)): continue
        fill, der = load(ff), load(df)
        skin = load(sf)[:, :, 3] > 40 if os.path.exists(sf) else np.zeros(fill.shape[:2], bool)
        have = fill[:, :, 3] > 40
        add = (der[:, :, 3] > 40) & ~have & ~ndi.binary_dilation(skin, iterations=2)
        add[:285] = False
        add = ndi.binary_opening(add, iterations=1)
        if add.sum() < MIN_NEW: continue
        n += 1
        print(f"  {o}: +{int(add.sum())} px")
        if fix:
            fill[add] = der[add]; fill[add, 3] = 255
            Image.fromarray(fill).save(ff, "WEBP", lossless=True, exact=True)
    return n


if __name__ == "__main__":
    n = run(sys.argv[1] == "fix")
    print(f"{sys.argv[1]}: {n} outfits {'restored' if sys.argv[1] == 'fix' else 'are missing garment pixels'}")
    sys.exit(1 if sys.argv[1] == "check" and n else 0)
