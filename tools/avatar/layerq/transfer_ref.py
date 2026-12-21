#!/usr/bin/env python3
"""Put a reference image's garment onto the locked base with no generative model. The garment's pixels are warped into a template's
outline, so the reference supplies the surface (colour, print, collar, folds) and the template supplies the shape. Outside the
template alpha the output is the base, byte for byte.
  transfer_ref.py OUT_DIR TEMPLATE=REF_IMAGE [TEMPLATE=REF_IMAGE ...]     layers, sheet.png, and the zero-drift checks"""
import os, sys, numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, HERE + "/../transfer")
import templates as T
from parse import LABELS
from parse2 import parse2

CLASSES = {"tee": ["upper", "dress"], "tank": ["upper", "dress"], "longsleeve": ["upper", "dress"],
           "pants": ["pants", "belt"], "shorts": ["pants", "belt"], "skirt": ["skirt", "dress", "belt"]}

def garment(ref, template):
    """(rgb, mask) of the reference garment. The mask keeps every part at least a tenth the size of the largest."""
    im = Image.open(ref).convert("RGBA"); flat = Image.new("RGB", im.size, (236, 236, 236)); flat.paste(im, mask=im.split()[3])
    lab, _ = parse2(flat)
    m = np.isin(lab, [LABELS.index(c) for c in CLASSES[template]]).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
    if n < 2 or st[1:, 4].max() < 1500:
        raise SystemExit(f"{ref}: no {template} garment found")
    m = np.isin(cc, [i for i in range(1, n) if st[i, 4] >= 0.1 * st[1:, 4].max()]).astype(np.uint8)
    return np.asarray(flat), m

def runs(row):
    """[start, end) of each run of set pixels."""
    d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    return list(zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]))

def columns(mask, torso_only):
    """Per row, the x positions that belong to the garment, in order. Gaps (between legs, behind a hand) are simply skipped.
    torso_only drops runs more than 12 px away from the run nearest the garment's middle: a bent arm's sleeve is not torso."""
    mid = np.median(np.nonzero(mask)[1]); out = {}
    for y in range(mask.shape[0]):
        r = [(a, b) for a, b in runs(mask[y]) if b - a >= 3]
        if not r:
            continue
        if torso_only:
            c = min(range(len(r)), key=lambda i: max(r[i][0] - mid, mid - r[i][1], 0)); lo = hi = c
            while lo > 0 and r[lo][0] - r[lo - 1][1] <= 12: lo -= 1
            while hi < len(r) - 1 and r[hi + 1][0] - r[hi][1] <= 12: hi += 1
            r = r[lo:hi + 1]
        xs = np.concatenate([np.arange(a, b) for a, b in r])
        if len(xs) >= 6:
            out[y] = xs
    return out

def crotch(mask):
    """First row below the waist where the two legs separate."""
    ys = np.nonzero(mask.any(1))[0]; top, bot = ys.min(), ys.max()
    for y in range(int(top + 0.08 * (bot - top)), bot - 12):
        if all(len([1 for a, b in runs(mask[k]) if b - a >= 8]) >= 2 for k in range(y, y + 12)):
            return y
    return None

def transfer(template, ref):
    """RGBA layer on the base canvas."""
    cv2.setRNGSeed(0)                                                        # the parser refinement clusters colours
    src, m = garment(ref, template)
    inner = cv2.erode(m, np.ones((5, 5), np.uint8))                          # stay off the reference's own outline
    filled = cv2.inpaint(src, 1 - inner, 4, cv2.INPAINT_TELEA)
    alpha = T.geometry(template)[0]
    tgt = columns((alpha > 0.02).astype(np.uint8), False)
    cols = columns(inner, template in ("tee", "tank", "longsleeve"))
    have = np.array(sorted(cols)); st, sb = have.min(), have.max()
    tt, tb = min(tgt), max(tgt)
    cr = crotch(m) if template == "pants" else None
    mx = np.zeros((T.H, T.W), np.float32); my = np.zeros((T.H, T.W), np.float32)
    top = template in ("tee", "tank", "longsleeve")
    if top:   # tops: two smooth side edges, so stripes and prints stay straight from row to row (the inside is inpainted)
        ys = np.arange(st, sb + 1); win = min(21, len(ys) // 2 * 2 - 1)
        side = lambda i: np.median(np.lib.stride_tricks.sliding_window_view(np.pad(np.interp(ys, have, [cols[h][i] for h in have]), win // 2, mode="edge"), win), axis=1)
        left, right = side(0), side(-1)
    xs = np.arange(T.W, dtype=np.float32)
    for y in range(T.H):
        k = int(np.clip(y, tt, tb))
        if cr:                                                               # long pants: waist to waist, crotch to crotch, same scale below
            sy = st + (k - 645) / (758 - 645) * (cr - st)
        else:
            sy = st + (k - tt) / max(1, tb - tt) * (sb - st)
        sy = float(np.clip(sy, st, sb))
        row = cols[have[np.abs(have - sy).argmin()]]
        span = tgt.get(k, tgt[min(tgt, key=lambda q: abs(q - k))])
        u = np.clip((xs - span[0]) / max(1.0, span[-1] - span[0]), 0, 1)
        mx[y] = left[int(round(sy)) - st] + u * (right[int(round(sy)) - st] - left[int(round(sy)) - st]) if top else np.interp(u, np.linspace(0, 1, len(row)), row)
        my[y] = sy
    if not top:
        mx = cv2.GaussianBlur(mx, (1, 0), sigmaX=0.01, sigmaY=2)             # neighbouring rows must not jitter against each other
    rgb = cv2.remap(filled, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    solid = (alpha > 0.5).astype(np.uint8)
    edge = cv2.GaussianBlur((solid - cv2.erode(solid, np.ones((3, 3), np.uint8))).astype(np.float32), (0, 0), 0.6)
    ink = np.clip(edge * 1.4 + (alpha - solid).clip(0, 1), 0, 1)[..., None]
    rgb = rgb * (1 - ink) + np.array(T.LINE, np.float32) * ink
    layer = np.dstack([rgb, alpha * 255]).round().clip(0, 255).astype(np.uint8)
    layer[layer[..., 3] == 0] = 0
    return layer

def wear(layers):
    b = T.compose([]).convert("RGBA")
    for n, l in sorted(layers, key=lambda x: T.T[x[0]]["z"]):
        b.alpha_composite(Image.fromarray(l))
    return b.convert("RGB")

def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    naked = np.asarray(wear([])); tiles = []
    for spec in sys.argv[2:]:
        name, ref = spec.split("=", 1)
        layer = transfer(name, ref)
        Image.fromarray(layer).save(f"{out}/{name}__{os.path.splitext(os.path.basename(ref))[0]}.png")
        worn = np.asarray(wear([(name, layer)])); clear = layer[..., 3] == 0
        drift = int((worn[clear] != naked[clear]).any(-1).sum())
        same = np.array_equal(layer, transfer(name, ref))
        print(name, os.path.basename(ref), "pixels changed outside garment:", drift, "| repeat identical:", same,
              "| shape identical to template:", np.array_equal(layer[..., 3], (T.geometry(name)[0] * 255).round().astype(np.uint8)))
        tiles.append((Image.open(ref).convert("RGB"), wear([(name, layer)])))
    s = Image.new("RGB", (len(tiles) * 620, 640), (236, 236, 236))
    for i, (r, w) in enumerate(tiles):
        r.thumbnail((240, 560)); s.paste(r, (i * 620, 40))
        s.paste(w.crop((60, 180, 440, 820)), (i * 620 + 240, 0))
    s.save(out + "/sheet.png")

if __name__ == "__main__":
    main()
