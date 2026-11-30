# Garment reference pictures for the edit route: draws each catalog outfit alone (no person) so edit.py --ref can show
# the model a concrete garment instead of only a sentence. Drawn locally with FLUX.2 klein 4B (Apache-2.0).
#   python refgen.py ../catalog/female_outfits.txt [--only key1,key2] [--seed 7]
# Writes ../refs/<key>.png; existing files are kept.
import os, sys, argparse, torch
sys.path.insert(0, os.path.dirname(__file__))
from edit import pipe
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "refs")
TEMPLATE = ("Fashion catalog flat lay illustration of a women's outfit, front view, laid out top above bottom: {outfit}. "
            "Clean anime line art with flat cel shading, plain light grey background, no person, no mannequin, no text.")

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("catalog"); ap.add_argument("--only", default=""); ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args(); os.makedirs(OUT, exist_ok=True); only = set(filter(None, a.only.split(",")))
    for line in open(a.catalog):
        line = line.strip()
        if not line or line.startswith("#"): continue
        outfit, key, _ = line.split("|")
        if only and key not in only: continue
        dst = os.path.join(OUT, key + ".png")
        if os.path.exists(dst): continue
        g = torch.Generator("cpu").manual_seed(a.seed)
        pipe()(prompt=TEMPLATE.format(outfit=outfit), height=1024, width=768, num_inference_steps=4, guidance_scale=1.0, generator=g).images[0].save(dst)
        print("ref", key, flush=True)

if __name__ == "__main__":
    main()
