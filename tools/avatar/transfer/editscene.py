# Edit a finished backdrop with an instruction, locally with FLUX.2 klein 4B (Apache-2.0), e.g. to repair one wrong
# detail in an otherwise good painting. Writes <n> candidates at the source's 16:9 size, upscaled to 1920x1080 JPEG.
#   python editscene.py <in.jpg> <out_stem> "<instruction>" [--n 3] [--seed 1] [--steps 4]
import os, sys, time, argparse, torch
from PIL import Image
COOL = float(os.environ.get("AVATAR_COOLDOWN", "60"))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("out"); ap.add_argument("instr")
    ap.add_argument("--n", type=int, default=3); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--steps", type=int, default=4)
    ap.add_argument("--size", default="1344x768")
    a = ap.parse_args(); W, H = map(int, a.size.split("x"))
    from diffusers import Flux2KleinPipeline
    torch.set_num_threads(2)
    p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16).to("mps")
    ref = Image.open(a.src).convert("RGB").resize((W, H), Image.LANCZOS)
    for i in range(a.n):
        if i: time.sleep(COOL)
        g = torch.Generator("cpu").manual_seed(a.seed + i)
        im = p(prompt=a.instr, image=[ref], height=H, width=W, num_inference_steps=a.steps, guidance_scale=1.0, generator=g).images[0]
        out = f"{a.out}_c{i}.jpg"; os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
        im.resize((1920, 1080), Image.LANCZOS).save(out, quality=90); print("wrote", out, flush=True)

if __name__ == "__main__":
    main()
