#!/usr/bin/env python3
"""Re-measure the no-op noise after the corrections the real test will apply: a per-channel LAB gain+offset fitted on the figure pixels
(robust: median/MAD, so a changed piece cannot drag it) and an area-averaged comparison (Gaussian sigma 2) that ignores single-pixel line-art noise.
  noise_corrected.py BASE_RGBA_PNG NOOP_DIR       reads NOOP_DIR/noop*.png, prints per-run raw vs corrected percentiles and blob sizes"""
import sys, glob, json, numpy as np, cv2
from PIL import Image
src = Image.open(sys.argv[1]).convert("RGBA"); W, H = src.size; fig = np.asarray(src)[..., 3] > 200
C = np.asarray(Image.composite(src.convert("RGB"), Image.new("RGB", src.size, (236, 236, 236)), src.split()[3]))
lab = lambda x: cv2.cvtColor(np.ascontiguousarray(x), cv2.COLOR_RGB2LAB).astype(np.float32); Lc = lab(C); rows = []
for f in sorted(glob.glob(sys.argv[2] + "/noop*.png")):
    x = np.asarray(Image.open(f).convert("RGB"))[:H, :W]; Lx = lab(x); Lg = Lx.copy()
    for ch in range(3):
        d = (Lc[..., ch] - Lx[..., ch])[fig]; Lg[..., ch] = Lx[..., ch] + np.median(d)                       # offset (median is robust to a changed piece)
    raw = np.sqrt(((Lx - Lc) ** 2).sum(2)); cor = np.sqrt(((Lg - Lc) ** 2).sum(2))
    sm = np.sqrt(((cv2.GaussianBlur(Lg, (0, 0), 2) - cv2.GaussianBlur(Lc, (0, 0), 2)) ** 2).sum(2))                # area-averaged
    n, _, st, _ = cv2.connectedComponentsWithStats(((sm > 6) & fig).astype(np.uint8), 8); big = int(st[1:, 4].max()) if n > 1 else 0
    r = {"run": f.split("/")[-1], "raw_p995": float(np.percentile(raw[fig], 99.5)), "offset_corrected_p995": float(np.percentile(cor[fig], 99.5)), "smoothed_p995": float(np.percentile(sm[fig], 99.5)),
         "smoothed_p999": float(np.percentile(sm[fig], 99.9)), "smoothed_frac_over6": float((sm[fig] > 6).mean()), "smoothed_largest_blob_over6": big,
         "median_offset": [round(float(np.median((Lc[..., c] - Lx[..., c])[fig])), 2) for c in range(3)]}
    rows.append(r); print({k: (round(v, 3) if isinstance(v, float) else v) for k, v in r.items()})
if rows:
    for k in ("smoothed_p995", "smoothed_p999", "smoothed_largest_blob_over6"): print(k, "max over runs", round(max(r[k] for r in rows), 2))
json.dump(rows, open(sys.argv[2] + "/noise_corrected.json", "w"), indent=1)
