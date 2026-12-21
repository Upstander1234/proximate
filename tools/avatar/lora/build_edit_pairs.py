#!/usr/bin/env python3
"""Build the edit-LoRA training folder (lora/edit_pairs/) from the outfit renders made by
   MODE=outfits node tools/avatar/sweep.mjs  (files o__<outfit>__s<i>.png and _base__s<i>.png).
Per pair: <name>_base.png (bald base on light grey), <name>_tgt.png (base wearing the whole outfit), <name>_ref.png (the outfit's
original source image, ANY pose), <name>.txt (one of several instruction phrasings; varied captions generalise better).
Gate: an outfit is used only if every one of its single-item renders passed the fit gate (fit_gate.json from sweep_analyze.py).
  build_edit_pairs.py RENDER_DIR GATE_JSON [--out lora/edit_pairs] [--single-dir SWEEP_DIR_OF_ITEMS]"""
import os, sys, json, glob, random, argparse
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
ap = argparse.ArgumentParser(); ap.add_argument("render"); ap.add_argument("gate"); ap.add_argument("--out", default=HERE + "/edit_pairs")
a = ap.parse_args()
BG = (236, 236, 236)
SRC = [R + "/src/assets/avatar-src/outfits", R + "/src/assets/avatar-src/outfits/_other_pose", R + "/tools/avatar/refs/cc0/offpose", R + "/src/assets/avatar-src"]
PHR = [
 "Dress the character from the first image in the exact outfit shown in the second image. Keep the exact same character, face, bald head, body, pose with both arms hanging at her sides, framing, anime art style, clean line art and plain light grey background. Copy ONLY the clothing from the second image: do not copy its hair, glasses, jewellery, tattoos, body or pose.",
 "Put the outfit from the second image onto the character in the first image. Change nothing else: same bald head, face, body, hanging arms, pose, line art and plain light grey background. Take only the garments, never the hair, accessories, skin or pose of the second image.",
 "Change the clothes of the character in the first image to the clothes worn in the second image. The character, bald head, standing pose with arms at the sides, art style and background stay exactly the same.",
 "Edit the first image: replace the character's clothing with the outfit shown in the second image, redrawn to fit her standing pose with arms hanging down. Keep her face, bald head, body proportions, line style and light grey background unchanged.",
 "Transfer only the garments from the reference image (second) to the character (first). Keep her pose with both arms hanging at her sides, her face, bald head and the plain light grey background identical.",
 "Dress her in the outfit from the second picture. Everything except the clothes must remain pixel for pixel the same as the first picture: pose, arms at her sides, bald head, body, background.",
]
gate = set(json.load(open(a.gate)))              # failing item keys, e.g. "loosetee__top"
idx = json.load(open(R + "/public/avatars/wardrobe/index.json"))
parts = {}
for it in idx["items"]:
    if it["slot"] in ("top", "bottom", "dress", "outer", "legwear"): parts.setdefault(it["outfit"], []).append(it["id"].replace(":", "__"))
def ref_for(o):
    m = R + f"/tools/avatar/derived/medic_bun_x_{o}/manifest.json"
    if not os.path.exists(m): return None
    f = json.load(open(m)).get("provenance", {}).get("file")
    if not f: return None
    for d in SRC:
        if os.path.exists(d + "/" + f): return d + "/" + f
    return None
def flat(f):
    im = Image.open(f).convert("RGBA"); c = Image.new("RGB", im.size, BG); c.paste(im, mask=im.split()[3]); return c
os.makedirs(a.out, exist_ok=True); rnd = random.Random(7); n = skipped = 0; why = {}
for f in sorted(glob.glob(a.render + "/o__*__s*.png")):
    o, s = os.path.basename(f)[3:-4].rsplit("__s", 1)
    bad = [k for k in parts.get(o, []) if k in gate]
    ref = ref_for(o)
    if bad or not ref or not os.path.exists(f"{a.render}/_base__s{s}.png"):
        skipped += 1; why[o] = "gate " + ",".join(bad) if bad else ("no reference" if not ref else "no base"); continue
    nm = f"{a.out}/{o}_s{s}"
    flat(f"{a.render}/_base__s{s}.png").save(nm + "_base.png"); flat(f).save(nm + "_tgt.png")
    r = Image.open(ref).convert("RGBA"); c = Image.new("RGB", r.size, (255, 255, 255)); c.paste(r, mask=r.split()[3]); c.save(nm + "_ref.png")
    open(nm + ".txt", "w").write(rnd.choice(PHR)); n += 1
json.dump(why, open(a.out + "/_skipped.json", "w"), indent=1)
print(f"{n} pairs written, {skipped} skipped; reasons:", {v.split()[0]: sum(1 for x in why.values() if x.split()[0] == v.split()[0]) for v in why.values()})
