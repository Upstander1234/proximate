# Cut an accessory or legwear item out of an "underwear__acc_<x>" / "underwear__legwear_<x>" variation: the pixels
# that changed against the plain underwear body, limited to the item's body location, become a wardrobe part.
#   python extractacc.py [keys...]   (default: every such variation)
import os, sys, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from splitparts import composite, DER
LOC = {"roundglasses": "acc_face", "rectglasses": "acc_face", "goggles": "acc_head", "patrolcap": "acc_head", "hairclips": "acc_head",
       "pendant": "acc_neck", "gothchoker": "acc_neck", "stethoscope": "acc_neck", "lanyard": "acc_neck", "scarf": "acc_neck",
       "hoops": "acc_ears", "navelring": "acc_navel", "watch": "acc_wrists", "bracelets": "acc_wrists", "fannypack": "acc_waist", "whistle": "acc_neck", "plugs": "acc_ears", "studs": "acc_ears", "crystalstuds": "acc_ears", "dutybelt": "acc_waist", "leatherbelt": "acc_waist", "chainbelt": "acc_waist", "silverbracelet": "acc_wrists", "glowbands": "acc_wrists", "layeredchains": "acc_neck", "crosschoker": "acc_neck", "starpendant": "acc_neck", "backpack": "acc_bag", "shoulderbag": "acc_bag", "neckbow": "acc_neck", "necktie": "acc_neck", "gloves": "acc_hands", "hijab": "acc_head"}
# rows each location may occupy (fraction of height), generous; legwear: the legs
ROWS = {"acc_head": (0, .32), "acc_face": (.1, .24), "acc_ears": (.12, .28), "acc_neck": (.2, .5), "acc_navel": (.4, .55),
        "acc_wrists": (.3, .75), "acc_waist": (.4, .65), "acc_bag": (.2, .7), "acc_hands": (.35, .8), "legwear": (.5, 1.0)}
def full(d):
    m = json.load(open(os.path.join(d, "manifest.json"))); return composite(d, [l["name"] for l in m["layers"] if not l.get("mask")])[0], m
def extract(key):
    d = os.path.join(DER, "medic_bun_x_" + key); name = key.split("__", 1)[1]
    slot = "legwear" if name.startswith("legwear_") else LOC.get(name.replace("acc_", ""))
    if not slot: print(key, "unknown location"); return
    a, m = full(d); b, _ = full(os.path.join(DER, "medic_bun_x_underwear")); H, W = a.shape[:2]
    if slot in ("acc_head", "acc_face", "acc_ears"):
        # the import keeps the base's own head layers, so head items survive only in the raw generated picture: use
        # it (it is the base redrawn at a larger size, same framing) for the head band
        best = int(m["provenance"].get("seed", 1)) - 1
        cp = os.path.join(DER, "_medic_bun_x_" + key + "_edit", f"cand{best}.png")
        if os.path.exists(cp):
            raw = np.array(Image.open(cp).convert("RGB").resize((W, H), Image.LANCZOS)).astype(np.float32)
            a = a.copy(); a[..., :3] = raw; a[..., 3] = np.where(np.arange(H)[:, None] < 0.32 * H, np.maximum(a[..., 3], 255 * (np.abs(raw - 200).sum(-1) > 25)), a[..., 3])
    diff = (np.abs(a[..., :3] - b[..., :3]).sum(-1) > 70) & (a[..., 3] > 40)
    y0, y1 = ROWS[slot]; band = np.zeros(diff.shape, bool); band[int(y0 * H):int(y1 * H)] = True; diff &= band
    diff = cv2.morphologyEx(diff.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, cc, st, _ = cv2.connectedComponentsWithStats(diff, 8)
    keep = np.isin(cc, [i for i in range(1, n) if st[i, 4] >= 40])                    # drop speckle from the redraw
    keep = cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & (a[..., 3] > 8)
    p = a.copy(); p[..., 3] = np.where(keep, p[..., 3], 0)
    pd = os.path.join(d, "parts"); os.makedirs(pd, exist_ok=True)
    Image.fromarray(p.astype(np.uint8)).save(os.path.join(pd, slot + ".png"))
    json.dump({"slots": {slot: int(keep.sum())}, "label": m.get("outfitLabel", name), "kind": "accessory", **({"hidesHair": True} if name in ("acc_hijab",) else {})}, open(os.path.join(pd, "parts.json"), "w"), indent=1)
    print(key, slot, int(keep.sum()))
if __name__ == "__main__":
    ks = sys.argv[1:] or [k[len("medic_bun_x_"):] for k in os.listdir(DER) if k.startswith("medic_bun_x_underwear__")]
    for k in ks: extract(k)
