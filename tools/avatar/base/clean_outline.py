#!/usr/bin/env python3
"""Redraw the bare base's silhouette outline: the generated base has a broken, fringed, dotted rim that shows through under every
garment. The shape is kept (the smoothed outline may move at most 1.5 px); only the rim is repainted and stroked once, evenly.
Runs after clean_specks.py. Writes a copy; the originals stay.
  clean_outline.py [IN OUT]"""
import os, sys, numpy as np, cv2
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__))
K = 4                              # work scale
MAX_MOVE = 1.5                     # px at base size
LINE = (66, 42, 40)                # the art's skin outline colour
STROKE = 1.6                       # px at base size

def smooth_mask(mask):
    """Upsampled mask whose contours are Gaussian-smoothed along their length, never more than MAX_MOVE from the original."""
    big = (cv2.resize(mask.astype(np.float32), None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC) > 0.5).astype(np.uint8)
    cs = cv2.findContours(big, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]
    out = np.zeros(big.shape, np.uint8); polys = []
    for c in cs:
        p = c[:, 0].astype(np.float64)
        if cv2.contourArea(c) < 60 * K * K:
            continue
        sig = 2.0 * K; r = int(3 * sig)
        g = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2); g /= g.sum()
        q = np.stack([np.convolve(np.concatenate([p[-r:, i], p[:, i], p[:r, i]]), g, "same")[r:-r] for i in (0, 1)], 1)
        d = q - p; n = np.linalg.norm(d, axis=1)
        q = p + d * np.minimum(1, MAX_MOVE * K / np.maximum(n, 1e-9))[:, None]
        polys.append(np.round(q * 16).astype(np.int32))
    for q in polys:                # even-odd fill, so the gap between arm and body stays open
        one = np.zeros(big.shape, np.uint8); cv2.fillPoly(one, [q], 1, cv2.LINE_8, 4); out ^= one
    return out, polys

def main():
    src, dst = (sys.argv[1:3] if len(sys.argv) > 2 else (H + "/bare_base_seed2_clean.png", H + "/bare_base_v3.png"))
    a = np.asarray(Image.open(src).convert("RGBA"))
    mask = (a[..., 3] > 128).astype(np.uint8)
    rgb = a[..., :3].copy()
    # repaint the rim (and everything outside) from the interior; long internal lines that run into the rim are kept.
    # The body gets a wider band (ghost dashes run 3 to 5 px inside the edge); head and hand keep a narrow one for their detail.
    R = np.asarray(Image.open(H + "/regions/regions.png"))
    fine = cv2.dilate(np.isin(R, [8, 18]).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    e = lambda k: cv2.erode(mask, np.ones((k, k), np.uint8)) > 0
    inner = np.where(fine, e(7), e(11))
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    dark = ((g.astype(np.int16) < cv2.medianBlur(g, 15).astype(np.int16) - 30) & e(7)).astype(np.uint8)   # off the rim, so the old outline is not one piece with inner lines
    n, cc, st, _ = cv2.connectedComponentsWithStats(dark, 8)
    deep = e(17)
    keep = np.zeros(mask.shape, bool)
    for i in range(1, n):
        comp = cc == i
        if (comp & deep).sum() >= 8:
            keep |= comp
    keep = (cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & e(3)
    fill = (~inner & ~keep)
    # flaws on the face that sit too close to real detail for any size rule (this is the one locked base):
    # (box, dark threshold) - only pixels darker than the threshold inside the box are repainted
    for (x0, y0, x1, y1), thr in (((158, 149, 182, 155), 90), ((126, 398, 134, 411), 170), ((178, 308, 192, 315), 170), ((168, 303, 196, 316), 150), ((247, 247, 261, 262), 130), ((270, 217, 288, 236), 120)):
        spot = np.zeros(mask.shape, bool); spot[y0:y1, x0:x1] = True
        fill |= spot & (g < thr) & e(5)
    fill = fill.astype(np.uint8)
    painted = cv2.inpaint(rgb, fill, 3, cv2.INPAINT_TELEA)
    for x0, y0, x1, y1 in ((243, 245, 268, 265),):          # the soft smudge on the jaw
        patch = painted[y0 - 4:y1 + 4, x0 - 4:x1 + 4].copy()
        painted[y0:y1, x0:x1] = cv2.medianBlur(patch, 7)[4:-4, 4:-4]
    big_rgb = cv2.resize(painted, None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC).astype(np.float32)
    # the legs are cut by the picture's edge, not ended: carry them on downward while drawing, so no line closes them off
    last = int(np.nonzero(mask.any(1))[0].max())
    long = np.pad(mask[:last - 1], ((0, mask.shape[0] + 24 - (last - 1)), (0, 0)), mode="edge")
    big, polys = smooth_mask(long)
    stroke = np.zeros(big.shape, np.uint8)
    cv2.polylines(stroke, polys, True, 255, int(round(2 * STROKE * K)), cv2.LINE_AA, 4)   # clipped to the mask: half stays
    s = (stroke.astype(np.float32) / 255 * big)[..., None]
    big_rgb = np.pad(big_rgb, ((0, big.shape[0] - big_rgb.shape[0]), (0, 0), (0, 0)), mode="edge")
    big_rgb = big_rgb * (1 - s) + np.array(LINE, np.float32) * s
    s_rows = mask.shape[0] * K
    al = big[:s_rows].astype(np.float32); al[(last + 1) * K:] = 0
    big_rgb = big_rgb[:s_rows]
    small = lambda x: cv2.resize(x, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_AREA)
    alpha = small(al)
    col = small(big_rgb * al[..., None]) / np.maximum(alpha, 1e-6)[..., None]   # premultiplied: no backdrop bleeds in
    out = np.dstack([col.clip(0, 255), alpha * 255]).round().astype(np.uint8)
    out[out[..., 3] == 0] = 0
    moved = np.logical_xor(out[..., 3] > 128, mask > 0)
    far = cv2.distanceTransform(mask, cv2.DIST_L2, 5) + cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5)
    Image.fromarray(out).save(dst)
    print("silhouette pixels changed", int(moved.sum()), "max distance from the old edge %.1f px" % (far[moved].max() if moved.any() else 0), "->", dst)

if __name__ == "__main__":
    main()
