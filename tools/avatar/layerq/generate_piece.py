#!/usr/bin/env python3
"""Generate candidates for ONE queue job: the locked bare base wearing ONLY the requested piece, drawn from the job's reference image(s).
Output: OUT/<job id>/cand<i>.png (the model's picture, base size), job.json (prompt, seeds, reference). Extraction and gating are separate steps.
  generate_piece.py JOB_ID OUT_DIR [--n 4] [--seed 1] [--steps 4] [--ref-index 0] [--base tools/avatar/base/bare_base_seed2.png]"""
import os, sys, json, time, numpy as np, torch
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
jid, out = a[0], a[1]; N, SEED, STEPS, RI = opt("--n", 4), opt("--seed", 1), opt("--steps", 4), opt("--ref-index", 0)
base_png = opt("--base", R + "/tools/avatar/base/bare_base_seed2.png")
job = next(j for j in (json.loads(l) for l in open(HERE + "/mega_queue.jsonl")) if j["id"] == jid)
refs = job.get("references") or ([job["reference"]] if job.get("reference") else []); REFF = opt("--ref-file", ""); ref = Image.open(REFF if REFF else R + "/" + refs[RI % len(refs)]).convert("RGB"); ref.thumbnail((768, 768))
NOUN = {"top": "t-shirt or top", "bottom": "pair of pants or skirt", "outer": "jacket or outer layer", "dress": "dress", "legwear": "legwear"}
BARE = {"top": "Her legs and hips stay completely bare: draw NO pants, jeans, shorts or skirt.", "bottom": "Her torso, chest and arms stay completely bare: draw NO shirt or top.",
        "outer": "Draw NO shirt, top, pants or skirt under it.", "dress": "", "legwear": "Draw no other clothing."}
sl = job["slot"]; piece = f"only the {NOUN[sl]}" if sl in NOUN else job["piece"]
PROMPT = (f"Dress the character from the first image in {piece} worn in the second image, copying its shape, colour and details. {BARE.get(sl, '')} "
          "Draw no other clothing, no shoes, no accessories, no jewellery, no hair. Everything that is not that one piece stays bare skin exactly as in the first image. "
          "The second image shows only the garment: use it for the garment's shape, colour and details, never for pose or body. The character must stay in EXACTLY the same pose, body outline, shoulder and hip positions, proportions and position in the frame as the first image; only the garment is added on top of her. "
          "Keep the exact same character, bald head, face, body, pose with both arms hanging at her sides, framing, anime art style, clean line art and plain light grey background.")
PROMPT += " " + opt("--extra", "")
src = Image.open(base_png).convert("RGBA"); W, H = src.size; flat = Image.new("RGB", src.size, (236, 236, 236)); flat.paste(src, mask=src.split()[3])
Ws, Hs = (W + 15) // 16 * 16, (H + 15) // 16 * 16; pad = Image.new("RGB", (Ws, Hs), (236, 236, 236)); pad.paste(flat, (0, 0))
os.makedirs(f"{out}/{jid.replace(':', '__')}" + opt("--tag", ""), exist_ok=True); od = f"{out}/{jid.replace(':', '__')}" + opt("--tag", "")
os.environ.setdefault("HF_HUB_OFFLINE", "1")
from diffusers import Flux2KleinPipeline
p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16).to("mps")
for i in range(N):
    if i: time.sleep(5)
    g = torch.Generator("cpu").manual_seed(SEED + i)
    res = p(image=[pad, ref], prompt=PROMPT, height=Hs, width=Ws, num_inference_steps=STEPS, guidance_scale=1.0, generator=g).images[0]
    res.crop((0, 0, W, H)).save(f"{od}/cand{i}.png"); print("cand", i, flush=True)
json.dump({"job": jid, "prompt": PROMPT, "reference": refs[RI % len(refs)], "seeds": [SEED + i for i in range(N)], "base": os.path.relpath(base_png, R), "model": "FLUX.2 klein 4B (Apache-2.0)"}, open(od + "/job.json", "w"), indent=1)
