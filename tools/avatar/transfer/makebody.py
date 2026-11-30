# Shared body for wardrobe mixing: the bikini outfit with thin strings/ties removed (filled with skin), so nothing
# but plain underwear shows where a top and bottom don't meet.  -> derived/_body/body.png
import os, sys, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from splitparts import composite, DER
d = os.path.join(DER, "medic_bun_x_underwear"); m = json.load(open(os.path.join(d, "manifest.json")))
full, _ = composite(d, [l["name"] for l in m["layers"] if not l.get("mask")])
garm, _ = composite(d, ("top", "bottom", "fixed", "topline", "bottomline"))
g = (garm[..., 3] > 8).astype(np.uint8)
core = 0 * cv2.morphologyEx(g, cv2.MORPH_OPEN, np.ones((27, 27), np.uint8))           # the two cups and the briefs survive
core = cv2.dilate(core, np.ones((5, 5), np.uint8)) & g                              # keep their own outline
# underwear is its own slot now (always worn): the body under it is plain smooth skin
strings = cv2.dilate(g, np.ones((5, 5), np.uint8)) > 0
rgb = full[..., :3].astype(np.uint8).copy()
# flat skin tone (median of the torso's own visible skin), softly blended at the edge: never seen except in gaps
skin = (full[..., 3] > 200) & ~strings & (np.arange(rgb.shape[0])[:, None] > rgb.shape[0] * 0.25) & (np.arange(rgb.shape[0])[:, None] < rgb.shape[0] * 0.6)
tone = np.median(rgb[skin], 0)
fill = np.zeros_like(rgb); fill[:] = tone
w = cv2.GaussianBlur(strings.astype(np.float32), (0, 0), 3)[..., None]; w = np.maximum(w, strings[..., None])
rgb = (fill * w + rgb * (1 - w)).astype(np.uint8)
# no arms on the body: every top/dress brings its own (they differ per outfit), so body arms would show as ghosts
from parse import parse, LABELS
al = full[..., 3:] / 255; lab = parse(Image.fromarray((full[..., :3] * al + 200 * (1 - al)).astype(np.uint8)))
arm = np.isin(lab, [LABELS.index("armL"), LABELS.index("armR")])
arm = cv2.dilate(arm.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
alpha = np.where(arm, 0, full[..., 3])
out = np.dstack([rgb, alpha]).astype(np.uint8)
os.makedirs(os.path.join(DER, "_body"), exist_ok=True)
Image.fromarray(out).save(os.path.join(DER, "_body", "body.png")); print("strings removed px", int(strings.sum()))
