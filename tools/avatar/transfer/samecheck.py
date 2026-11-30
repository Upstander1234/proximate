# Drop a variation that barely differs from its source outfit (the instruction was a no-op, e.g. "make it long" on a
# dress that already was).   python samecheck.py derived/<variant>   -> deletes it when mean change < threshold
import os, sys, json, shutil, numpy as np
from PIL import Image
def comp(d):
    m = json.load(open(os.path.join(d, "manifest.json"))); L = {l["name"]: l for l in m["layers"]}; c = np.full((m["height"], m["width"], 3), 200.0)
    for n in m["order"]:
        b = np.array(Image.open(os.path.join(d, L[n]["file"])).convert("RGBA")).astype(float); a = b[..., 3:] / 255; c = b[..., :3] * a + c * (1 - a)
    return c, m
d = sys.argv[1]
if "__acc_" in d or "__legwear_" in d: sys.exit(0)   # accessories are small by nature: never dropped as no-ops
c, m = comp(d); src = os.path.join(os.path.dirname(d.rstrip("/")), m["variantOf"]); s, _ = comp(src)
body = np.zeros(c.shape[:2], bool); body[int(c.shape[0] * 0.22):] = True          # ignore the head: only clothing counts
changed = (np.abs(c - s).sum(-1) > 60) & body
frac = changed.sum() / body.sum()
if frac < 0.02: shutil.rmtree(d); print(os.path.basename(d), "dropped: only %.1f%% changed" % (100 * frac))
else: print(os.path.basename(d), "kept: %.1f%% changed" % (100 * frac))
