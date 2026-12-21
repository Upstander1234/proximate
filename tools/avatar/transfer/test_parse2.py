#!/usr/bin/env python3
"""Compare parse (SegFormer on the squashed image) with parse2 (windows + colour + guided-filter refinement) on every outfit
source image. No ground truth exists, so three proxies: specks (components under 150 px, noise), boundary adherence (mean image
gradient along class boundaries, higher = the cut follows the drawing's own edges), and skin purity (share of skin-labelled
pixels far from that image's own skin colour, excluding ink lines; lower = fewer garment pixels leaking into skin).
  test_parse2.py [--sheet OUT.png] [name ...]     exits 1 if parse2 is worse than parse on average"""
import sys, os, glob, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import parse as P, parse2 as P2
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
DIRS = [R + "/src/assets/avatar-src/outfits", R + "/src/assets/avatar-src/outfits/_other_pose", R + "/tools/avatar/refs/cc0/offpose"]
SKIN = [P.LABELS.index(n) for n in ("face", "legL", "legR", "armL", "armR")]
def sources(names=None):
    fs = sorted(f for d in DIRS for f in glob.glob(d + "/*.*") if f.lower().endswith((".jpg", ".png")))
    return [f for f in fs if not names or os.path.splitext(os.path.basename(f))[0] in names]
def load(f):
    im = Image.open(f)
    if im.mode in ("RGBA", "LA"): bg = Image.new("RGB", im.size, (128, 128, 128)); bg.paste(im, mask=im.convert("RGBA").split()[3]); im = bg
    return im.convert("RGB")
def metrics(rgb, lab):
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32); gm = np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1))
    k = np.ones((3, 3), np.uint8); bd = (cv2.dilate(lab, k) != cv2.erode(lab, k)) & (lab > 0) & (cv2.erode((lab > 0).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0)
    adher = float(gm[bd].mean()) if bd.any() else 0.0
    specks = 0
    for c in np.unique(lab):
        if c == 0: continue
        n, _, st, _ = cv2.connectedComponentsWithStats((lab == c).astype(np.uint8), 8); specks += int((st[1:, 4] < 150).sum())
    sk = np.isin(lab, SKIN); L = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32); impure = 0.0
    if sk.sum() > 500:
        med = np.median(L[sk], axis=0); d = np.sqrt(((L - med) ** 2).sum(2)); ink = g < 90
        impure = float(((d > 30) & sk & ~ink).sum() / sk.sum())
    return {"adher": round(adher, 1), "specks": specks, "impure": round(impure, 3)}
if __name__ == "__main__":
    a = sys.argv[1:]; sheet = None
    if "--sheet" in a: i = a.index("--sheet"); sheet = a[i + 1]; a = a[:i] + a[i + 2:]
    tot = {"old": [], "new": []}; tiles = []
    for f in sources(set(a) or None):
        im = load(f); rgb = np.array(im); o = P.parse_old(im); n = P2.parse2(im)[0]
        mo, mn = metrics(rgb, o), metrics(rgb, n); tot["old"].append(mo); tot["new"].append(mn)
        print(f"{os.path.basename(f):28s} old {mo}   new {mn}", flush=True)
        if sheet:
            for lab in (o, n):
                b = rgb.copy(); k = np.ones((3, 3), np.uint8); e = cv2.dilate(lab, k) != cv2.erode(lab, k); b[e] = (255, 0, 255)
                t = Image.fromarray(b); t.thumbnail((200, 400)); tiles.append(t)
    mean = lambda r, k: np.mean([x[k] for x in r])
    for k in ("adher", "specks", "impure"): print(k, "old", round(mean(tot["old"], k), 3), "new", round(mean(tot["new"], k), 3))
    if sheet:
        cols = 8; w, h = 200, 400; S = Image.new("RGB", (cols * w, ((len(tiles) + cols - 1) // cols) * h), (255, 255, 255))
        for i, t in enumerate(tiles): S.paste(t, ((i % cols) * w, (i // cols) * h))
        S.save(sheet)
    bad = mean(tot["new"], "specks") > mean(tot["old"], "specks") or mean(tot["new"], "impure") > mean(tot["old"], "impure") * 1.05 or mean(tot["new"], "adher") < mean(tot["old"], "adher")
    sys.exit(1 if bad else 0)
