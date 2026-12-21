# Re-pose a generated blank base onto the original pose with FLUX.2 klein (two-image edit): image 1 = the figure to keep
# (look, face, bald head), image 2 = the original art that defines pose, proportions and framing.
#   SP=<dir> python blankbase_pose.py OUT BASE.png [--n 3] [--seed 1] [--lora PATH]
import os, sys, argparse, time, numpy as np, torch
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("base"); ap.add_argument("--n", type=int, default=3)
ap.add_argument("--seed", type=int, default=1); ap.add_argument("--lora", default=None); ap.add_argument("--steps", type=int, default=4)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
K = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../public/avatars/kit/kit_halfup_underwear_n/")) + "/"
base = Image.new("RGBA", (479, 1024), (0, 0, 0, 0))
for n in ["skin", "top", "fixed", "hair", "eyes", "ink"]: base.alpha_composite(Image.open(K + n + ".webp").convert("RGBA"))
bg = Image.new("RGBA", base.size, (200, 200, 200, 255)); bg.alpha_composite(base); pose = bg.convert("RGB")
W, H = 479, 1024; s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
look = Image.open(a.base).convert("RGB").resize((Ws, Hs), Image.LANCZOS); pose = pose.resize((Ws, Hs), Image.LANCZOS)
PROMPT = ("Redraw the bald, bare, smooth mannequin-like figure from the first image so that it stands in EXACTLY the pose of the figure in the "
          "second image: same head tilt and turn, same shoulders, arms hanging behind her back exactly as in the second image, same hips, same "
          "legs, same body proportions, same size and same position in the frame. Keep the first image's bald head, its face, soft shading, skin tone, "
          "anime art style and plain light grey background. Do not copy the second image's hair or underwear.")
from diffusers import Flux2KleinPipeline
p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
if a.lora: p.load_lora_weights(a.lora); p.fuse_lora(lora_scale=1.0)
p.to("mps")
for i in range(a.n):
    g = torch.Generator("cpu").manual_seed(a.seed + i)
    r = p(image=[look, pose], prompt=PROMPT, height=Hs, width=Ws, num_inference_steps=a.steps, guidance_scale=1.0, generator=g).images[0]
    r.save(f"{a.out}/pose_s{a.seed + i}.png"); print("saved", i, flush=True); time.sleep(20)
