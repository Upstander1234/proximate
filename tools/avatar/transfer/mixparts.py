# Preview wardrobe mixes: shared body (an underwear outfit), then bottom, then top, from different outfits.
#   python mixparts.py out.png body top1/bottom1 top2/bottom2 ...
import os, sys, json, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from splitparts import composite, DER
def over(base, f):
    b = np.array(Image.open(f).convert("RGBA")).astype(np.float32); a = b[..., 3:] / 255
    base[..., :3] = b[..., :3] * a + base[..., :3] * (1 - a); base[..., 3:] = np.maximum(base[..., 3:], b[..., 3:]); return base
out = sys.argv[1]; tiles = []
body_png = os.path.join(DER, "_body", "body.png")
base = np.array(Image.open(body_png).convert("RGBA")).astype(np.float32)
for pair in sys.argv[2:]:
    img = base.copy()
    if "/" in pair:
        t, b = pair.split("/")
        img = over(img, os.path.join(DER, "medic_bun_x_" + b, "parts", "bottom.png"))
        img = over(img, os.path.join(DER, "medic_bun_x_" + t, "parts", "top.png"))
    else: img = over(img, os.path.join(DER, "medic_bun_x_" + pair, "parts", "dress.png"))
    al = img[..., 3:] / 255; tiles.append((img[..., :3] * al + 235 * (1 - al)).astype(np.uint8))
Image.fromarray(np.concatenate(tiles, 1)).resize((len(tiles) * 240, 512)).save(out)
