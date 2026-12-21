#!/usr/bin/env python3
"""Rebuild the wardrobe's base body (underwear item) from the clean kit underwear art.

The old split put the whole torso, belly and thighs into `underwear_fill` (the slot-tinted beige garment), so with any
skin tone other than the default the belly, chest and thighs showed as pale patches, and the bra was half skin-colored.
Here the garment is found properly and the rest is skin:
  underwear_fill : only the bra and briefs (lightness separates them: garment L ~ 75-82, skin L ~ 86-91 in CIELAB)
  underwear_skin : the whole body, real pixels, scaled to the tone the garments' own arm pieces use so torso and arms match
  body_fill.webp : emptied (the full-body skin layer makes the flat torso patch unnecessary)
Usage: rebuildUnderwearBase.py [fix]   (no argument: write nothing, print what would change)
"""
import os, sys
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
KIT = os.path.join(ROOT, "public/avatars/kit/kit_halfup_underwear_g/")
W = os.path.join(ROOT, "public/avatars/wardrobe/")
GARMENT_L = 84.5                    # CIELAB L below this inside the bra/brief rows is garment
BRA_ROWS = (296, 512); BRIEF_ROWS = (612, 742)
ARM_TONE = np.array([230.0, 187.0, 166.0])   # median of the wardrobe tops' own skin pieces (croptee, loosetee, breton, hoodie)


def compose():
    base = Image.new("RGBA", (479, 1024), (0, 0, 0, 0))
    for n in ["skin", "top", "fixed"]:
        f = KIT + n + ".webp"
        if os.path.exists(f): base.alpha_composite(Image.open(f).convert("RGBA"))
    return np.array(base)


def garment_mask(a):
    body = a[:, :, 3] > 40
    L = cv2.GaussianBlur(cv2.cvtColor(a[:, :, :3], cv2.COLOR_RGB2LAB)[:, :, 0].astype(float) * 100 / 255, (0, 0), 1.5)
    g = (L < GARMENT_L) & body
    rows = np.zeros_like(g); rows[BRA_ROWS[0]:BRA_ROWS[1]] = True; rows[BRIEF_ROWS[0]:BRIEF_ROWS[1]] = True
    g &= rows
    g = ndi.binary_closing(g, iterations=3); g = ndi.binary_opening(g, iterations=3); g = ndi.binary_fill_holes(g)
    lab, k = ndi.label(g)
    sz = ndi.sum(g, lab, range(1, k + 1))
    return np.isin(lab, [i + 1 for i, s in enumerate(sz) if s > 2500]), body


def build():
    a = compose(); g, body = garment_mask(a)
    skin_med = np.median(a[body & ~ndi.binary_dilation(g, iterations=4)][:, :3], 0)
    k = ARM_TONE / skin_med
    fill = np.zeros_like(a); fill[g] = a[g]; fill[g, 3] = 255
    skin = a.copy(); skin[:, :, :3] = np.clip(a[:, :, :3] * k, 0, 255).round().astype(np.uint8); skin[:, :, 3] = np.where(body, 255, 0)
    # the hanging arm hides the right waist and hip in the kit art; the wardrobe clips that arm away under any top, which left a
    # hole between a cropped top and the waistband. Complete the torso behind it: from the waist edge down to the brief's hip edge.
    tone = (np.median(skin[body & ~g][:, :3], 0)).astype(np.uint8)
    xs = np.where(g[BRIEF_ROWS[0] + 4])[0]; r_top = int(xs.max()) if len(xs) else 300
    for y in range(566, 740):
        if y < BRIEF_ROWS[0]: R = int(round(314 + (r_top - 314) * (y - 560) / max(1, BRIEF_ROWS[0] + 4 - 560)))
        else:
            xr = np.where(g[y])[0]; R = int(xr.max()) if len(xr) else int(R)
        seg = skin[y, 162:R + 1]; miss = seg[:, 3] == 0
        seg[miss, :3] = tone; seg[miss, 3] = 255
    return fill, skin, g, skin_med


if __name__ == "__main__":
    fill, skin, g, med = build()
    print(f"garment px {int(g.sum())}, skin median {med}, scale to arm tone")
    if len(sys.argv) > 1 and sys.argv[1] == "fix":
        for arr, f in [(fill, "underwear/underwear_fill.webp"), (skin, "underwear/underwear_skin.webp")]:
            Image.fromarray(arr).save(W + f, "WEBP", lossless=True, exact=True)
        e = np.zeros((1024, 479, 4), np.uint8)
        Image.fromarray(e).save(W + "body_fill.webp", "WEBP", lossless=True, exact=True)
        print("written")
