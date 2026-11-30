# Split a finished outfit into wardrobe SLOTS (like DoL / The Fixer): top, bottom, dress, shoes, acc (belt/bag/scarf/hat),
# so pieces from different outfits can be mixed. All outfits share one pose, so a piece is just the outfit's pixels
# the clothes parser labels for that slot; body pixels (arms, hands, legs, face) are never in a piece, so the shared
# body drawn underneath shows through exactly where it did in the source.
#   python splitparts.py <outfit key> [...]  -> derived/medic_bun_x_<key>/parts/<slot>.png + parts.json
import os, sys, re, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from parse import parse, LABELS
L = {n: i for i, n in enumerate(LABELS)}
HERE = os.path.dirname(os.path.abspath(__file__)); DER = os.path.join(HERE, "..", "derived")
SLOTS = {"top": ("upper",), "bottom": ("pants", "skirt", "belt"), "dress": ("dress",), "shoes": ("shoeL", "shoeR"),
         "acc": ("bag", "scarf", "hat", "sunglasses")}
ONEPIECE = r"dress|gown|romper|jumpsuit|overall|dungaree|coverall|flight ?suit|turnout|pinafore|cheongsam|qipao|ao ?dai|yukata|kimono|lolita|wetsuit|leotard|onesie|swimsuit"
UNDERWEAR = r"bikini|underwear|lingerie|bra and"
ACC_LOC = {"hat": "head", "sunglasses": "face", "scarf": "neck", "bag": "bag"}   # accessory slot per body location
GARMENT = ("top", "bottom", "fixed", "topline", "bottomline")

def composite(d, names):
    m = json.load(open(os.path.join(d, "manifest.json"))); Lm = {l["name"]: l for l in m["layers"]}
    out = None
    for n in m["order"]:
        if n not in names or n not in Lm: continue
        b = np.array(Image.open(os.path.join(d, Lm[n]["file"])).convert("RGBA")).astype(np.float32)
        if out is None: out = np.zeros_like(b)
        a = b[..., 3:] / 255; out[..., :3] = b[..., :3] * a + out[..., :3] * (1 - a); out[..., 3:] = np.maximum(out[..., 3:], b[..., 3:])
    return out, m

def split(key):
    d = os.path.join(DER, "medic_bun_x_" + key)
    garm, m = composite(d, GARMENT)
    full, _ = composite(d, [l["name"] for l in m["layers"] if not l.get("mask")])
    al = full[..., 3:] / 255; rgb = (full[..., :3] * al + 200 * (1 - al)).astype(np.uint8)
    lab = parse(Image.fromarray(rgb))
    g = garm[..., 3] > 8
    slot = np.full(lab.shape, -1, np.int32); names = list(SLOTS)
    for i, s in enumerate(names): slot[np.isin(lab, [L[n] for n in SLOTS[s]]) & g] = i
    # garment pixels the parser left unlabeled (outlines, seams): take the nearest labeled slot
    un = g & (slot < 0)
    if un.any() and (slot >= 0).any():
        _, idx = cv2.distanceTransformWithLabels((slot < 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        ys, xs = np.nonzero(slot >= 0); lut = np.zeros(idx.max() + 1, np.int32); lut[idx[ys, xs]] = slot[ys, xs]
        slot[un] = lut[idx[un]]
    # one-piece garments (dresses, gowns, rompers, overalls, coveralls, flight suits) are a single DRESS slot: it
    # replaces both top and bottom, since its halves only make sense together
    lbl = m.get("outfitLabel", key); di = names.index("dress"); gsum = max(1, int((slot >= 0).sum()))
    if re.search(UNDERWEAR, lbl + " " + key, re.I):
        pd = os.path.join(d, "parts"); os.makedirs(pd, exist_ok=True)
        Image.fromarray(garm.astype(np.uint8)).save(os.path.join(pd, "underwear.png"))
        json.dump({"slots": {"underwear": int(g.sum())}, "label": lbl, "kind": "underwear"}, open(os.path.join(pd, "parts.json"), "w"), indent=1)
        print(key, "underwear"); return; gsum = max(1, int((slot >= 0).sum()))
    if (slot == di).sum() > 0.6 * gsum or re.search(ONEPIECE, lbl + " " + key, re.I):
        slot[(slot >= 0) & (slot != names.index("acc"))] = di
    else:   # a few dress-labelled pixels in a separates outfit: top above the waist, bottom below
        ys = np.nonzero(slot == names.index("bottom"))[0]; waist = int(np.percentile(ys, 5)) if len(ys) else slot.shape[0] // 2
        yy = np.arange(slot.shape[0])[:, None] * np.ones_like(slot); dm = slot == di
        slot[dm & (yy < waist)] = names.index("top"); slot[dm & (yy >= waist)] = names.index("bottom")
    pd = os.path.join(d, "parts"); os.makedirs(pd, exist_ok=True); info = {}
    for i, s in enumerate(names):
        mk = slot == i
        if mk.sum() < 150: continue
        p = garm.copy(); p[..., 3] = np.where(mk, p[..., 3], 0)
        if s in ("top", "dress"):
            # the top carries its own arms and hands: every outfit was redrawn, so arm positions differ slightly and
            # another outfit's arms would leave gaps. Drawn last, the hand also sits in front of the bottom (hand on hip).
            arm = np.isin(lab, [L["armL"], L["armR"]]) & ~g & (full[..., 3] > 8)
            # plus any figure pixel the shared (armless) body does not cover and the parser missed: that is arm too
            bp = os.path.join(DER, "_body", "body.png")
            if os.path.exists(bp):
                ba = np.array(Image.open(bp))[..., 3] > 8
                yy = np.arange(arm.shape[0])[:, None]; sh = int(0.15 * arm.shape[0])   # below the head
                arm |= ~g & ~ba & (full[..., 3] > 8) & (yy > sh)
            arm = cv2.dilate(arm.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & ~g & (full[..., 3] > 8)
            p[arm] = full[arm]
        Image.fromarray(p.astype(np.uint8)).save(os.path.join(pd, s + ".png")); info[s] = int(mk.sum())
    if os.path.exists(os.path.join(pd, "acc.png")):
        os.remove(os.path.join(pd, "acc.png")); info.pop("acc", None)
        for lb, loc in ACC_LOC.items():
            mk = (lab == L[lb]) & g
            if mk.sum() < 150: continue
            p = garm.copy(); p[..., 3] = np.where(mk, p[..., 3], 0)
            Image.fromarray(p.astype(np.uint8)).save(os.path.join(pd, "acc_" + loc + ".png")); info["acc_" + loc] = int(mk.sum())
    # outer layer: if the "<key>__inner" variation exists (same outfit, jacket removed), the outer layer is what
    # differs between the two in this outfit's top; the inner top is the variation's own top/dress part
    idir = os.path.join(DER, "medic_bun_x_" + key + "__inner")
    if os.path.isdir(idir) and os.path.exists(os.path.join(pd, "top.png")) or (os.path.isdir(idir) and os.path.exists(os.path.join(pd, "dress.png"))):
        ifull, _ = composite(idir, [l["name"] for l in json.load(open(os.path.join(idir, "manifest.json")))["layers"] if not l.get("mask")])
        diff = np.abs(full[..., :3] - ifull[..., :3]).sum(-1) > 60
        src = "top" if os.path.exists(os.path.join(pd, "top.png")) else "dress"
        t = np.array(Image.open(os.path.join(pd, src + ".png"))).astype(np.float32)
        mk = (t[..., 3] > 8) & (diff | (ifull[..., 3] < 8))
        mk = cv2.morphologyEx(mk.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
        o = t.copy(); o[..., 3] = np.where(mk, o[..., 3], 0)
        Image.fromarray(o.astype(np.uint8)).save(os.path.join(pd, "outer.png")); info["outer"] = int(mk.sum()); info["inner"] = key + "__inner"
    json.dump({"slots": info, "label": lbl, "kind": "dress" if "dress" in info else "separates"}, open(os.path.join(pd, "parts.json"), "w"), indent=1)
    print(key, info)

if __name__ == "__main__":
    for k in sys.argv[1:]: split(k)
