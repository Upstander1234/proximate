# New hairstyle by instruction: FLUX.2 klein (local, Apache-2.0) redraws the base with only the hair changed, then
# makehair.py lifts that hair onto the base. The model keeps the base's own face, so there are no glasses frames or
# foreign facial features to clean up (the failure mode of importing hair from a different character's picture).
#   python hairedit.py "short shaggy layered bob" --id medic_shaggy --style shaggy --label "Shaggy" [--seed 1]
import os, time, sys, argparse, subprocess, numpy as np, torch
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from base import load_base
from edit import pipe
HERE = os.path.dirname(os.path.abspath(__file__))
PROMPT = ("Change only her hairstyle to: {hair}. Keep the exact same face, eyes, hair colour, outfit, pose, framing, anime "
          "art style, clean line art and plain light grey background. No glasses, no hat, no hair accessories.")
ap = argparse.ArgumentParser(); ap.add_argument("hair"); ap.add_argument("--id", required=True); ap.add_argument("--style", required=True)
ap.add_argument("--label", required=True); ap.add_argument("--ref", default=None, help="picture whose hairstyle to copy (only the style; colour stays hers)"); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--base", default=None)
a = ap.parse_args()
cfg, man, lay, comp = load_base(a.base); H, W = comp.shape[:2]
al = comp[..., 3:] / 255.0; src = (comp[..., :3] * al + 200 * (1 - al)).astype(np.uint8)
s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
img = Image.fromarray(src).resize((Ws, Hs), Image.LANCZOS)
prompt = PROMPT.format(hair=a.hair); images = img
if a.ref:
    # crop the reference to its upper body so the model reads the hairstyle, not the outfit
    r = Image.open(a.ref).convert("RGB"); r = r.crop((0, 0, r.width, int(r.height * 0.6))); r.thumbnail((768, 768)); images = [img, r]
    prompt = ("Give the character in the first image the hairstyle shown in the second image: " + a.hair + ". Copy ONLY the hairstyle's "
              "shape, length and parting; keep her own pink hair colour, face, eyes, outfit, pose, framing and anime art style, "
              "plain light grey background. Do not copy the second image's hair colour, glasses, face or clothes.")
out = pipe()(image=images, prompt=prompt, height=Hs, width=Ws, num_inference_steps=4, guidance_scale=1.0,
             generator=torch.Generator("cpu").manual_seed(a.seed)).images[0]
p = os.path.join(HERE, "..", "derived", f"_{a.id}_hairsrc.png"); out.save(p)
subprocess.run([sys.executable, os.path.join(HERE, "makehair.py"), p, "--id", a.id, "--style", a.style, "--label", a.label,
                "--license", "generated locally (FLUX.2 klein 4B, Apache-2.0)", "--author", "black-forest-labs/FLUX.2-klein-4B", "--debug"]
               + (["--base", a.base] if a.base else []), check=True)
