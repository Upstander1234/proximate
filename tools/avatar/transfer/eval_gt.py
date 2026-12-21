#!/usr/bin/env python3
"""Ground-truth parser eval. The wardrobe renders in SWEEP_DIR (one item worn alone on the blank base, files <outfit>__<slot>.png and
_base.png, from tools/avatar/sweep.mjs) carry exact item masks: the pixels that differ from the base render. Parse each render and score
  iou   : parsed garment pixels (upper, skirt, pants, dress, belt, scarf) vs the item mask
  slot  : share of item pixels whose label is acceptable for the item's slot (top/outer: upper|dress|scarf|belt; bottom: pants|skirt|dress|belt; dress: any garment)
  leak  : share of the unchanged body (outside the item mask, 4 px margin) that is labelled garment
  skin  : share of unchanged visible-skin pixels labelled skin
A render passes when iou >= 0.90, slot >= 0.95 and leak <= 0.03. Parser = AVATAR_PARSER=old for the old one.
  eval_gt.py SWEEP_DIR [--limit N] [--cache DIR]     prints the pass rate and the worst 15"""
import sys, os, glob, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parse as P
L = {n: i for i, n in enumerate(P.LABELS)}
GAR = [L[n] for n in ("upper", "skirt", "pants", "dress", "belt", "scarf")]
OK = {"top": [L[n] for n in ("upper", "dress", "scarf", "belt")], "outer": [L[n] for n in ("upper", "dress", "scarf", "belt")],
      "bottom": [L[n] for n in ("pants", "skirt", "dress", "belt")], "dress": GAR, "legwear": [L[n] for n in ("pants", "legL", "legR", "skirt")]}
SKIN = [L[n] for n in ("face", "legL", "legR", "armL", "armR")]
def flat(im): c = Image.new("RGB", im.size, (128, 128, 128)); c.paste(im, mask=im.split()[3]); return c
def score(base, img, slot, lab):
    b, i = np.asarray(base).astype(int), np.asarray(img).astype(int)
    item = (np.abs(b - i).sum(2) > 40); item = cv2.morphologyEx(item.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
    if item.sum() < 300: return None
    near = cv2.dilate(item.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    g = np.isin(lab, GAR); core = cv2.erode(item.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    iou = (g & item).sum() / max(1, (g | item).sum()); sl = np.isin(lab, OK.get(slot, GAR))[core].mean() if core.any() else 0
    body = (np.asarray(base)[..., 3] > 200) & ~near; leak = g[body].mean() if body.any() else 0
    return {"iou": float(iou), "slot": float(sl), "leak": float(leak)}
if __name__ == "__main__":
    a = sys.argv[1:]; d = a[0]; lim = int(a[a.index("--limit") + 1]) if "--limit" in a else 10 ** 9
    cache = a[a.index("--cache") + 1] if "--cache" in a else None
    if cache: os.makedirs(cache, exist_ok=True)
    base = Image.open(d + "/_base.png").convert("RGBA"); rows = []
    for f in sorted(glob.glob(d + "/*__*.png"))[:lim]:
        n = os.path.basename(f)[:-4]; slot = n.rsplit("__", 1)[1]; cf = f"{cache}/{n}.npy" if cache else None
        img = Image.open(f).convert("RGBA")
        if cf and os.path.exists(cf): lab = np.load(cf)
        else:
            lab = P.parse(flat(img))
            if cf: np.save(cf, lab)
        s = score(base, img, slot, lab)
        if s: s["name"] = n; rows.append(s)
    ok = [r for r in rows if r["iou"] >= 0.90 and r["slot"] >= 0.95 and r["leak"] <= 0.03]
    m = lambda k: round(float(np.mean([r[k] for r in rows])), 3)
    print(f"{len(ok)}/{len(rows)} pass ({100 * len(ok) / max(1, len(rows)):.1f}%)  mean iou {m('iou')} slot {m('slot')} leak {m('leak')}")
    for r in sorted(rows, key=lambda r: r["iou"] - r["leak"])[:15]: print(" ", r["name"], {k: round(v, 3) for k, v in r.items() if k != "name"})
    json.dump(rows, open((cache or ".") + "/eval_gt.json", "w"))
