# Generate candidates for the blank base (bald, bare, featureless mannequin body, same pose) with FLUX.2 klein.
#   python blankbase.py OUT_DIR [--n 3] [--seed 1] [--lora PATH]
# Inputs: A = the stored underwear art flattened on grey (face, pose and shading come from it), B = the pixel-built candidate
# (tools/avatar/base/*WIP.py) given as a second chance when A keeps hair. Candidates are only saved; picking is done by eye.
import os, sys, argparse, time, numpy as np, torch
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("--n", type=int, default=3); ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--lora", default=None); ap.add_argument("--inputs", default="A,B"); ap.add_argument("--steps", type=int, default=4)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
SP = os.environ["SP"]; K = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../public/avatars/kit/kit_halfup_underwear_n/"))+"/"
def flat(path_or_layers):
    base = Image.new("RGBA", (479, 1024), (0, 0, 0, 0))
    for n in path_or_layers: base.alpha_composite(Image.open(K + n + ".webp").convert("RGBA"))
    bg = Image.new("RGBA", base.size, (200, 200, 200, 255)); bg.alpha_composite(base); return bg.convert("RGB")
srcs = {"A": flat(["skin", "top", "fixed", "hair", "eyes", "ink"]), "B": Image.open(SP + "/blank_full.png").convert("RGB")}
W, H = 479, 1024; s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
PROMPT = ("Redraw this character as a clean blank base figure: remove ALL hair so the head is smooth and bald with a natural rounded "
          "skull and forehead, and remove the bra and briefs so the whole body is smooth bare skin with soft shading and no clothing "
          "of any kind, no underwear lines, no anatomical detail (like a smooth featureless mannequin figure). Keep exactly the same "
          "face, eyes, eyebrows and mouth, the same skin tone, the same pose with arms hanging behind her, the same framing, the same "
          "anime art style, clean line art and the plain light grey background.")
from diffusers import Flux2KleinPipeline
p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
if a.lora: p.load_lora_weights(a.lora); p.fuse_lora(lora_scale=1.0); print("lora", a.lora)
p.to("mps")
for k in a.inputs.split(","):
    img = srcs[k].resize((Ws, Hs), Image.LANCZOS)
    for i in range(a.n):
        g = torch.Generator("cpu").manual_seed(a.seed + i)
        r = p(image=img, prompt=PROMPT, height=Hs, width=Ws, num_inference_steps=a.steps, guidance_scale=1.0, generator=g).images[0]
        r.save(f"{a.out}/{k}_{'lora' if a.lora else 'base'}_s{a.seed + i}.png"); print("saved", k, i, flush=True); time.sleep(20)
