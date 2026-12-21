# Last pass on the blank base: low-strength FLUX.2 klein inpaint of the body only (head and neck masked out and untouched),
# to erase the ghost bra/brief lines while keeping the pose.
#   SP=<dir with C3.png> python blankbase_body.py OUT [--strength 0.4] [--n 3] [--seed 1] [--lora PATH]
import os, argparse, time, numpy as np, torch
from PIL import Image
from scipy import ndimage as ndi
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("--strength", type=float, default=0.4); ap.add_argument("--n", type=int, default=3)
ap.add_argument("--seed", type=int, default=1); ap.add_argument("--lora", default=None); ap.add_argument("--steps", type=int, default=12)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); SP = os.environ["SP"]
img = Image.open(SP + "/C3.png").convert("RGB"); arr = np.array(img).astype(np.float32)
H, W = 1024, 479; yy = np.arange(H)[:, None] * np.ones((1, W))
bgc = np.median(np.concatenate([arr[:15, :15].reshape(-1, 3), arr[-15:, -15:].reshape(-1, 3)]), 0)
fg = ndi.binary_fill_holes(np.abs(arr - bgc).sum(2) > 30)
mask = ndi.binary_dilation(fg, iterations=6) & (yy >= 285)                      # body below the chin; the head image is not touched
mask = np.where(yy < 315, mask & (np.abs(yy - 285) < 30) & False, mask) | (mask & (yy >= 315))   # mask starts at y 315, below the collar seam
s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
im2 = img.resize((Ws, Hs), Image.LANCZOS); mk2 = Image.fromarray((mask * 255).astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
PROMPT = ("smooth bare skin over the whole chest, belly, hips and legs: no straps, no bra, no underwear, no waistband lines, no seams, just soft "
          "skin shading in the same pale tone, same pose, same clean thin outline, anime style, plain light grey background")
from diffusers import Flux2KleinInpaintPipeline
p = Flux2KleinInpaintPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
if a.lora: p.load_lora_weights(a.lora); p.fuse_lora(lora_scale=1.0)
p.to("mps")
for i in range(a.n):
    g = torch.Generator("cpu").manual_seed(a.seed + i)
    r = p(prompt=PROMPT, image=im2, mask_image=mk2, height=Hs, width=Ws, strength=a.strength, num_inference_steps=a.steps, guidance_scale=1.0, generator=g).images[0]
    r = np.array(r.resize((W, H), Image.LANCZOS)).astype(np.float32)
    m = ndi.gaussian_filter(mask.astype(np.float32), 1.5)[:, :, None]
    Image.fromarray((arr * (1 - m) + r * m).round().astype(np.uint8)).save(f"{a.out}/body_s{a.seed + i}.png"); print("saved", i, flush=True); time.sleep(20)
