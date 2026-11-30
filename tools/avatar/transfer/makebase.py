# Turn one opaque character illustration into a new recolourable BASE (a sprite family), the way the medic base is built:
# separate layers for skin, eyes, hair, top, bottom and a fixed layer for everything that must not recolour
# (shoes, accessories, eye whites). The editor discovers it automatically from src/avatar/sprites/<id>/manifest.json.
#   python makebase.py <image> --id masc_spiky --family masc --family-label "Paramedic (illustrated, masculine)" \
#       --hair-style spiky --hair-label "Spiky" --outfit-kind polkashirt --outfit-label "Polka-dot shirt and cargos" \
#       [--out src/avatar/sprites/<id>] [--license owner-supplied --author ... --source-url ...]
import os, sys, json, argparse, datetime, colorsys, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from parse import parse, LABELS
from align import figure_mask
from transfer import lum

L = {n: i for i, n in enumerate(LABELS)}
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))

def hue_sat(rgb):
    hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
    return hsv[..., 0] * 2.0, hsv[..., 1] / 255.0, hsv[..., 2] / 255.0

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("src")
    for k in ("id", "family", "family-label", "hair-style", "hair-label", "outfit-kind", "outfit-label"): ap.add_argument("--" + k, required=True)
    ap.add_argument("--out", default=None); ap.add_argument("--license", default="owner-supplied"); ap.add_argument("--author", default=""); ap.add_argument("--source-url", default="")
    a = ap.parse_args(); out = a.out or os.path.join(ROOT, "src/avatar/sprites", a.id)
    img = np.array(Image.open(a.src).convert("RGB")); H, W = img.shape[:2]
    lab = parse(Image.fromarray(img)); fg = figure_mask(img, lab)
    is_ = lambda *names: np.isin(lab, [L[n] for n in names]) & fg
    hair = is_("hair", "hat")
    top = is_("upper", "dress", "scarf")
    bottom = is_("pants", "skirt", "belt")
    shoes = is_("shoeL", "shoeR", "bag", "sunglasses")
    skin = is_("face", "armL", "armR", "legL", "legR")
    # eyes: inside the face, pixels whose hue is far from the skin's own hue and clearly saturated (the irises)
    h, s, v = hue_sat(img); face = is_("face")
    fh = np.median(h[face & (s > 0.15)]) if (face & (s > 0.15)).any() else 20.0
    dh = np.minimum(np.abs(h - fh), 360 - np.abs(h - fh))
    eyes = face & (dh > 45) & (s > 0.18) & (v > 0.15)
    eyes = cv2.morphologyEx(eyes.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
    n, cc, st, _ = cv2.connectedComponentsWithStats(eyes.astype(np.uint8), 8)  # the two biggest blobs are the irises
    keep = (np.argsort(-st[1:, 4])[:2] + 1) if n > 1 else []
    eyes = np.isin(cc, keep) & eyes
    skin &= ~eyes
    # an undershirt (large white/grey region inside the top) is its own fixed piece: recolouring it with the shirt
    # turns a white tee pink. The pattern's own small white dots stay with the shirt (size test).
    pale = top & (s < 0.12) & (v > 0.7)
    n2, c2, s2, _ = cv2.connectedComponentsWithStats(pale.astype(np.uint8), 8)
    under = np.isin(c2, [i for i in range(1, n2) if s2[i, 4] > 1500]); under = cv2.morphologyEx(under.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0
    under &= top; top &= ~under
    # unlabelled figure pixels coloured like the skin (an arm the parser missed) join the skin
    sk_h = np.median(h[skin & (s > 0.1)]); sk_s = np.median(s[skin]); sk_v = np.median(v[skin])
    near_skin = fg & ~(hair | top | bottom | skin | eyes | shoes | under) & (np.minimum(np.abs(h - sk_h), 360 - np.abs(h - sk_h)) < 18) & (np.abs(s - sk_s) < 0.2) & (v > sk_v - 0.35)
    skin |= near_skin
    # anything in the figure the parser left out (outline pixels, accessories) is fixed, non-recolouring art
    fixed = fg & ~(hair | top | bottom | skin | eyes) | shoes | under
    layers_m = {"skin": skin, "eyes": eyes, "bottom": bottom, "top": top, "fixed": fixed, "hair": hair}
    order = ["skin", "eyes", "bottom", "top", "fixed", "hair"]
    # soft edge: alpha from the matte, blurred 0.7 px so the silhouette is not stair-stepped
    alpha = (cv2.GaussianBlur(fg.astype(np.float32), (0, 0), 0.7) * 255).astype(np.uint8)
    os.makedirs(out, exist_ok=True); layers = []
    for name in order:
        m = layers_m[name]
        if not m.any(): continue
        o = np.zeros((H, W, 4), np.uint8); o[..., :3] = img; o[..., 3] = np.where(m, alpha, 0)
        Image.fromarray(o).save(os.path.join(out, name + ".webp"), lossless=True)
        sel = m & (alpha > 200); base = img[sel].mean(0)
        layers.append({"name": name, "file": name + ".webp", "base": "#%02x%02x%02x" % tuple(int(x) for x in base),
                       "Lb": round(float(lum(img[sel].reshape(-1, 1, 3)).mean()), 3), "pixels": int(m.sum())})
    names = [l["name"] for l in layers]
    ys, xs = np.nonzero(fg)
    man = {"id": a.id, "label": f"{a.family_label.split(' (')[0]} ({a.hair_label})", "width": W, "height": H,
           "bind": {k: v for k, v in {"hair": "hair", "skin": "skin", "eyes": "eyes", "top": "upper", "bottom": "lower"}.items() if k in names},
           "order": [n_ for n_ in order if n_ in names],
           # full-body art: fit the figure's height to the frame (the medic base is a closer, cropped framing)
           "framing": {"left": "10%", "bottom": "0%", "height": "100%"}, "overlay": None,
           "family": a.family, "familyLabel": a.family_label, "hairStyle": a.hair_style, "hairLabel": a.hair_label, "glasses": False,
           "outfitKind": a.outfit_kind, "outfitLabel": a.outfit_label,
           "figureBox": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
           "provenance": {"license": a.license, "author": a.author, "sourceUrl": a.source_url, "file": os.path.basename(a.src), "added": datetime.date.today().isoformat()},
           "layers": layers}
    json.dump(man, open(os.path.join(out, "manifest.json"), "w"), indent=2)
    print(a.id, {l["name"]: l["pixels"] for l in layers})

if __name__ == "__main__":
    main()
