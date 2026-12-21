#!/usr/bin/env python3
"""Mask-based piece generation: Animagine XL 3.1 inpaints ONLY inside a region of the locked base; IP-Adapter Plus carries the
garment reference. Everything outside the mask is the original base, pixel for pixel.
  inpaint_piece.py BASE_RGBA GARMENT_REF OUT_DIR --rows 0.235,0.60 --prompt "..." [--n 4 --seed 1 --ipw 0.8 --steps 28 --grow 28 --strength 1.0]"""
import sys, os, numpy as np, cv2, torch
from PIL import Image
a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
os.environ.setdefault("HF_HUB_OFFLINE", "1"); out = a[2]; os.makedirs(out, exist_ok=True)
r0, r1 = [float(v) for v in opt("--rows", "0.235,0.60").split(",")]; N, SEED, IPW, STEPS, GROW = opt("--n", 4), opt("--seed", 1), opt("--ipw", 0.8), opt("--steps", 28), opt("--grow", 28)
prompt = opt("--prompt", "1girl, bald, white oversized t-shirt, short sleeves, anime style, clean line art, flat colors")
base = Image.open(a[0]).convert("RGBA"); W, H = base.size; flat = Image.new("RGB", base.size, (236, 236, 236)); flat.paste(base, mask=base.split()[3])
al = (np.asarray(base)[..., 3] > 128).astype(np.uint8)
m = cv2.dilate(al, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * GROW + 1, 2 * GROW + 1))); m[:int(H * r0)] = 0; m[int(H * r1):] = 0
MF = opt("--mask-file", "")
if MF:   # garment-shaped mask (e.g. a traced silhouette), grown a little, never above --top (chin) so a collar cannot climb the neck
    mf = (np.asarray(Image.open(MF).convert("L").resize((W, H))) > 127).astype(np.uint8); mf[:int(H * opt("--top", 0.26))] = 0
    m = cv2.dilate(mf, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * opt("--mgrow", 6) + 1,) * 2))
Image.fromarray(m * 255).save(out + "/mask.png")
S = 1.5; w, h = int(W * S) // 8 * 8, int(H * S) // 8 * 8
from diffusers import StableDiffusionXLInpaintPipeline
p = StableDiffusionXLInpaintPipeline.from_pretrained("cagliostrolab/animagine-xl-3.1", torch_dtype=torch.float16).to("mps")
p.load_ip_adapter("h94/IP-Adapter", subfolder="sdxl_models", weight_name="ip-adapter-plus_sdxl_vit-h.safetensors", image_encoder_folder="models/image_encoder"); p.set_ip_adapter_scale(IPW)
ref = Image.open(a[1]).convert("RGB")
img, msk = flat.resize((w, h), Image.LANCZOS), Image.fromarray(m * 255).resize((w, h), Image.NEAREST)
soft = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.5)[..., None]
for i in range(N):
    g = torch.Generator("cpu").manual_seed(SEED + i)
    res = p(prompt=prompt, negative_prompt="v-neck, collar, tag, label, pants, jeans, shorts, skirt, underwear, hair, text, watermark, lowres, bad anatomy", image=img, mask_image=msk, ip_adapter_image=ref,
            height=h, width=w, num_inference_steps=STEPS, guidance_scale=6.0, strength=opt("--strength", 1.0), generator=g).images[0]
    R = np.asarray(res.resize((W, H), Image.LANCZOS)).astype(np.float32)
    comp = np.asarray(flat).astype(np.float32) * (1 - soft) + R * soft
    Image.fromarray(comp.clip(0, 255).astype(np.uint8)).save(f"{out}/cand{i}.png"); print("cand", i, flush=True)
