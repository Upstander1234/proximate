# Stage 2 of the garment transfer: redraw the transferred clothing in the drawing's own style.
#   python harmonize.py <transfer_dir> [--strength 0.5] [--prompt "..."] [--seed 1]
# The transfer (transfer.py) gets shape, position and colour right but the shading is still the source's render. Here an
# anime-style diffusion model (SDXL Animagine, local, Apple GPU) re-renders ONLY the new clothing/skin region, starting
# from the transferred image (img2img inpainting at moderate strength), so the garment keeps its cut, colours and
# registration while line work and shading come out like the rest of the illustration. Face, hair and hands are never
# touched (outside the mask), and the result is split back into the same recolourable layers.
import sys, os, json, argparse, numpy as np, cv2, torch
from PIL import Image
from diffusers import StableDiffusionXLInpaintPipeline, StableDiffusionXLControlNetInpaintPipeline, ControlNetModel

MODEL = "cagliostrolab/animagine-xl-3.1"
CONTROL = "diffusers/controlnet-canny-sdxl-1.0"
_p = {}
IPA = ("h94/IP-Adapter", "sdxl_models", "ip-adapter-plus_sdxl_vit-h.safetensors")  # Apache-2.0
def pipe(control, ref=False):
    k = ("c" if control else "p") + ("r" if ref else "")
    if k not in _p:
        extra = {}
        if ref:  # IP-Adapter Plus needs the ViT-H image encoder shipped in the same repo
            from transformers import CLIPVisionModelWithProjection
            extra["image_encoder"] = CLIPVisionModelWithProjection.from_pretrained(IPA[0], subfolder="models/image_encoder", torch_dtype=torch.float16)
        if control:
            cn = ControlNetModel.from_pretrained(CONTROL, torch_dtype=torch.float16, use_safetensors=True)
            p = StableDiffusionXLControlNetInpaintPipeline.from_pretrained(MODEL, controlnet=cn, torch_dtype=torch.float16, use_safetensors=True, **extra)
        else:
            p = StableDiffusionXLInpaintPipeline.from_pretrained(MODEL, torch_dtype=torch.float16, use_safetensors=True, **extra)
        if ref: p.load_ip_adapter(IPA[0], subfolder=IPA[1], weight_name=IPA[2])
        p.to("mps")
        if not ref: p.enable_attention_slicing()  # slicing swaps out the IP-Adapter attention processors
        _p[k] = p
    return _p[k]

def garment_reference(src_path):
    """The source's clothing alone, on white, cropped: what the model is shown as 'draw this garment'."""
    import sys; sys.path.insert(0, os.path.dirname(__file__))
    from parse import parse, LABELS
    im = Image.open(src_path).convert("RGBA"); lab = parse(im)
    keep = np.isin(lab, [LABELS.index(n) for n in ("upper", "dress", "skirt", "pants", "belt", "scarf")])
    if im.getchannel("A").getextrema()[0] < 250: keep &= np.array(im)[..., 3] > 127
    ys, xs = np.nonzero(keep); rgb = np.array(im.convert("RGB")); rgb[~keep] = 255
    crop = rgb[max(0, ys.min() - 8):ys.max() + 8, max(0, xs.min() - 8):xs.max() + 8]
    h, w = crop.shape[:2]; side = max(h, w); sq = np.full((side, side, 3), 255, np.uint8); sq[(side - h) // 2:(side - h) // 2 + h, (side - w) // 2:(side - w) // 2 + w] = crop
    return Image.fromarray(sq).resize((224, 224), Image.LANCZOS)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("--strength", type=float, default=0.38)
    ap.add_argument("--prompt", default=None); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--out", default=None)
    ap.add_argument("--control", type=float, default=0.55, help="canny ControlNet weight (0 = off): locks seams/buttons so strength can be high")
    ap.add_argument("--chroma", type=float, default=0.85, help="how much of the transferred colour to keep (0..1)")
    ap.add_argument("--skin", action="store_true", help="also redraw the new body skin (bare shoulders, legs)")
    ap.add_argument("--ref", default=None, help="source image: its garment is shown to the model (IP-Adapter) while it redraws")
    ap.add_argument("--ip-scale", type=float, default=0.6, help="how strongly the reference garment steers the redraw")
    a = ap.parse_args(); man = json.load(open(os.path.join(a.dir, "manifest.json")))
    lay = {l["name"]: np.array(Image.open(os.path.join(a.dir, l["file"])).convert("RGBA")) for l in man["layers"]}
    H, W = next(iter(lay.values())).shape[:2]
    comp = np.full((H, W, 3), 200, np.float32)  # neutral grey: a white ground bleeds into edges as a halo
    for n in man["order"]:
        b = lay[n].astype(np.float32); al = b[..., 3:] / 255; comp = b[..., :3] * al + comp * (1 - al)
    meta = json.load(open(os.path.join(a.dir, "_mask.json"))) if os.path.exists(os.path.join(a.dir, "_mask.json")) else None
    region = np.array(Image.open(os.path.join(a.dir, "_region.png"))) > 127  # new garment + new skin, from transfer.py
    cloth = np.zeros((H, W), bool)
    for n in ("top", "bottom"):
        if n in lay: cloth |= lay[n][..., 3] > 40
    if not a.skin: region &= cloth  # skin redraw is opt-in: without a structure lock it invents collars
    mask = cv2.erode(region.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0  # inside the cloth only; the silhouette stays exact
    mask_soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 3)
    # SDXL wants multiples of 8 around 1MP: scale 479x1024 -> 600x1280 (x1.25)
    s = 1.25; Ws, Hs = int(round(W * s / 8) * 8), int(round(H * s / 8) * 8)
    img = Image.fromarray(comp.astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
    mk = Image.fromarray((mask_soft * 255).astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
    label = man.get("outfitLabel", "outfit")
    prompt = a.prompt or f"1girl, solo, standing, {label}, anime illustration, clean line art, cel shading, soft shading, detailed clothing with buttons and seams, fabric folds, masterpiece, best quality, white background"
    neg = "realistic, photo, 3d, render, blurry, lowres, bad anatomy, extra arms, extra hands, deformed, text, watermark, nsfw"
    g = torch.Generator("cpu").manual_seed(a.seed)
    kw = dict(prompt=prompt, negative_prompt=neg, image=img, mask_image=mk, strength=a.strength, num_inference_steps=a.steps, guidance_scale=6.0, width=Ws, height=Hs, generator=g)
    if a.ref:
        kw["ip_adapter_image"] = garment_reference(a.ref)
    if a.control > 0:
        gray = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2GRAY); ed = cv2.Canny(cv2.GaussianBlur(gray, (0, 0), 1.0), 40, 110)
        kw.update(control_image=Image.fromarray(np.stack([ed] * 3, -1)), controlnet_conditioning_scale=a.control)
    P = pipe(a.control > 0, bool(a.ref))
    if a.ref: P.set_ip_adapter_scale(a.ip_scale)
    out = P(**kw).images[0]
    res = np.array(out.resize((W, H), Image.LANCZOS)).astype(np.float32)
    # keep the redrawn lightness (line work, cel shading) but the transferred colour: diffusion drifts hue (teal, pink)
    lab_r = cv2.cvtColor(res.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32); lab_c = cv2.cvtColor(comp.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
    ab = cv2.GaussianBlur(lab_c[..., 1:], (0, 0), 2.0)  # smooth chroma so the old render's colour noise does not come back
    lab_r[..., 1:] = ab * a.chroma + lab_r[..., 1:] * (1 - a.chroma)
    res = cv2.cvtColor(np.clip(lab_r, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32)
    # blend back only inside the mask (soft edge), keep everything else pixel-exact
    blend = comp * (1 - mask_soft[..., None]) + res * mask_soft[..., None]
    od = a.out or a.dir; os.makedirs(od, exist_ok=True)
    Image.fromarray(blend.astype(np.uint8)).save(os.path.join(od, "_harmonized.png"))
    # write back into the layers: garment and skin take the redrawn colour; the redrawn picture already has its own
    # line work there, so generated ink inside the region is dropped
    for n in ("top", "bottom", "skin"):
        if n not in lay: continue
        b = lay[n].copy(); m = (b[..., 3] > 0) & mask
        b[..., :3][m] = blend[m].astype(np.uint8); lay[n] = b
    if "ink" in lay:
        b = lay["ink"].copy(); inner = cv2.erode(region.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0; b[inner & (b[..., 3] > 0), 3] = 0  # keep the outer outline; lay["ink"] = b
    for l in man["layers"]:
        Image.fromarray(lay[l["name"]]).save(os.path.join(od, l["file"]), quality=92)
    if od != a.dir: json.dump(man, open(os.path.join(od, "manifest.json"), "w"), indent=1)
    print("harmonized", od)

if __name__ == "__main__":
    main()
