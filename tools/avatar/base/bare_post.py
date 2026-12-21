#!/usr/bin/env python3
"""Post-process bare_from_underwear.py candidates. The model redraws the whole figure with a global colour shift and fine anatomical detail.
  1. colour: fit a per-channel gain+offset (LAB) from raw to original on the ring of untouched skin around the underwear area, apply it
     to the generated area so it matches the surrounding skin
  2. detail: edge-preserving smoothing inside the area to flatten fine detail (the mannequin look), then re-measure
  bare_post.py RENDER_PNG DIR [--smooth 3]    reads DIR/raw*.png, writes DIR/post*.png and DIR/post_report.json"""
import os, sys, json, glob, numpy as np, cv2
from PIL import Image
render, d = sys.argv[1], sys.argv[2]; smooth = int(sys.argv[sys.argv.index("--smooth") + 1]) if "--smooth" in sys.argv else 3
R = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + "/../../..")
src = Image.open(render).convert("RGBA"); W, H = src.size; BG = (236, 236, 236)
flat = Image.new("RGB", src.size, BG); flat.paste(src, mask=src.split()[3]); C = np.asarray(flat)
uw = np.zeros((H, W), np.uint8)
for n in ("fill", "line"):
    f = f"{R}/public/avatars/wardrobe/underwear/underwear_{n}.webp"
    if os.path.exists(f): uw |= (np.asarray(Image.open(f).convert("RGBA").resize((W, H)))[..., 3] > 10).astype(np.uint8)
area = cv2.dilate(uw, np.ones((9, 9), np.uint8)) > 0; blend = cv2.GaussianBlur(area.astype(np.float32), (0, 0), 2.0)[..., None]
alpha = np.asarray(src)[..., 3]; ring = (cv2.dilate(area.astype(np.uint8), np.ones((41, 41), np.uint8)) > 0) & ~cv2.dilate(area.astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool) & (alpha > 200) & (cv2.cvtColor(C, cv2.COLOR_RGB2GRAY) > 120)
lab = lambda x: cv2.cvtColor(x, cv2.COLOR_RGB2LAB).astype(np.float32); Lc = lab(C)
lap = lambda x: np.abs(cv2.Laplacian(cv2.cvtColor(x, cv2.COLOR_RGB2GRAY).astype(np.float32), cv2.CV_32F, ksize=3))
ring_detail = float(lap(C)[ring].mean()); inner = cv2.erode(area.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
_, _, pal = cv2.kmeans(Lc[ring][::2], 6, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS)
rep = []
for f in sorted(glob.glob(d + "/raw*.png")):
    i = os.path.basename(f)[3:-4]; Rm = np.asarray(Image.open(f).convert("RGB"))[:H, :W]; Lr = lab(Rm); Lg = Lc.copy()
    for ch in range(3):   # gain+offset fitted on the ring (clamped gain so a bad fit cannot blow up)
        x, y = Lr[..., ch][ring], Lc[..., ch][ring]; g = float(np.clip(y.std() / max(x.std(), 1e-3), 0.5, 2.0)) if ch == 0 else 1.0
        Lg[..., ch] = (Lr[..., ch] - x.mean()) * g + y.mean()
    G = cv2.cvtColor(Lg.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    for _ in range(smooth): G = cv2.bilateralFilter(G, 9, 14, 7)
    out = (C * (1 - blend) + G * blend).astype(np.uint8); lo = lab(out)
    dpal = np.min([np.sqrt(((lo - c) ** 2).sum(2)) for c in pal], axis=0)
    m = {"cand": i, "skin": round(float((dpal[inner] < 12).mean()), 4), "detail": round(float(lap(out)[inner].mean()) / ring_detail, 3)}
    m["pass"] = m["skin"] >= 0.97 and m["detail"] <= 1.3; rep.append(m); print(m)
    Image.fromarray(np.dstack([out, alpha])).save(f"{d}/post{i}.png")
json.dump(rep, open(d + "/post_report.json", "w"), indent=1)
