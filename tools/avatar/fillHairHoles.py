#!/usr/bin/env python3
"""Close small enclosed holes in the kit hair layers.
The old body had no scalp under the hair, so pinholes in the hair art showed the dark page behind them and went unnoticed. The
blank base has a skin-coloured head under the hair, and the same pinholes now show as orange flecks. Each enclosed hole smaller
than MAX_AREA is filled by inpainting from the surrounding hair. Open gaps between strands are not enclosed and stay open.
Usage: fillHairHoles.py check|fix"""
import os, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/avatars/kit")
MAX_AREA = 500; MIN_AREA = 1
def holes(alpha):
    a = alpha > 40
    h = ndi.binary_fill_holes(a) & ~a
    lab, k = ndi.label(h)
    if not k: return h & False
    sz = ndi.sum(h, lab, range(1, k + 1))
    return np.isin(lab, [i + 1 for i, s in enumerate(sz) if MIN_AREA <= s < MAX_AREA])
n = 0; px = 0
for d in sorted(os.listdir(K)):
    f = os.path.join(K, d, "hair.webp")
    if not d.startswith("kit_") or not os.path.exists(f) or os.path.getsize(f) == 0: continue
    arr = np.array(Image.open(f).convert("RGBA")); h = holes(arr[:, :, 3])
    if not h.any(): continue
    n += 1; px += int(h.sum())
    if sys.argv[1] == "fix":
        grow = ndi.binary_dilation(h, iterations=1)
        rgb = cv2.inpaint(np.ascontiguousarray(arr[:, :, :3]), (grow * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
        arr[grow, :3] = rgb[grow]; arr[h, 3] = 255
        Image.fromarray(arr).save(f, "WEBP", lossless=True, exact=True)
print(f"{sys.argv[1]}: {n} hair layers, {px} hole px {'filled' if sys.argv[1] == 'fix' else 'to fill'}")
sys.exit(1 if sys.argv[1] == "check" and n else 0)
