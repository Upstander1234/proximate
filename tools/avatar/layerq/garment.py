#!/usr/bin/env python3
"""One reference image -> one garment layer on the locked base. No generative model and no pixel warping: the reference is
MEASURED (colour, stripes, plaid, print) and the garment is rendered from those numbers on a template, so there is nothing to
drift, smear or regenerate. A print is the one thing copied, and only moved and scaled.
  garment.py TEMPLATE REF_IMAGE OUT_DIR     writes <ref>__<template>.png (layer), .json (what was measured), view.png (ref | result)
Parser masks are cached in OUT_DIR, so re-rendering after a code change takes a second."""
import os, sys, json, numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, HERE + "/../transfer")
import templates as T

CLASSES = {"tee": ["upper", "dress"], "tank": ["upper", "dress"], "longsleeve": ["upper", "dress"],
           "pants": ["pants"], "shorts": ["pants"], "skirt": ["skirt", "dress"]}
TOPS = ("tee", "tank", "longsleeve")

def mask_of(ref, template, cache):
    im = Image.open(ref).convert("RGBA"); flat = Image.new("RGB", im.size, (236, 236, 236)); flat.paste(im, mask=im.split()[3])
    f = f"{cache}/{os.path.splitext(os.path.basename(ref))[0]}.labels.npy"
    if os.path.exists(f):
        lab = np.load(f)
    else:
        from parse2 import parse2
        cv2.setRNGSeed(0); lab, _ = parse2(flat); np.save(f, lab)
    from parse import LABELS
    m = np.isin(lab, [LABELS.index(c) for c in CLASSES[template]]).astype(np.uint8)
    n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
    if n < 2 or st[1:, 4].max() < 1500:
        raise SystemExit(f"FAIL {ref}: no {template} garment found")
    big = 1 + int(st[1:, 4].argmax())
    return np.asarray(flat), np.isin(cc, [i for i in range(1, n) if i == big or st[i, 4] >= 0.25 * st[big, 4]]).astype(np.uint8)

def stripes(second, inside, axis):
    """Are there regular stripes across `axis` (0: horizontal stripes)? Returns (period, width) in source px, or None."""
    n = inside.sum(1 - axis)
    ok = n > 0.3 * n.max()
    frac = np.where(ok, (second & inside).sum(1 - axis) / np.maximum(n, 1), np.nan)
    idx = np.nonzero(ok)[0]
    if len(idx) < 20:
        return None
    f = np.interp(np.arange(idx[0], idx[-1] + 1), idx, frac[idx])
    hi, lo = np.percentile(f, 85), np.percentile(f, 15)
    if hi - lo < 0.45:
        return None
    on = f > (hi + lo) / 2
    starts = np.nonzero(~on[:-1] & on[1:])[0]
    if len(starts) < 4:
        return None
    gaps = np.diff(starts); period = float(np.median(gaps))
    if period < 3 or np.median(np.abs(gaps - period)) > 0.25 * period:
        return None
    return period, float(on.mean() * period)

def measure(src, m):
    inner = cv2.erode(m, np.ones((5, 5), np.uint8)).astype(bool)
    lab = cv2.cvtColor(src, cv2.COLOR_RGB2LAB).astype(np.float32)
    px = lab[inner]
    cv2.setRNGSeed(0)
    _, who, cen = cv2.kmeans(px, 5, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.3), 4, cv2.KMEANS_PP_CENTERS)
    share = np.bincount(who.ravel(), minlength=5) / len(px)
    first = int(share.argmax())
    # shading changes lightness a lot and hue little, so "a different colour" weighs lightness less
    far = lambda a, b: float(np.hypot(0.45 * (a[0] - b[0]), np.linalg.norm(a[1:] - b[1:])))
    fam = [i for i in range(5) if far(cen[i], cen[first]) < 16]
    other = [i for i in range(5) if i not in fam and share[i] > 0.02]
    def colour(ids):   # the lit tone of a family: the template adds its own shading
        p = px[np.isin(who.ravel(), ids)]
        p = p[(p[:, 0] >= np.percentile(p[:, 0], 45)) & (p[:, 0] <= np.percentile(p[:, 0], 92))]
        c = np.median(p, 0)
        return "#%02x%02x%02x" % tuple(int(v) for v in cv2.cvtColor(np.uint8([[c.round()]]), cv2.COLOR_LAB2RGB)[0, 0])
    out = {"base": colour(fam), "pattern": "solid"}
    if not other:
        return out
    second = max(other, key=lambda i: share[i])
    sfam = [i for i in other if far(cen[i], cen[second]) < 16]
    label = np.full(m.shape, -1); label[inner] = who.ravel()
    is2 = np.isin(label, sfam)
    ys, xs = np.nonzero(m)
    width = float(np.median([(m[y] > 0).sum() for y in range(ys.min(), ys.max() + 1) if m[y].any()]))
    h, v = stripes(is2, inner, 0), stripes(is2.copy(), inner, 1)
    if h or v:
        out.update(pattern="plaid" if h and v else "hstripes" if h else "vstripes", second=colour(sfam))
        for key, s in (("h", h), ("v", v)):
            if s:
                out[key] = {"period": s[0] / width, "width": s[1] / width}      # relative to the garment's width
        return out
    # print: a differently coloured patch inside the chest, well away from the edges
    core = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(5, int(width * 0.12)),) * 2)).astype(bool)
    top, bot = ys.min(), ys.max(); core[:int(top + 0.16 * (bot - top))] = False; core[int(top + 0.75 * (bot - top)):] = False
    odd = np.zeros(m.shape, np.uint8)
    base = lab[inner & np.isin(label, fam)]; base = np.median(base, 0)
    d = np.hypot(0.45 * (lab[..., 0] - base[0]), np.linalg.norm(lab[..., 1:] - base[1:], axis=2))
    odd[core & (d > 20)] = 1
    odd = cv2.morphologyEx(odd, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    n, cc, st, cent = cv2.connectedComponentsWithStats(odd, 8)
    keep = [i for i in range(1, n) if st[i, 4] >= 0.002 * m.sum()]
    if keep and sum(st[i, 4] for i in keep) > 0.02 * m.sum():
        region = np.isin(cc, keep)
        x0, y0 = min(st[i, 0] for i in keep), min(st[i, 1] for i in keep)
        x1, y1 = max(st[i, 0] + st[i, 2] for i in keep), max(st[i, 1] + st[i, 3] for i in keep)
        if (x1 - x0) > 0.25 * width:
            cx = float(np.median([np.nonzero(m[y])[0].mean() for y in range(y0, y1) if m[y].any()]))
            out.update(pattern="print", box=[int(x0), int(y0), int(x1), int(y1)], rel_w=float((x1 - x0) / width),
                       rel_x=float(((x0 + x1) / 2 - cx) / width), rel_y=float(((y0 + y1) / 2 - top) / (bot - top)))
    return out

def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)

def torso(template):
    """(centre x, width, top, bottom) of the template's trunk."""
    a = T.geometry(template)[0] > 0.5
    ys = np.nonzero(a.any(1))[0]; top, bot = ys.min(), ys.max()
    y = slice(int(top + 0.5 * (bot - top)), int(top + 0.8 * (bot - top)))
    cols = [np.nonzero(r)[0] for r in a[y] if r.any()]
    return float(np.median([(c.min() + c.max()) / 2 for c in cols])), float(np.median([len(c) for c in cols])), top, bot

def field(template, spec, src, m):
    """The per-pixel colour of the garment: HxWx3."""
    out = np.empty((T.H, T.W, 3), np.float32); out[:] = rgb(spec["base"])
    cx, width, top, bot = torso(template)
    yy, xx = np.mgrid[0:T.H, 0:T.W].astype(np.float32)
    bend = ((xx - cx) / width) ** 2                                  # stripes wrap the body
    if "second" in spec:
        cover = np.zeros((T.H, T.W), np.float32)
        for key, coord in (("h", yy + 9 * bend), ("v", xx - cx)):
            if key in spec:
                p, w = max(5.0, spec[key]["period"] * width), None
                w = float(np.clip(spec[key]["width"] / spec[key]["period"], 0.12, 0.88)) * p
                d = np.abs(((coord - top) % p) - p / 2)               # distance to the stripe's centre line
                band = np.clip(w / 2 - d + 0.5, 0, 1)
                cover = np.where(cover > 0, cover + band * (1 - cover), band) if spec["pattern"] != "plaid" else cover + 0.55 * band * (1 - cover)
        out += (rgb(spec["second"]) - out) * cover[..., None]
    if spec["pattern"] == "print":
        x0, y0, x1, y1 = spec["box"]
        patch = src[y0:y1, x0:x1].astype(np.float32); sm = m[y0:y1, x0:x1]
        base_lab = cv2.cvtColor(np.uint8([[rgb(spec["base"])]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]
        lab = cv2.cvtColor(src[y0:y1, x0:x1], cv2.COLOR_RGB2LAB).astype(np.float32)
        d = np.hypot(0.45 * (lab[..., 0] - base_lab[0]), np.linalg.norm(lab[..., 1:] - base_lab[1:], axis=2))
        a = (np.clip((d - 12) / 14, 0, 1) * (cv2.erode(sm, np.ones((3, 3), np.uint8)) > 0)).astype(np.float32)
        tw = int(round(spec["rel_w"] * width)); th = int(round(patch.shape[0] * tw / patch.shape[1]))
        patch = cv2.resize(patch, (tw, th), interpolation=cv2.INTER_AREA if tw < patch.shape[1] else cv2.INTER_CUBIC)
        a = cv2.resize(a, (tw, th), interpolation=cv2.INTER_LINEAR)[..., None]
        px = int(round(cx + spec["rel_x"] * width - tw / 2)); py = int(round(top + spec["rel_y"] * (bot - top) - th / 2))
        px, py = max(0, min(px, T.W - tw)), max(0, min(py, T.H - th))
        out[py:py + th, px:px + tw] = out[py:py + th, px:px + tw] * (1 - a) + patch * a
    return out.clip(0, 255)

def main():
    template, ref, outdir = sys.argv[1:4]; os.makedirs(outdir, exist_ok=True)
    src, m = mask_of(ref, template, outdir)
    spec = measure(src, m)
    colour = field(template, spec, src, m)
    layer = T.render(template, colour)
    name = f"{os.path.splitext(os.path.basename(ref))[0]}__{template}"
    Image.fromarray(layer).save(f"{outdir}/{name}.png")
    naked = np.asarray(T.compose([])); b = T.compose([]).convert("RGBA"); b.alpha_composite(Image.fromarray(layer)); b = b.convert("RGB")
    drift = int((np.asarray(b)[layer[..., 3] == 0] != naked[layer[..., 3] == 0]).any(-1).sum())
    same = np.array_equal(layer, T.render(template, field(template, measure(src, m), src, m)))
    json.dump(dict(spec, template=template, ref=ref, drift_px=drift, repeatable=bool(same)), open(f"{outdir}/{name}.json", "w"), indent=1)
    box = (90, 260, 440, 690) if template in TOPS else (90, 580, 440, 1010)
    ys, xs = np.nonzero(m); pad = 14
    crop = Image.fromarray(src).crop((max(0, xs.min() - pad), max(0, ys.min() - pad), xs.max() + pad, ys.max() + pad))
    k = min(560 / crop.width, 860 / crop.height); crop = crop.resize((int(crop.width * k), int(crop.height * k)), Image.LANCZOS)
    view = Image.new("RGB", (1260, 860), (255, 255, 255)); view.paste(crop, ((560 - crop.width) // 2, (860 - crop.height) // 2))
    view.paste(b.crop(box).resize((700, 860), Image.LANCZOS), (560, 0)); view.save(f"{outdir}/view.png")
    print({k: v for k, v in spec.items() if k != "box"}, "drift", drift, "repeatable", same)

if __name__ == "__main__":
    main()
