#!/usr/bin/env python3
"""Take a candidate base image (for example from Gemini, any size, plain light background) and make it a registered
candidate: cut the figure from the background, fit it to the canonical 479x1024 frame, measure how well it matches the
canonical silhouette, and run the base gate. Nothing in public/ is touched.
  ingest_base.py CAND.png OUT_DIR [--ref REF.png]
REF defaults to the old underwear-kit silhouette (the pose every garment was drawn in). Fit = similarity transform
(scale, rotation, shift) that maximises IoU of the figure BELOW THE NECK (rows 300+; the head is allowed to differ),
by coarse search then ECC refinement. Writes OUT_DIR/candidate.png (RGBA) and OUT_DIR/report.json. Exit 1 if IoU < 0.97."""
import sys, os, json, numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
W, H = 479, 1024
def figure_mask(rgb):
    """Flat-background cut: distance from the border colour, largest blob, holes filled, 1 px feather."""
    b = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)])
    bg = np.median(b, axis=0); d = np.abs(rgb.astype(float) - bg).sum(axis=2)
    m = d > 28
    m = ndi.binary_closing(m, iterations=1)
    holes = ndi.binary_fill_holes(m) & ~m; hl, hn = ndi.label(holes)        # fill pinholes only: the gap between arm and torso is real
    for i in range(1, hn + 1):
        if (hl == i).sum() < 150: m |= hl == i
    lab, n = ndi.label(m)
    if n == 0: raise SystemExit("no figure found")
    big = 1 + int(np.argmax(ndi.sum(m, lab, range(1, n + 1)))); m = lab == big
    return ndi.binary_opening(m, iterations=1)
def ref_mask(path):
    if path: a = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 40; return a
    K = R + "/public/avatars/kit/kit_halfup_underwear_n/"
    base = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for n in ["skin", "top", "fixed"]: base.alpha_composite(Image.open(K + n + ".webp").convert("RGBA"))
    return np.array(base)[:, :, 3] > 40
def iou(a, b): return float((a & b).sum() / max(1, (a | b).sum()))
def lower_centroid(m, frac=0.45):
    ys, xs = np.where(m); y0 = ys.min() + frac * (ys.max() - ys.min()); k = ys >= y0
    return xs[k].mean(), ys[k].mean()
def fit(cand_mask, ref, rows=(300, H)):
    """Similarity transform (scale, rotation, shift) maximising the IoU of the part below the neck: lower-body centroids
    give the start, then coordinate descent with shrinking steps (hair or a different head cannot pull it)."""
    ys, xs = np.where(cand_mask); ry, rx = np.where(ref)
    s0 = (ry.max() - ry.min()) / max(1, ys.max() - ys.min())
    cx, cy = lower_centroid(cand_mask); tx, ty = lower_centroid(ref)
    cm = cand_mask.astype(np.uint8)
    def mat(p):
        s, rot, dx, dy = p
        M = cv2.getRotationMatrix2D((cx, cy), rot, s); M[0, 2] += tx - cx + dx; M[1, 2] += ty - cy + dy; return M.astype(np.float32)
    def score(p):
        w = cv2.warpAffine(cm, mat(p), (W, H), flags=cv2.INTER_NEAREST) > 0
        return iou(w[rows[0]:], ref[rows[0]:])
    p = [s0, 0.0, 0.0, 0.0]; best = score(p)
    for step in ([0.02, 1.0, 4, 4], [0.008, 0.4, 2, 2], [0.003, 0.15, 1, 1], [0.001, 0.05, 0.5, 0.5]):
        improved = True
        while improved:
            improved = False
            for i in range(4):
                for sg in (1, -1):
                    q = list(p); q[i] += sg * step[i]; v = score(q)
                    if v > best + 1e-5: best, p, improved = v, q, True
    return best, mat(p)
if __name__ == "__main__":
    cand_p, out = sys.argv[1], sys.argv[2]; refp = sys.argv[sys.argv.index("--ref") + 1] if "--ref" in sys.argv else None
    os.makedirs(out, exist_ok=True)
    rgb = np.array(Image.open(cand_p).convert("RGB")); m = figure_mask(rgb); ref = ref_mask(refp)
    v, M = fit(m, ref)
    A = cv2.warpAffine(np.dstack([rgb, (m * 255).astype(np.uint8)]), M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=(0, 0, 0, 0))
    a = cv2.GaussianBlur(A[:, :, 3], (0, 0), 0.8); A[:, :, 3] = np.where(a > 127, np.maximum(a, 200), 0)
    Image.fromarray(A).save(out + "/candidate.png")
    sys.path.insert(0, HERE); from basemetrics import metrics
    rep = {"iou_below_neck": round(v, 4), "metrics": metrics(A)}
    json.dump(rep, open(out + "/report.json", "w"), indent=1); print(json.dumps(rep)); sys.exit(0 if v >= 0.97 else 1)
