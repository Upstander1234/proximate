#!/usr/bin/env python3
"""Fill holes inside kit garments. Some outfit cut-outs (pajamas, flannel shirts...) lost patches of the garment: enclosed
transparent holes surrounded by the garment's own pixels, which show the scene through the clothes. A hole is filled when at
least 40% of the ring around it touches a garment layer (top or bottom): the layer that surrounds it most (cloth or skin) is
inpainted there. Gaps between an
arm and the body (ringed by skin) are left alone.
  fillKitHoles.py check|fix [kit dir ...]   (default: every kit in public/avatars/kit)"""
import json, os, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
here = os.path.dirname(os.path.abspath(__file__)); K = os.path.join(here, "../../public/avatars/kit/")
MAX_HOLE = 9000; MIN_HOLE = 6; GARMENT_MIN = 0.4

def process(kit, fix):
    d = K + kit + "/"; m = json.load(open(d + "manifest.json"))
    layers = {l["name"]: np.array(Image.open(d + l["file"]).convert("RGBA")) for l in m["layers"]}
    U = np.zeros(next(iter(layers.values())).shape[:2], bool)
    for a in layers.values(): U |= a[..., 3] > 40
    holes = ndi.binary_fill_holes(U) & ~U
    lab, n = ndi.label(holes); filled = 0; changed = set()
    for i, sl in enumerate(ndi.find_objects(lab)):
        H = lab == i + 1; area = int(H.sum())
        if area < MIN_HOLE or area > MAX_HOLE: continue
        ring = ndi.binary_dilation(H, iterations=2) & ~H
        fr = {name: ((layers[name][..., 3] > 40) & ring).sum() / max(1, ring.sum()) for name in ("top", "bottom", "skin") if name in layers}
        garment = max(fr.get("top", 0), fr.get("bottom", 0))
        if garment < GARMENT_MIN: continue          # not a hole in clothing (an arm/body gap is ringed by skin alone)
        best = max(fr.items(), key=lambda kv: kv[1])   # inpaint into whichever layer surrounds it most (the chest opening of a
        # V-neck top is ringed by skin and cloth: it becomes skin)
        filled += area
        if fix:
            a = layers[best[0]]; Hd = ndi.binary_dilation(H, iterations=1)
            rgb = cv2.inpaint(np.ascontiguousarray(a[..., :3]), (Hd * 255).astype(np.uint8), 5, cv2.INPAINT_TELEA)
            a[Hd, :3] = rgb[Hd]; a[Hd, 3] = 255; changed.add(best[0])
    if fix:
        for name in changed:
            f = [l for l in m["layers"] if l["name"] == name][0]["file"]
            Image.fromarray(layers[name]).save(d + f, lossless=True, quality=100, method=6)
    return filled

if __name__ == "__main__":
    mode = sys.argv[1]; kits = sys.argv[2:] or sorted(x for x in os.listdir(K) if x.startswith("kit_"))
    tot = 0; bad = 0
    for k in kits:
        f = process(k, mode == "fix")
        if f: bad += 1; tot += f
    print(f"{bad} kits with holes inside garments ({tot} px)")
    sys.exit(1 if (bad and mode == "check") else 0)
