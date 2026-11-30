# Prompt-to-outfit: draw a NEW outfit onto a base from a text description (and optionally a garment picture), locally,
# with no external service. The base's head, hands and body outline are locked; only the chosen clothing area is
# redrawn, so the result is pixel-registered to the base and goes straight into the kit.
#   python gen.py "red flannel shirt with rolled sleeves, black jeans" --key flannel --label "Flannel and jeans" \
#       [--area full|top|bottom] [--ref garment.png] [--n 4] [--base bases/medic.json] [--seed 1]
# Quality levers built in: the body is cropped and drawn at ~1 MP (the full 479x1024 sprite would be drawn at the
# model's minimum size, smearing buttons and fingers); several candidates are drawn and the best one is kept, scored by
# CLIP prompt match and the automatic QC gate.
import os, sys, json, argparse, datetime, numpy as np, cv2, torch
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from base import load_base
from transfer import lum
import harmonize as HM

TEMPLATE = "{subject}, solo, standing, {outfit}, anime illustration, clean line art, cel shading, detailed clothing with buttons and seams, fabric folds, masterpiece, best quality, plain grey background"
NEG = "realistic, photo, 3d, render, blurry, lowres, bad anatomy, extra arms, extra hands, deformed, text, watermark, logo, nsfw, nude, skin showing on torso"

_clip = {}
def clip_score(img, text):
    from transformers import CLIPModel, CLIPProcessor
    if not _clip:
        _clip["m"] = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").eval(); _clip["p"] = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
    inp = _clip["p"](text=[text], images=img, return_tensors="pt", padding=True)
    with torch.no_grad(): o = _clip["m"](**inp)
    return float(torch.nn.functional.cosine_similarity(o.image_embeds, o.text_embeds).item())

def area_mask(cfg, blay, area):
    gl = cfg["garmentLayers"]; names = (gl["top"] + gl["bottom"]) if area == "full" else gl[area]
    m = np.zeros(blay[cfg["skinLayer"]].shape[:2], bool)
    for n in names:
        if n in blay: m |= blay[n][..., 3] > 40
    return m

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("outfit", help="what she/he is wearing, e.g. 'red flannel shirt, black jeans'")
    ap.add_argument("--key", required=True); ap.add_argument("--label", required=True); ap.add_argument("--area", default="full", choices=["full", "top", "bottom"])
    ap.add_argument("--ref", default=None, help="optional garment picture to steer the design (IP-Adapter)"); ap.add_argument("--ip-scale", type=float, default=0.5)
    ap.add_argument("--n", type=int, default=4, help="candidates to draw; the best is kept"); ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--strength", type=float, default=0.95); ap.add_argument("--control", type=float, default=0.5); ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--base", default=None); ap.add_argument("--out", default=None)
    a = ap.parse_args()
    cfg, man, blay, bcomp = load_base(a.base); H, W = bcomp.shape[:2]
    a.id = cfg["idPrefix"] + a.key; out_dir = a.out or os.path.join(cfg["outDir"], a.id)
    mask = area_mask(cfg, blay, a.area)
    keep = np.zeros((H, W), bool)  # never redrawn: head layers and the base's skin (face, hands)
    for n in cfg["headLayers"]: keep |= blay[n][..., 3] > 40
    keep |= blay[cfg["skinLayer"]][..., 3] > 40
    mask &= ~keep
    # init: the base with the old garment flattened to its mean tone, so the model is not anchored to the uniform's design
    comp = np.full((H, W, 3), 200, np.float32); al = bcomp[..., 3:] / 255.0; comp = bcomp[..., :3] * al + comp * (1 - al)
    init = comp.copy(); init[mask] = cv2.GaussianBlur(comp, (0, 0), 12)[mask] * 0.5 + 128 * 0.5
    # control: only the body OUTLINE and the locked parts' edges (not the uniform's seams), so any garment fits the shape
    sil = (bcomp[..., 3] > 40).astype(np.uint8) * 255
    ctrl = np.maximum(cv2.Canny(sil, 50, 150), cv2.Canny(cv2.cvtColor(comp.astype(np.uint8), cv2.COLOR_RGB2GRAY), 40, 110) * (cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0))
    # crop to the body below the head and draw it at ~1 MP
    ys, xs = np.nonzero(mask); y0, y1 = max(0, ys.min() - 24), min(H, ys.max() + 24); x0, x1 = max(0, xs.min() - 24), min(W, xs.max() + 24)
    ch, cw = y1 - y0, x1 - x0; s = (1.0e6 / (ch * cw)) ** 0.5
    Ws, Hs = int(round(cw * s / 8) * 8), int(round(ch * s / 8) * 8)
    crop = lambda im: im[y0:y1, x0:x1]
    img = Image.fromarray(crop(init).astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
    mk = Image.fromarray((cv2.GaussianBlur(crop(mask).astype(np.float32), (0, 0), 1.5) * 255).astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
    cim = Image.fromarray(np.stack([crop(ctrl)] * 3, -1)).resize((Ws, Hs), Image.NEAREST)
    prompt = TEMPLATE.format(subject=cfg.get("subject", "1girl"), outfit=a.outfit)
    P = HM.pipe(True, bool(a.ref))
    if a.ref: P.set_ip_adapter_scale(a.ip_scale)
    from qc import check
    best = None; tmp = out_dir + "_cand"; results = []
    for i in range(a.n):
        g = torch.Generator("cpu").manual_seed(a.seed + i)
        kw = dict(prompt=prompt, negative_prompt=NEG, image=img, mask_image=mk, control_image=cim, controlnet_conditioning_scale=a.control,
                  strength=a.strength, num_inference_steps=a.steps, guidance_scale=6.5, width=Ws, height=Hs, generator=g)
        if a.ref: kw["ip_adapter_image"] = HM.garment_reference(a.ref)
        res = np.array(P(**kw).images[0].resize((cw, ch), Image.LANCZOS)).astype(np.float32)
        full = comp.copy(); m3 = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.8)[..., None]
        full[y0:y1, x0:x1] = res * m3[y0:y1, x0:x1] + comp[y0:y1, x0:x1] * (1 - m3[y0:y1, x0:x1])
        write_layers(tmp, cfg, man, blay, full, mask, a, i)
        q = check(tmp); sc = clip_score(Image.fromarray(full[y0:y1, x0:x1].astype(np.uint8)), a.outfit)
        score = sc + (0 if q["pass"] else -1.0)
        results.append({"seed": a.seed + i, "clip": round(sc, 4), "qc": q["pass"], "failed": q["failed"]})
        Image.fromarray(full.astype(np.uint8)).save(os.path.join(os.path.dirname(out_dir), f"_{a.id}_cand{i}.png"))
        print(f"  candidate {i}: clip {sc:.3f} qc {'PASS' if q['pass'] else 'FAIL ' + ','.join(q['failed'])}", flush=True)
        if best is None or score > best[0]: best = (score, i, full.copy())
    write_layers(out_dir, cfg, man, blay, best[2], mask, a, best[1], results)
    q = check(out_dir); mp = os.path.join(out_dir, "manifest.json"); m = json.load(open(mp)); m["qc"] = q; json.dump(m, open(mp, "w"), indent=1)
    import shutil; shutil.rmtree(tmp, ignore_errors=True)
    print(a.id, "picked candidate", best[1], "QC", "PASS" if q["pass"] else "FAIL " + ",".join(q["failed"]))

def write_layers(d, cfg, man, blay, full, mask, a, idx, results=None):
    """Split the drawn picture back into the base's recolourable layers: the redrawn area becomes top/bottom (split at the
    base's own top/bottom boundary), everything else is the base's own layers."""
    H, W = mask.shape; gl = cfg["garmentLayers"]
    btop = np.zeros((H, W), bool)
    for n in gl["top"]:
        if n in blay: btop |= blay[n][..., 3] > 40
    top_m = mask & btop; bot_m = mask & ~btop
    def rgba(m, rgb):
        o = np.zeros((H, W, 4), np.uint8); o[..., :3] = rgb; o[..., 3] = np.where(m, 255, 0); return o
    ink = blay[cfg["inkLayer"]].copy(); ink[mask, 3] = 0  # the drawn garment carries its own line work
    out = {cfg["skinLayer"]: blay[cfg["skinLayer"]], "bottom": rgba(bot_m, full.astype(np.uint8)), "top": rgba(top_m, full.astype(np.uint8)), cfg["inkLayer"]: ink}
    for n in cfg["headLayers"]: out[n] = blay[n]
    keep_fixed = [n for n in man["order"] if n not in out and n not in gl["top"] + gl["bottom"]]
    for n in keep_fixed:
        if n in blay: f = blay[n].copy(); f[mask, 3] = 0; out[n] = f
    order = [cfg["skinLayer"], "bottom", "top"] + keep_fixed + cfg["headLayers"] + [cfg["inkLayer"]]
    os.makedirs(d, exist_ok=True); layers = []
    for n in order:
        b = out[n]; sel = b[..., 3] > 200
        if not (b[..., 3] > 0).any(): continue
        Image.fromarray(b).save(os.path.join(d, n + ".webp"), lossless=True)
        base_c = b[..., :3][sel].reshape(-1, 3).mean(0) if sel.any() else np.array([128, 128, 128])
        layers.append({"name": n, "file": n + ".webp", "base": "#%02x%02x%02x" % tuple(int(x) for x in base_c),
                       "Lb": round(float(lum(b[..., :3][sel].reshape(-1, 1, 3)).mean()) if sel.any() else 0.5, 3), "pixels": int((b[..., 3] > 0).sum())})
    names = [l["name"] for l in layers]
    m = dict(man); m.update({"id": a.id, "label": f"{cfg['labelPrefix']} ({a.label})", "base": cfg["id"],
        "bind": {k: v for k, v in cfg["bind"].items() if k in names}, "order": [n for n in order if n in names], "overlay": None,
        "outfitKind": "x_" + a.key, "outfitLabel": a.label, "method": "generate", "layers": layers,
        "provenance": {"license": "generated locally", "generator": [HM.MODEL, HM.CONTROL] + ([HM.IPA[0]] if a.ref else []), "prompt": a.outfit,
                       "reference": os.path.basename(a.ref) if a.ref else None, "seed": a.seed + idx, "added": datetime.date.today().isoformat()}})
    if results is not None: m["candidates"] = results
    json.dump(m, open(os.path.join(d, "manifest.json"), "w"), indent=1)

if __name__ == "__main__":
    main()
