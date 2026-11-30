# Location scenes for the life sim (src/assets/backgrounds/LifeScenes.md), generated locally with FLUX.2 klein 4B
# (Apache-2.0). The finished apartment scene is passed as a STYLE reference so every place looks like the same game.
# Writes <n> candidates at 1344x768, upscaled to 1920x1080 JPEG; pick one and copy it into public/assets/backgrounds/life/.
#   python makescene.py <out_stem> "<scene description>" [--n 2] [--seed 1] [--steps 4]
import os, sys, time, argparse, torch
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
STYLE = os.path.join(HERE, "../../../public/assets/backgrounds/life/apartment.jpg")
PRE = "Visual novel background, painted semi-realistic anime style, soft warm lighting, detailed, clean lines, same look as a cozy life-sim game: "
POST = ". No people, no readable text or lettering anywhere (blank signs, blank screens, unlabeled boxes), clean floors, wide 16:9 composition."
COOL = float(os.environ.get("AVATAR_COOLDOWN", "90"))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("scene")
    ap.add_argument("--n", type=int, default=2); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--steps", type=int, default=4)
    ap.add_argument("--style", action="store_true", help="pass the apartment as a style reference (copies its layout: not recommended)"); ap.add_argument("--size", default="1344x768")
    a = ap.parse_args(); W, H = map(int, a.size.split("x"))
    from diffusers import Flux2KleinPipeline
    torch.set_num_threads(2)
    p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16).to("mps")
    ref = None if not a.style else Image.open(STYLE).convert("RGB").resize((W, H))
    for i in range(a.n):
        if i: time.sleep(COOL)
        g = torch.Generator("cpu").manual_seed(a.seed + i)
        kw = dict(prompt=PRE + a.scene + POST, height=H, width=W, num_inference_steps=a.steps, guidance_scale=1.0, generator=g)
        if ref is not None: kw["image"] = [ref]
        im = p(**kw).images[0]
        out = f"{a.out}_c{i}.jpg"; os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
        (im.resize((1920, 1080), Image.LANCZOS) if (W, H) != (1920, 1080) and W / H > 1.5 else im).save(out, quality=90)
        print("wrote", out, flush=True)

if __name__ == "__main__":
    main()
