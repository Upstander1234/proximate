# Cut the named cast's full-body pictures (docs/art-brief, made in Gemini on a plain light-grey studio background) out
# of their background, for public/assets/characters/<id>.png (storyEvents.js CAST, shown standing at the right of a
# story scene). 2026-12-01.
#   python cast_cutout.py <in.jpg> <out.png> [--animal] [--debug <dir>]
# Method: model the background as a smooth quadratic per channel (fitted on pixels well away from the figure), call a
# pixel background when it is close to that model AND connected to the image border (the figure's dark line art stops
# the fill), then intersect with a SegFormer person mask (drops the floor shadow; skipped for Rook with --animal).
# Enclosed background (the gap between an arm and the body) is removed when it matches the model tightly and lies
# outside the person mask. Edges get a soft alpha from the distance to the background and are un-premultiplied so no
# grey fringe shows on a dark scene. Small detached specks (the generator's corner mark) are dropped.
import sys, argparse, os, numpy as np, cv2
from PIL import Image

def fit_bg(img, keep):
    h, w, _ = img.shape; ys, xs = np.nonzero(keep); sel = np.random.default_rng(0).choice(len(ys), min(40000, len(ys)), replace=False)
    y, x = ys[sel] / h, xs[sel] / w; A = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], 1)
    Y, X = np.mgrid[0:h, 0:w]; Y, X = Y / h, X / w; F = np.stack([np.ones_like(X), X, Y, X * X, Y * Y, X * Y], -1)
    out = np.zeros_like(img)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, img[ys[sel], xs[sel], c], rcond=None); out[..., c] = F @ coef
    return out

def cutout(src, animal=False, debug=None):
    im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32); h, w, _ = im.shape
    border = np.concatenate([im[:8].reshape(-1, 3), im[-8:].reshape(-1, 3), im[:, :8].reshape(-1, 3), im[:, -8:].reshape(-1, 3)])
    d0 = np.abs(im - np.median(border, 0)).max(-1)
    far = cv2.dilate((d0 > 18).astype(np.uint8), np.ones((61, 61), np.uint8)) == 0
    bg = fit_bg(im, far); d = np.abs(im - bg).max(-1)
    # background = close to the model and connected to the border
    near = (d < 9).astype(np.uint8); n, lab = cv2.connectedComponents(near, connectivity=4)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); edge = edge[edge > 0]
    bgm = np.isin(lab, edge)
    person = None
    if not animal:
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "transfer")); from parse import parse
        person = parse(Image.fromarray(im.astype(np.uint8))) > 0
        # enclosed background: tight match, a real area, outside the (slightly shrunk) person
        tight = (d < 6).astype(np.uint8); n2, lab2, st, _ = cv2.connectedComponentsWithStats(tight, connectivity=4)
        core = cv2.erode(person.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
        for i in range(1, n2):
            if st[i, cv2.CC_STAT_AREA] > 300:
                m = lab2 == i
                if (m & core).sum() < 0.05 * m.sum(): bgm |= m
    fg = ~bgm
    if person is not None: fg &= cv2.dilate(person.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    # keep the figure, drop specks
    n3, lab3, st3, _ = cv2.connectedComponentsWithStats(fg.astype(np.uint8), connectivity=8)
    if n3 > 1:
        big = st3[1:, cv2.CC_STAT_AREA].max(); fg = np.isin(lab3, [i for i in range(1, n3) if st3[i, cv2.CC_STAT_AREA] > 0.02 * big])
    # holes inside the figure that are not background stay opaque
    fgu = fg.astype(np.uint8); cnt, _ = cv2.findContours(fgu, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    # soft edge: a 3 px band at the boundary takes alpha from the distance to the background model
    band = (cv2.dilate(fgu, np.ones((3, 3), np.uint8)) - cv2.erode(fgu, np.ones((5, 5), np.uint8))) > 0
    a = fg.astype(np.float32)
    soft = np.clip((d - 4) / 30, 0, 1); a[band] = np.where(fg[band], np.maximum(soft[band], 0.35), soft[band] * (d[band] > 9))
    a = cv2.GaussianBlur(a, (3, 3), 0); a[cv2.erode(fgu, np.ones((7, 7), np.uint8)) > 0] = 1
    ae = np.maximum(a, 1e-3)[..., None]; col = np.clip((im - (1 - ae) * bg) / ae, 0, 255); col[a < 1e-3] = 0
    rgba = np.dstack([col, a * 255]).astype(np.uint8)
    ys, xs = np.nonzero(a > 0.02); y0, y1, x0, x1 = max(ys.min() - 8, 0), min(ys.max() + 9, h), max(xs.min() - 8, 0), min(xs.max() + 9, w)
    out = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
    if debug:
        os.makedirs(debug, exist_ok=True); b = os.path.basename(src).rsplit(".", 1)[0]
        Image.fromarray((np.clip(d * 6, 0, 255)).astype(np.uint8)).save(f"{debug}/{b}_d.png")
    return out

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out"); ap.add_argument("--animal", action="store_true"); ap.add_argument("--debug")
    a = ap.parse_args(); o = cutout(a.src, a.animal, a.debug); o.save(a.out); print(a.out, o.size)
