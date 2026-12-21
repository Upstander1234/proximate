#!/usr/bin/env python3
"""Remove debris from wardrobe layers. Outer-layer items were cut out as "outfit minus what is underneath", which left
loose fragments (red flecks on jeans under the lifeguard jacket, black blotches on the parka). Only layers of top/bottom/
dress/outer items are touched (accessories are legitimately small pieces).
  - every layer except line art: connected pieces smaller than DUST px go
  - outer fill/line/trim layers: pieces that start below HEM_Y and are smaller than FRAG px go (lower-body leftovers)
  cleanWardrobe.py check|fix"""
import json, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
here = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(here, "../../public/avatars/wardrobe/")
DUST = 120; FRAG = 4500; HEM_Y = 640

def clean(a, slot, name, bind):
    alpha = a[..., 3] > 20
    lab, n = ndi.label(alpha)
    if n == 0: return a, 0
    sizes = ndi.sum(alpha, lab, range(1, n + 1)); objs = ndi.find_objects(lab)
    kill = np.zeros(n + 1, bool)
    for i, sl in enumerate(objs):
        s = sizes[i]
        if (s < DUST and name != "line") or (slot == "outer" and bind != "skin" and sl[0].start >= HEM_Y and s < FRAG and s < sizes.max() * 0.5):
            kill[i + 1] = True
    m = kill[lab]
    if m.any(): a = a.copy(); a[m] = 0
    return a, int(m.sum())

def main(mode):
    ix = json.load(open(W + "index.json")); dirty = 0; seen = set()
    for it in ix["items"]:
        if it["slot"] not in ("top", "bottom", "dress", "outer"): continue
        for l in it["layers"]:
            if l["file"] in seen: continue
            seen.add(l["file"])
            a = np.array(Image.open(W + l["file"]).convert("RGBA"))
            b, px = clean(a, it["slot"], l["name"], l.get("bind"))
            if px:
                dirty += 1
                if mode == "fix": Image.fromarray(b).save(W + l["file"], lossless=True, quality=100, method=6)
    print(dirty, "layers with debris")
    return 1 if (dirty and mode == "check") else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "check"))
