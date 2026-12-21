#!/usr/bin/env python3
"""Per-garment body masks for the wardrobe renderer (replaces the horizontal `band` rows, which hid the chest through a
V-neck and the legs under a hem).

The kit body must be hidden where it would stick out BESIDE a garment drawn on a slimmer pose (a thigh next to jeans) but
must show through the garment's own openings (a V-neckline, a cut-out) and wherever the garment draws nothing (legs below a
hem). For each item in `band` this writes <outfit>/bandmask_<slot>.webp: alpha 255 where the body is VISIBLE, 0 where it is
hidden. Hidden = rows the garment occupies (its first to last opaque row inside the band) and columns outside the
garment's horizontal span in that row; plus, for a bottom, the torso rows above the hips (the worn top covers them).
  makeBandMasks.py   writes the masks and sets "bandMask" on each banded item of index.json"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
here = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(here, "../../public/avatars/wardrobe/")
HIPS = 600; PAD = 9; CROTCH = 720; TAPER_MIN = 0; TAPER_ROWS = 30
ix = json.load(open(W + "index.json")); n = 0
body = np.array(Image.open(W + ix["body"]).convert("RGBA"))[..., 3] > 40
H, Wd = body.shape
for it in ix["items"]:
    b = it.get("band")
    if not b: continue
    G = np.zeros((H, Wd), bool)
    for l in it["layers"]:
        if l.get("bind") == "skin": continue      # the garment's own skin pieces (arms, leg fragments) are not coverage
        G |= np.array(Image.open(W + l["file"]).convert("RGBA"))[..., 3] > 40
    lab, k = ndi.label(G)
    if k:
        sizes = ndi.sum(G, lab, range(1, k + 1)); G = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 150])   # no specks
    hidden = np.zeros((H, Wd), bool)
    # only rows the garment really occupies (>= 30% of the body's width there): garments whose own legs are fragments
    # (lifeguard shorts) must not hide the body's legs between the fragments
    bodyw = body.sum(axis=1)
    ok = (G.sum(axis=1) >= 0.3 * np.maximum(bodyw, 1)) & (bodyw > 30)
    lab_r, nr = ndi.label(ok[:H])                           # drop short runs: a stray row or two of artwork must not
    for i in range(1, nr + 1):                              # hide the body across the whole width (black bars in the legs)
        if (lab_r == i).sum() < 25: ok[lab_r == i] = False
    rows = np.array([y for y in range(b[0], min(b[1], H)) if ok[y]])
    if len(rows):
        for y in rows:
            xs = np.where(G[y])[0]
            if len(xs) < 4: continue
            row = np.ones(Wd, bool)
            if y < CROTCH: row[max(0, xs.min() - PAD): xs.max() + PAD + 1] = False   # outside the span = hidden; inside it the
            # body shows through openings (V-neck). Below the crotch the gap between two trouser legs lies inside the span but
            # must stay hidden, so whole rows are hidden there.
            hidden[y] = row
    if it["slot"] != "dress" and b[0] < HIPS:
        hidden[b[0]:min(b[1], HIPS)] = True          # torso under the worn top
    if it["slot"] != "dress":
        # taper: the hip skin beside the garment used to be cut by a straight row (a black rectangle between a cropped top and
        # the waistband). Let the body show out to a margin from the garment that shrinks from "everything" at the band's top
        # row to TAPER_MIN px over TAPER_ROWS rows, so the torso narrows into the waistband instead of ending in a flat edge.
        dist = ndi.distance_transform_edt(~G)
        yy = np.arange(H)[:, None].astype(float)
        D = TAPER_MIN + np.maximum(0.0, (b[0] + TAPER_ROWS - yy)) * (400.0 / TAPER_ROWS)
        hidden &= ~(body & (dist <= D) & (yy >= b[0]))
    out = np.zeros((H, Wd, 4), np.uint8); out[..., :3] = 255; out[..., 3] = np.where(hidden, 0, 255)
    d = it["layers"][0]["file"].split("/")[0]; name = f"{d}/bandmask_{it['slot']}.webp"
    Image.fromarray(out).save(W + name, lossless=True, quality=100, method=6)
    it["bandMask"] = name; n += 1
json.dump(ix, open(W + "index.json", "w"), indent=1)
print(n, "band masks written")
