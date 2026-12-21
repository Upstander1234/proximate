#!/usr/bin/env python3
"""Body-region map of the locked base (one pose, so labelled once). Anatomical regions as polygons in base pixel coordinates (479x1024),
cut by the base's own silhouette; each region has a parent so rendering rules can address a group ("left_arm") or a part ("left_forearm").
  regions.py BASE_RGBA_PNG OUT_DIR       writes regions.png (index map), regions.json (legend, parents, areas), preview.png
Landmarks were read from a gridded view of tools/avatar/base/bare_base_seed2.png (see calibration notes in AVATAR_LAYER_PLAN.md); re-check them
if the base changes. Left/right are the VIEWER's left/right."""
import os, sys, json, numpy as np, cv2
from PIL import Image
base, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
im = Image.open(base).convert("RGBA"); W, H = im.size; body = np.asarray(im)[..., 3] > 40
P = lambda *pts: np.array(pts, np.int32)
# (name, parent, polygon). Order matters: later regions overwrite earlier ones where polygons overlap.
CHIN, NECK_BOTTOM, CROTCH = 228, 300, 748
# inner boundary of the viewer-left arm (the drawing's own arm/torso line), read from 4x crops of the base: x by row
LEFT_IN = [(300, 140), (440, 142), (520, 150), (640, 152), (700, 134), (760, 127), (860, 127)]
left_arm = P(*([(0, 300)] + [(x, y) for y, x in LEFT_IN] + [(0, 860)]))
RELB_Y = 535                                                    # right elbow: outer corner (418, 552), inner crook (366, 535)
R = [
 ("torso",       "body",      P((0, NECK_BOTTOM - 20), (479, NECK_BOTTOM - 20), (479, CROTCH), (0, CROTCH))),
 ("chest",       "torso",     P((0, 300), (479, 300), (479, 495), (0, 495))),
 ("abdomen",     "torso",     P((0, 495), (479, 495), (479, 640), (0, 640))),
 ("pelvis",      "torso",     P((0, 640), (479, 640), (479, CROTCH), (0, CROTCH))),
 ("left_arm",    "body",      left_arm),
 ("left_upper_arm", "left_arm", P((0, 300), (140, 300), (142, 440), (150, 520), (150, 560), (0, 560))),
 ("left_forearm",   "left_arm", P((0, 560), (150, 560), (152, 640), (134, 700), (134, 722), (0, 722))),
 ("left_hand",      "left_arm", P((0, 722), (134, 722), (127, 760), (127, 860), (0, 860))),
 ("right_arm",   "body",      P((336, 300), (479, 300), (479, 636), (364, 636), (334, 582), (366, 530), (338, 440))),
 ("right_upper_arm", "right_arm", P((336, 300), (479, 300), (479, RELB_Y), (366, RELB_Y), (338, 440))),
 ("right_forearm",   "right_arm", P((366, RELB_Y), (479, RELB_Y), (479, 636), (364, 636), (334, 582))),     # below 636 it is behind the hip
 ("left_leg",    "body",      P((0, CROTCH), (236, CROTCH), (222, 1024), (0, 1024))),
 ("left_thigh",  "left_leg",  P((0, CROTCH), (236, CROTCH), (228, 920), (0, 920))),
 ("left_knee",   "left_leg",  P((0, 920), (228, 920), (222, 1024), (0, 1024))),
 ("right_leg",   "body",      P((236, CROTCH), (479, CROTCH), (479, 1024), (222, 1024))),
 ("right_thigh", "right_leg", P((236, CROTCH), (479, CROTCH), (479, 920), (228, 920))),
 ("right_knee",  "right_leg", P((228, 920), (479, 920), (479, 1024), (222, 1024))),
 ("head",        "body",      P((0, 0), (479, 0), (479, CHIN), (0, CHIN))),
 ("neck",        "head",      P((150, CHIN), (330, CHIN), (330, NECK_BOTTOM), (150, NECK_BOTTOM))),
]
ids = {n: i + 1 for i, (n, _, _) in enumerate(R)}; lab = np.zeros((H, W), np.uint8)
for n, _, poly in R:
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [poly], 1); lab[(m > 0) & body] = ids[n]
Image.fromarray(lab).save(out + "/regions.png")
json.dump({"coords": "base pixels 479x1024; left/right are the viewer's", "regions": [{"id": ids[n], "name": n, "parent": p, "area": int((lab == ids[n]).sum())} for n, p, _ in R]}, open(out + "/regions.json", "w"), indent=1)
rng = np.random.RandomState(3); pal = rng.randint(60, 255, (len(R) + 1, 3)).astype(np.uint8); pal[0] = (236, 236, 236)
ov = (np.asarray(im.convert("RGB")) * 0.4 + pal[lab] * 0.6).astype(np.uint8); ov[~body] = 236
for n, _, _ in R:
    ys, xs = np.nonzero(lab == ids[n])
    if len(ys): cv2.putText(ov, n.replace("_", " ")[:12], (int(xs.mean()) - 30, int(ys.mean())), cv2.FONT_HERSHEY_SIMPLEX, 0.3, (0, 0, 0), 1)
Image.fromarray(ov).save(out + "/preview.png"); print({n: int((lab == ids[n]).sum()) for n, _, _ in R})
