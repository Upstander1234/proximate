# Strength-limited redraw of the pixel-built blank base: FLUX.2 klein inpaint pipeline with the whole figure masked and a
# denoise strength < 1, so the pose of the init image survives while the style, head and shading are redrawn.
#   SP=<dir with head2.png> python blankbase_i2i.py OUT [--strengths 0.5,0.65,0.8] [--seed 1] [--lora PATH]
import os, argparse, time, numpy as np, torch
from PIL import Image
from scipy import ndimage as ndi
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("--strengths", default="0.5,0.65,0.8"); ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--lora", default=None); ap.add_argument("--steps", type=int, default=12)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); SP = os.environ["SP"]
here = os.path.dirname(os.path.abspath(__file__))
fig = Image.open(SP + "/head2.png").convert("RGBA")
eyes = Image.open(os.path.join(here, "../../../public/avatars/kit/kit_pixie_underwear_n/eyes.webp")).convert("RGBA")
fig.alpha_composite(eyes)
bg = Image.new("RGBA", fig.size, (200, 200, 200, 255)); bg.alpha_composite(fig); init = bg.convert("RGB")
alpha = np.array(fig)[:, :, 3] > 0
mask = ndi.binary_dilation(ndi.binary_fill_holes(alpha), iterations=14)          # the figure plus a margin for the new silhouette
W, H = 479, 1024; s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
im2 = init.resize((Ws, Hs), Image.LANCZOS); mk2 = Image.fromarray((mask * 255).astype(np.uint8)).resize((Ws, Hs), Image.LANCZOS)
PROMPT = ("a bald, bare, smooth mannequin-like anime figure in a relaxed three-quarter pose: head turned slightly and tilted, arms hanging "
          "behind her back, soft shading, clean thin outline, pale skin, same face, eyes and brows, plain light grey background, no hair, no clothing")
from diffusers import Flux2KleinInpaintPipeline
p = Flux2KleinInpaintPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
if a.lora: p.load_lora_weights(a.lora); p.fuse_lora(lora_scale=1.0)
p.to("mps")
for i, st in enumerate(float(x) for x in a.strengths.split(",")):
    g = torch.Generator("cpu").manual_seed(a.seed + i)
    r = p(prompt=PROMPT, image=im2, mask_image=mk2, height=Hs, width=Ws, strength=st, num_inference_steps=a.steps, guidance_scale=1.0, generator=g).images[0]
    r.resize((W, H), Image.LANCZOS).save(f"{a.out}/i2i_str{st:.2f}.png"); print("saved", st, flush=True); time.sleep(20)
