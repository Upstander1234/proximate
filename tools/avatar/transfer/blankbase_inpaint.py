# Pose-locked blank-base head: FLUX.2 klein INPAINT redraws only the head region (scalp, forehead, temples, ear) of the
# pixel-built base; everything outside the mask is kept byte for byte, so the pose cannot move.
#   SP=<dir with blank_full.png> python blankbase_inpaint.py OUT [--n 3] [--seed 1] [--lora PATH]
import os, sys, argparse, time, numpy as np, torch
from PIL import Image
from scipy import ndimage as ndi
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("--n", type=int, default=3); ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--lora", default=None); ap.add_argument("--strength", type=float, default=0.95); ap.add_argument("--steps", type=int, default=8)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); SP = os.environ["SP"]
img = Image.open(SP + "/blank_full.png").convert("RGB")                        # 479x1024: pixel-built body + painted head, eyes drawn in
eyes = np.array(Image.open(os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../public/avatars/kit/kit_pixie_underwear_n/eyes.webp"))).convert("RGBA"))[:, :, 3] > 40
H, W = 1024, 479; yy, xx = np.mgrid[0:H, 0:W]
# redraw: the whole head above the cheeks, grown a little into the background so the skull outline can be redrawn,
# minus the eyes (and the area around them) and the mouth, which stay exactly as drawn
head = ((xx - 222) / 112.0) ** 2 + ((yy - 125) / 100.0) ** 2 <= 1
head &= yy < 215
keep = ndi.binary_dilation(eyes, iterations=9)
keep |= (xx > 190) & (xx < 250) & (yy > 195)                                    # nose and mouth
mask = head & ~keep
mask = ndi.binary_opening(mask, iterations=1)
Image.fromarray((mask * 255).astype(np.uint8)).save(a.out + "/mask.png")
s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
im2 = img.resize((Ws, Hs), Image.LANCZOS); mk2 = Image.fromarray((mask * 255).astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
PROMPT = ("a smooth bald head: natural rounded skull, forehead and temples in the same pale skin tone as the face, no hair at all, "
          "no hairline, clean thin outline, soft anime shading, matching the face and eyes")
from diffusers import Flux2KleinInpaintPipeline
p = Flux2KleinInpaintPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
if a.lora: p.load_lora_weights(a.lora); p.fuse_lora(lora_scale=1.0)
p.to("mps")
orig = np.array(img).astype(np.float32)
for i in range(a.n):
    g = torch.Generator("cpu").manual_seed(a.seed + i)
    r = p(prompt=PROMPT, image=im2, mask_image=mk2, height=Hs, width=Ws, strength=a.strength, num_inference_steps=a.steps, guidance_scale=1.0, generator=g).images[0]
    r = np.array(r.resize((W, H), Image.LANCZOS)).astype(np.float32)
    m = ndi.gaussian_filter(mask.astype(np.float32), 1.2)[:, :, None]              # soft 1 px join; outside the mask the original is untouched
    out = orig * (1 - m) + r * m
    Image.fromarray(out.round().astype(np.uint8)).save(f"{a.out}/inpaint_s{a.seed + i}.png"); print("saved", i, flush=True); time.sleep(20)
