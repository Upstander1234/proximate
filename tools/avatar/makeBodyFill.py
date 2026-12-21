#!/usr/bin/env python3
"""Build public/avatars/wardrobe/body_fill.webp: a flat skin-colored fill for every body pixel (inside body_mask.webp) that
neither the kit skin nor the underwear item's skin covers. The kit's skin lacks the chest and parts of the belly (its own
underwear top sat there), so any garment with an open neckline (V-necks, square necks, halters, straps) showed a black hole
at the chest. Drawn right after the kit skin, tinted with the same skin ramp, under every garment.
  makeBodyFill.py        write the file and set "bodyFill" in index.json"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
here = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(here, "../../public/avatars/wardrobe/")
K = os.path.join(here, "../../public/avatars/kit/kit_halfup_underwear_g/")
def A(p): return np.array(Image.open(p).convert("RGBA"))
body = A(W + "body_mask.webp")[..., 3] > 40
kit = A(K + "skin.webp"); uws = A(W + "underwear/underwear_skin.webp")[..., 3] > 40
covered = (kit[..., 3] > 40) | uws
hole = body & ~covered
hole[:302] = False
# above row ~300 the mask is a solid block, so the kit's own underwear top (bra) shows where its skin is missing
kt = A(K + "top.webp")[..., 3] > 40
hole |= ndi.binary_dilation(kt, iterations=3) & ~covered
# where the kit skin exists but body_mask is transparent (the mask hides the arms) and the pixel sits under the kit's own
# top, i.e. the neckline / upper chest, the fill must replace what the mask removed
hole |= (kit[..., 3] > 40) & ~body & ndi.binary_dilation(kt, iterations=4)
hole[:230] = False; hole[760:] = False       # the mask is a solid block above row ~300 (head, shoulders); chest down to the upper thigh only
hole = ndi.binary_dilation(hole, iterations=1) & body
reg = kit[300:420][kit[300:420][..., 3] > 200][:, :3]
col = np.median(reg, axis=0).astype(np.uint8)
out = np.zeros((*hole.shape, 4), np.uint8); out[hole] = (*col, 255)
Image.fromarray(out).save(W + "body_fill.webp", lossless=True, quality=100, method=6)
ix = json.load(open(W + "index.json")); ix["bodyFill"] = "body_fill.webp"; json.dump(ix, open(W + "index.json", "w"), indent=1)
print("hole px", int(hole.sum()), "color", col.tolist())
