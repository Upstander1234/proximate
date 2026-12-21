# Export split outfits (splitparts.py) as a DoL-style WARDROBE for the game: public/avatars/wardrobe/
#   <key>/<slot>_<group>.webp  groups: fill (recolours with the slot colour), trim (slot trim colour), line (fixed),
#                              skin (the top's own arms: recolour with skin tone), ink (arm outlines)
#   index.json: { body: "body_mask.webp", slots: [...], items: [{id, outfit, slot, label, variantOf, layers}] }
# Slots, drawn in this order over the hairstyle's own body/head: underwear, legwear, bottom, top | dress, outer,
# then accessories by location (acc_*; any number at once, one per location).
#   python exportwardrobe.py [keys...]   (default: every split outfit)
import os, sys, json, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from splitparts import composite, DER
from transfer import lum
from parse import parse, LABELS
BODY_LABELS = [LABELS.index(n) for n in ("legL", "legR", "armL", "armR", "face")]
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "..", "public", "avatars", "wardrobe")
SLOTS = ["underwear", "legwear", "bottom", "top", "dress", "outer",
         "acc_head", "acc_face", "acc_ears", "acc_nose", "acc_neck", "acc_wrists", "acc_hands", "acc_navel", "acc_waist", "acc_bag"]
GROUPS = {"fill": ("top", "bottom"), "trim": ("toptrim", "bottomtrim"), "line": ("topline", "bottomline", "fixed"), "skin": ("skin", "top", "bottom", "toptrim", "bottomtrim"), "ink": ("ink", "topline", "bottomline")}

def meta(img):
    sel = img[..., 3] > 40
    if sel.sum() < 50: return None
    base = np.median(img[..., :3][sel], 0)
    return {"base": "#%02x%02x%02x" % tuple(int(v) for v in base), "Lb": round(float(lum(img[..., :3][sel].reshape(-1, 1, 3).astype(np.float32)).mean()), 3)}

def export(key, items):
    d = os.path.join(DER, "medic_bun_x_" + key); pj = os.path.join(d, "parts", "parts.json")
    if not os.path.exists(pj): return
    pinfo = json.load(open(pj)); m = json.load(open(os.path.join(d, "manifest.json"))); Lm = {l["name"]: l for l in m["layers"]}
    if pinfo.get("kind") == "accessory":   # extractacc.py: one finished image, drawn as is
        od = os.path.join(OUT, key); os.makedirs(od, exist_ok=True)
        for slot in pinfo["slots"]:
            img = np.array(Image.open(os.path.join(d, "parts", slot + ".png")).convert("RGBA")); md = meta(img)
            if not md: continue
            Image.fromarray(img).save(os.path.join(od, slot + "_item.webp"), "WEBP", quality=90, method=6)
            items.append({"id": f"{key}:{slot}", "outfit": key, "slot": slot, "label": pinfo["label"], "variantOf": None, **({"hidesHair": True} if pinfo.get("hidesHair") else {}),
                          "layers": [{"name": "item", "file": f"{key}/{slot}_item.webp", **md}]})
        return
    garm = composite(d, ("top", "bottom", "fixed", "topline", "bottomline", "toptrim", "bottomtrim"))[0][..., 3] > 8
    # garment layers sometimes hold bits of the original skin (thigh shading, waist): those follow the player's skin tone
    full = composite(d, [l["name"] for l in m["layers"] if not l.get("mask")])[0]; al = full[..., 3:] / 255
    lab = parse(Image.fromarray((full[..., :3] * al + 200 * (1 - al)).astype(np.uint8)))
    bodyPx = np.isin(lab, BODY_LABELS)
    # the parser sometimes calls shaded fabric "arm" or "leg": only pixels that actually look like this outfit's skin
    if "skin" in Lm:
        sb = np.array([int(Lm["skin"]["base"][i:i + 2], 16) for i in (1, 3, 5)], np.float32)
        skinlike = np.abs(full[..., :3] - sb).sum(-1) < 90
        bodyPx &= skinlike
    hidden = set()
    if pinfo.get("inner"): hidden.add("top"); hidden.add("dress")   # the inner-top variation provides the top under the jacket
    od = os.path.join(OUT, key); os.makedirs(od, exist_ok=True)
    for slot in pinfo["slots"]:
        if slot in hidden or slot == "inner" or slot not in SLOTS: continue
        part = np.array(Image.open(os.path.join(d, "parts", slot + ".png")).convert("RGBA"))
        mk = part[..., 3] > 8; garmMk = mk & garm & ~bodyPx; armMk = mk & ~garmMk
        layers = []
        for gname, srcs in GROUPS.items():
            use = garmMk if gname in ("fill", "trim", "line") else armMk
            if slot == "underwear" and gname == "ink": continue
            if not use.any(): continue
            acc = None
            for n in srcs:
                if n not in Lm: continue
                b = np.array(Image.open(os.path.join(d, Lm[n]["file"])).convert("RGBA")).astype(np.float32)
                if acc is None: acc = np.zeros_like(b)
                a = b[..., 3:] / 255; acc[..., :3] = b[..., :3] * a + acc[..., :3] * (1 - a); acc[..., 3:] = np.maximum(acc[..., 3:], b[..., 3:])
            if acc is None: continue
            acc[..., 3] = np.where(use, acc[..., 3], 0)
            if slot == "underwear" and gname == "skin":
                # thigh/waist skin that sat in the underwear's own layers: smooth its shading so it blends with the
                # smoothed body (blotches otherwise show on light skin tones)
                a_ = acc[..., 3:] / 255; w_ = cv2.GaussianBlur(a_, (0, 0), 9)[..., None] + 1e-4
                acc[..., :3] = acc[..., :3] * 0.25 + (cv2.GaussianBlur(acc[..., :3] * a_, (0, 0), 9) / w_) * 0.75
            acc = acc.astype(np.uint8); md = meta(acc)
            if not md: continue
            fn = f"{slot}_{gname}.webp"; Image.fromarray(acc).save(os.path.join(od, fn), "WEBP", quality=88, method=6)
            bind = {"fill": "slot", "trim": "slotTrim", "skin": "skin"}.get(gname)
            layers.append({"name": gname, "file": f"{key}/{fn}", **({"bind": bind} if bind else {}), **md})
        if layers:
            band = garment_band(OUT, layers) if slot in ("bottom", "dress") else None
            items.append({**({"band": band} if band else {}), "id": f"{key}:{slot}", "outfit": key, "slot": slot, "label": pinfo["label"] if slot in ("top", "bottom", "dress", "underwear") else f"{pinfo['label']} ({slot.replace('acc_', '')})",
                          "variantOf": m.get("variantOf", "").replace("medic_bun_x_", "") or None, "layers": layers})

def garment_band(root, layers):
    """Rows [top, bottom] a bottom or dress covers (2026-12-01). The renderer hides the base body's torso and legs in
    that band so only the garment's own legs show: the jeans were drawn on a slimmer pose than the underwear body, and
    its right thigh stuck out beside them in the character editor. Rows count when >= 6 px are opaque."""
    a = None
    for l in layers:
        if l.get("bind") == "skin": continue
        b = np.array(Image.open(os.path.join(root, l["file"])).convert("RGBA"))[..., 3] > 128
        a = b if a is None else a | b
    if a is None: return None
    rows = np.nonzero(a.sum(1) >= 6)[0]
    return [int(rows.min()), int(rows.max()) + 1] if len(rows) else None

def main():
    keys = sys.argv[1:] or sorted(k[len("medic_bun_x_"):] for k in os.listdir(DER) if k.startswith("medic_bun_x_"))
    os.makedirs(OUT, exist_ok=True); ip = os.path.join(OUT, "index.json")
    old = json.load(open(ip)) if os.path.exists(ip) and sys.argv[1:] else {"items": []}
    items = [it for it in old["items"] if it["outfit"] not in keys]
    for k in keys:
        mp = os.path.join(DER, "medic_bun_x_" + k, "manifest.json")
        if os.path.exists(mp) and (json.load(open(mp)).get("qc", {}).get("pass", True) or json.load(open(mp)).get("qc", {}).get("reviewed")): export(k, items)
    # the shared armless body as a mask: the hairstyle's own skin and outlines are clipped to it (arms come with tops)
    body = np.array(Image.open(os.path.join(DER, "_body", "body.png")).convert("RGBA")); mask = body[..., 3] > 8
    mask[:300] = True   # head and hair are never clipped
    mk = np.zeros_like(body); mk[..., 3] = mask * 255; Image.fromarray(mk).save(os.path.join(OUT, "body_mask.webp"), "WEBP", lossless=True)
    json.dump({"width": int(body.shape[1]), "height": int(body.shape[0]), "body": "body_mask.webp", "base": "underwear", "slots": SLOTS, "items": items}, open(ip, "w"))
    from collections import Counter; print(len(items), "items", dict(Counter(i["slot"] for i in items)))

if __name__ == "__main__":
    main()
