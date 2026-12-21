#!/usr/bin/env python3
"""Mesh-warp retargeting of a garment's LEFT arm (viewer's left) onto the blank base's arm pose (Live2D-style deformation).
A garment's sleeve, bare arm, line art and trim are drawn with the arm bent (hand on hip); the base's arm hangs. Landmarks along the arm
(shoulder, forearm start, wrist, fingertip) are matched by arc length to the base arm's centreline, a thin-plate spline moves the arm
region, and anchors elsewhere keep the torso, neck and everything else in place.
Usage: armwarp.py OUTFIT SLOT [--preview OUT.png] [--write]"""
import os, sys, json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import RBFInterpolator
from skimage.morphology import skeletonize
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/avatars/")
W = R + "wardrobe/"
def load(f): return np.array(Image.open(f).convert("RGBA"))
base = load(R + "base/base_skin.webp")[:, :, 3] > 200
bm = load(W + "body_mask.webp")[:, :, 3] > 40
barm = base & ~bm; barm[:270] = False; barm[900:] = False; barm[:, 200:] = False
def biggest(m):
    lab, k = ndi.label(m); sz = ndi.sum(m, lab, range(1, k + 1)); return lab == (1 + int(np.argmax(sz)))
def centreline(m, y0, y1):
    pts = []
    for y in range(y0, y1):
        xs = np.where(m[y])[0]
        if len(xs): pts.append((xs.mean(), y))
    return np.array(pts)
def arclen(p): return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
def at(p, s):
    a = arclen(p); return np.array([np.interp(s, a, p[:, 0]), np.interp(s, a, p[:, 1])])
# target: base left arm centreline from the shoulder down to the fingertips
tarm = biggest(barm)
tc = centreline(tarm, 470, 860)
SHOULDER_T = np.array([136.0, 338.0])
tpath = np.vstack([SHOULDER_T, [128.0, 420.0], tc[::12]]); tpath = tpath[np.argsort(tpath[:, 1])]
def layer_files(item): return [W + l["file"] for l in item["layers"]]
def source_landmarks(item):
    """Shoulder, elbow, wrist, fingertip of the garment's bent left arm. Elbow = leftmost point of the garment's left side (sleeve included);
    fingertip = the point of the bare-arm piece farthest from the elbow; wrist = on the bare-arm piece, 70 % of the way."""
    union = np.zeros((1024, 479), bool)
    for f in layer_files(item): union |= load(f)[:, :, 3] > 40
    left = union.copy(); left[:300] = False; left[640:] = False; left[:, 230:] = False
    ys, xs = np.where(left); i = np.argmin(xs); E = np.array([xs[i], ys[i]], float)
    skin = [l for l in item["layers"] if l.get("bind") == "skin"][0]
    sk = load(W + skin["file"])[:, :, 3] > 40; sk[:400] = False; sk[:, 200:] = False; sk[640:] = False
    comp = biggest(sk); ys, xs = np.where(comp); pts = np.stack([xs, ys], 1).astype(float)
    tip = pts[np.argmax(np.hypot(*(pts - E).T))]
    t = E + 0.7 * (tip - E); wrist = pts[np.argmin(np.hypot(*(pts - t).T))]
    return np.array([[128.0, 338.0], E, wrist, tip])
def target_points(S):
    seg = np.hypot(*np.diff(S, axis=0).T); frac = np.concatenate([[0], np.cumsum(seg)]) / seg.sum()
    a = arclen(tpath); return np.array([at(tpath, f * a[-1]) for f in frac])
def build_map(S, T, shape=(1024, 479)):
    """Backward map: for each output pixel the source pixel (thin-plate spline fitted target -> source), with anchors so the rest holds still."""
    H, Wd = shape
    anchors = []
    for x in range(0, Wd, 40):
        for y in (0, 240, 280, 1023): anchors.append((x, y))
    for y in range(280, 1024, 60): anchors += [(250, y), (330, y), (460, y)]
    anchors += [(200, 330), (210, 400), (215, 500), (225, 600)]       # torso edge
    # drop anchors that sit near the arm path (they would fight the warp)
    arm = np.vstack([S, T]); keep = [a for a in anchors if np.hypot(*(np.array(a) - arm).T).min() > 50]
    src = np.vstack([S, keep]); dst = np.vstack([T, keep])
    rbf = RBFInterpolator(dst, src, kernel="thin_plate_spline", smoothing=1.0)
    gy, gx = np.mgrid[0:H:4, 0:Wd:4]; q = np.stack([gx.ravel(), gy.ravel()], 1).astype(float)
    m = rbf(q).reshape(gy.shape + (2,)).astype(np.float32)
    mx = cv2.resize(m[:, :, 0], (Wd, H), interpolation=cv2.INTER_CUBIC); my = cv2.resize(m[:, :, 1], (Wd, H), interpolation=cv2.INTER_CUBIC)
    return mx, my
def warp_layer(arr, mx, my): return cv2.remap(arr, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
if __name__ == "__main__":
    o, slot = sys.argv[1], sys.argv[2]
    ix = json.load(open(W + "index.json")); item = [i for i in ix["items"] if i["id"] == f"{o}:{slot}"][0]
    S = source_landmarks(item); T = target_points(S)
    print(o, "source", S.round().tolist(), "target", T.round().tolist())
    mx, my = build_map(S, T)
    comp0 = Image.new("RGBA", (479, 1024), (0, 0, 0, 0)); comp1 = Image.new("RGBA", (479, 1024), (0, 0, 0, 0))
    order = ["fill", "trim", "line", "skin"]
    for l in sorted(item["layers"], key=lambda l: order.index(l["name"]) if l["name"] in order else 9):
        a = load(W + l["file"]); comp0.alpha_composite(Image.fromarray(a)); comp1.alpha_composite(Image.fromarray(warp_layer(a, mx, my)))
    bg = Image.new("RGBA", (479, 1024), (226, 226, 226, 255)); b0 = bg.copy(); b0.alpha_composite(comp0); b1 = bg.copy(); b1.alpha_composite(comp1)
    bs = bg.copy(); bs.alpha_composite(Image.open(R + "base/base_skin.webp").convert("RGBA")); bs.alpha_composite(comp1)
    out = Image.new("RGB", (479 * 3, 1024)); out.paste(b0.convert("RGB"), (0, 0)); out.paste(b1.convert("RGB"), (479, 0)); out.paste(bs.convert("RGB"), (958, 0))
    out.save(sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv else "armwarp_preview.png")
