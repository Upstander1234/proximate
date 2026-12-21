# Instruction edit: redraw the BASE itself in a new outfit with an image-editing model (FLUX.2 klein 4B, Apache-2.0,
# local), then import the result through the same-pose route (align.py). Because the model edits the base's own picture,
# pose, face and art style carry over, which is what the align route needs; the inpainting generator (gen.py) has to
# invent clothes inside a mask and tends to keep the old uniform's tones.
#   python edit.py "white double-breasted chef coat, black and white checked chef pants" --key chef --label "Chef whites" \
#       [--n 4] [--seed 1] [--steps 4] [--base bases/medic.json]
# Each candidate is aligned and QC-checked; the best by CLIP prompt match among QC passes is kept.
import os, sys, time, json, argparse, shutil, subprocess, numpy as np, torch
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from base import load_base

# AVATAR_MODEL=qwen swaps in Qwen-Image-Edit-2509 (Apache-2.0, 20B) as a GGUF (AVATAR_QWEN_QUANT, default Q8_0, see qwen_encode) (QuantStack),
# tried 2026-11-30 because klein 4B never makes ankle-length skirts.
BACKEND = os.environ.get("AVATAR_MODEL", "klein")
MODEL = "Qwen/Qwen-Image-Edit-2509" if BACKEND == "qwen" else "black-forest-labs/FLUX.2-klein-4B"
LICENSE = f"Qwen-Image-Edit-2509 {os.environ.get('AVATAR_QWEN_QUANT', 'Q8_0')}, Apache-2.0" if BACKEND == "qwen" else "FLUX.2 klein 4B, Apache-2.0"
INSTR = ("Change only her clothes to: {outfit}. Keep the exact same character, face, hair, pose, hands, framing, "
         "anime art style, clean line art and plain light grey background. Remove every part of the old uniform: no badges, "
         "patches, logos, name tags or cargo pockets unless the new outfit has them. Full outfit clearly visible.")
HERE = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable
COOL = float(os.environ.get("AVATAR_COOLDOWN", "90"))

_p = {}
# Qwen at full quality on a 48 GB Mac, in two phases so the 16.6 GB text encoder and the 21.8 GB Q8_0 transformer are
# never in memory together (both at once hung and force-restarted the Mac on 2026-11-30):
#   1. text encoder only: encode every candidate's prompt + images (and the negative prompt for true CFG), then free it
#   2. transformer (Q8_0 GGUF) + VAE: render each candidate from the stored embeddings, 40 steps, true_cfg 4.0
# (model card settings; the Lightning LoRA is off because it trades quality for speed). Slow by design.
QWEN_STEPS, QWEN_CFG = int(os.environ.get("AVATAR_QWEN_STEPS", "40")), float(os.environ.get("AVATAR_QWEN_CFG", "4.0"))
def move_embeds(d, dev):
    """Move a dict of prompt tensors to a device. encode_prompt returns a None mask when no prompt needed padding; keep
    it None (the first Qwen run crashed calling .to() on it, 2026-11-30; test: transfer/test_move_embeds.py)."""
    return {k: (v.to(dev) if v is not None else None) for k, v in d.items()}

def qwen_encode(jobs):
    """jobs: list of (images, prompt). Returns per-job dicts of CPU embeddings."""
    import gc
    from diffusers import QwenImageEditPlusPipeline
    from diffusers.pipelines.qwenimage.pipeline_qwenimage_edit_plus import calculate_dimensions, CONDITION_IMAGE_SIZE
    p = QwenImageEditPlusPipeline.from_pretrained(MODEL, transformer=None, torch_dtype=torch.bfloat16); p.text_encoder.to("mps")
    out = []
    with torch.no_grad():
        for imgs, prompt in jobs:
            cond = []
            for im in imgs:
                w, h = calculate_dimensions(CONDITION_IMAGE_SIZE, im.size[0] / im.size[1]); cond.append(p.image_processor.resize(im, h, w))
            e, m = p.encode_prompt(prompt=prompt, image=cond, device=torch.device("mps"))
            ne, nm = p.encode_prompt(prompt=" ", image=cond, device=torch.device("mps"))
            out.append(move_embeds(dict(prompt_embeds=e, prompt_embeds_mask=m, negative_prompt_embeds=ne, negative_prompt_embeds_mask=nm), "cpu"))
    p.text_encoder.to("cpu"); del p; gc.collect(); torch.mps.empty_cache()
    return out

def qwen_render_pipe():
    from diffusers import QwenImageEditPlusPipeline, QwenImageTransformer2DModel, GGUFQuantizationConfig
    from huggingface_hub import hf_hub_download
    q = os.environ.get('AVATAR_QWEN_QUANT', 'Q8_0')
    # Q8_0 is safe ONLY in this two-phase mode (transformer alone, about 22 GB under the 28.8 GB MPS cap). Q5 and up never
    # load together with the text encoder; there is no code path that does that any more.
    if q not in ("Q8_0", "Q6_K", "Q5_K_M", "Q4_K_M"): sys.exit(f"unsupported quant {q}")
    g = hf_hub_download("QuantStack/Qwen-Image-Edit-2509-GGUF", f"Qwen-Image-Edit-2509-{q}.gguf")
    tr = QwenImageTransformer2DModel.from_single_file(g, quantization_config=GGUFQuantizationConfig(compute_dtype=torch.bfloat16),
                                                      config=MODEL, subfolder="transformer", torch_dtype=torch.bfloat16)
    p = QwenImageEditPlusPipeline.from_pretrained(MODEL, transformer=tr, text_encoder=None, tokenizer=None, torch_dtype=torch.bfloat16)
    p.to("mps"); return p

def pipe():
    if "p" not in _p and BACKEND == "qwen":
        _p["p"] = qwen_render_pipe()
    if "p" not in _p:
        from diffusers import Flux2KleinPipeline
        p = Flux2KleinPipeline.from_pretrained(MODEL, torch_dtype=torch.bfloat16)
        lora = os.environ.get("AVATAR_LORA")   # style LoRA dir (lora/train_lora.py output); unset = base model
        if lora:
            p.load_lora_weights(lora); p.fuse_lora(lora_scale=float(os.environ.get("AVATAR_LORA_SCALE", "1.0"))); print("lora", lora)
        p.to("mps"); _p["p"] = p
    return _p["p"]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("outfit"); ap.add_argument("--key", required=True); ap.add_argument("--label", required=True)
    ap.add_argument("--n", type=int, default=4); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--steps", type=int, default=4)
    ap.add_argument("--guidance", type=float, default=1.0); ap.add_argument("--base", default=None); ap.add_argument("--keep-cands", action="store_true")
    ap.add_argument("--ref", default=None, help="garment reference picture (refgen.py): the model copies it onto the base")
    ap.add_argument("--from", dest="src", default=None, help="VARIATION mode: start from this derived outfit (its key) and apply the instruction to it")
    a = ap.parse_args()
    time.sleep(COOL)   # cool-down between queue jobs too
    cfg, man, blay, bcomp = load_base(a.base); H, W = bcomp.shape[:2]
    # the base on a plain light grey ground, upscaled so the model works near 1 MP
    start = bcomp
    if a.src:
        # variation of an existing outfit: its own composite is the picture to edit, so pose and everything not named
        # in the instruction carry over
        sd = os.path.join(os.path.dirname(os.path.abspath(a.base or os.path.join(HERE, "../bases/medic.json"))), cfg["outDir"], cfg["idPrefix"] + a.src)
        sm = json.load(open(os.path.join(sd, "manifest.json"))); SL = {l["name"]: l for l in sm["layers"]}
        start = np.zeros_like(bcomp, dtype=np.float32)
        for n in sm["order"]:
            b = np.array(Image.open(os.path.join(sd, SL[n]["file"])).convert("RGBA")).astype(np.float32); al_ = b[..., 3:] / 255
            start[..., :3] = b[..., :3] * al_ + start[..., :3] * (1 - al_); start[..., 3:] = np.maximum(start[..., 3:], b[..., 3:])
    al = start[..., 3:] / 255.0; src = (start[..., :3] * al + 200 * (1 - al)).astype(np.uint8)
    s = (1.0e6 / (H * W)) ** 0.5; Ws, Hs = int(round(W * s / 16) * 16), int(round(H * s / 16) * 16)
    img = Image.fromarray(src).resize((Ws, Hs), Image.LANCZOS)
    prompt = INSTR.format(outfit=a.outfit)
    if a.src:
        prompt = ("Make exactly this change to her outfit: {c}. Keep everything else about the outfit (garments, colours, fabric) "
                  "and the exact same character, face, hair, pose, hands, framing, anime art style, clean line art and plain light "
                  "grey background.").format(c=a.outfit)
        if cfg.get("subject", "1girl") != "1girl": prompt = prompt.replace("her outfit", "his outfit")
    refs = []
    for r in (a.ref or "").split(","):
        if os.path.isdir(r):  # a folder of references (fetchrefs.py): its credits order is best first
            cp = os.path.join(r, "credits.json"); fs = [c["file"] for c in json.load(open(cp))] if os.path.exists(cp) else sorted(os.listdir(r))
            refs += [os.path.join(r, f) for f in fs if f.endswith(".png")]
        elif r: refs.append(r)
    if refs:
        # multi-reference edit: image 1 is the base to keep, image 2 the garment to copy onto her; each candidate
        # gets the next reference, so several versions of the garment are tried
        prompt = prompt.replace("Change only her clothes to: ", "Dress the character from the first image in the exact outfit shown in the second image (") .replace(". Keep the exact", "). Keep the exact", 1)
        # the model otherwise also copies the reference person's hair, glasses and tattoos
        prompt += (" Copy ONLY the clothing from the second image: keep the first image's own short pink hair bun, face and bare skin; "
                   "do not copy the second image's hair, hair colour, glasses, jewellery, tattoos or body.")
    if cfg.get("subject", "1girl") != "1girl": prompt = prompt.replace("her clothes", "his clothes")
    out_root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(a.base or os.path.join(HERE, "../bases/medic.json"))), cfg["outDir"]))
    final_root = os.path.join(out_root, os.environ["AVATAR_OUTSUB"]) if os.environ.get("AVATAR_OUTSUB") else out_root   # test runs: keep results out of derived/
    cdir = os.path.join(out_root, f"_{cfg['idPrefix']}{a.key}_edit"); os.makedirs(cdir, exist_ok=True)
    from gen import clip_score
    best = None; results = []
    def cand_images(i):
        if refs:
            ref = Image.open(refs[i % len(refs)]).convert("RGB"); ref.thumbnail((768, 768)); return [img, ref]
        return [img]
    if BACKEND == "qwen":   # phase 1 for every candidate before the transformer is loaded
        qemb = qwen_encode([(cand_images(i), prompt) for i in range(a.n)])
    for i in range(a.n):
        if i: time.sleep(COOL)   # let the machine cool between images (owner request: slow and cool beats fast and hot)
        g = torch.Generator("cpu").manual_seed(a.seed + i)
        if refs:
            ref = Image.open(refs[i % len(refs)]).convert("RGB"); ref.thumbnail((768, 768)); images = [img, ref]
        else: images = img
        if BACKEND == "qwen":
            E = move_embeds(qemb[i], "mps")
            res = pipe()(image=cand_images(i), height=Hs, width=Ws, num_inference_steps=QWEN_STEPS, true_cfg_scale=QWEN_CFG,
                         generator=g, **E).images[0]
        else:
            res = pipe()(image=images, prompt=prompt, height=Hs, width=Ws, num_inference_steps=a.steps, guidance_scale=a.guidance, generator=g).images[0]
        cp = os.path.join(cdir, f"cand{i}.png"); res.save(cp)
        tmp = os.path.join(cdir, f"aligned{i}")
        r = subprocess.run([PY, os.path.join(HERE, "align.py"), cp, "--key", a.key, "--label", a.label, "--out", tmp,
                            "--license", "generated locally", "--author", MODEL] + (["--base", a.base] if a.base else []),
                           capture_output=True, text=True)
        ok = r.returncode == 0 and os.path.exists(os.path.join(tmp, "manifest.json"))
        q = json.load(open(os.path.join(tmp, "manifest.json"))).get("qc", {}) if ok else {"pass": False, "failed": ["align"]}
        sc = clip_score(res, a.outfit)
        results.append({"ref": os.path.relpath(refs[i % len(refs)], HERE) if refs else None, "seed": a.seed + i, "clip": round(sc, 4), "qc": q.get("pass", False), "failed": q.get("failed", [])})
        print(f"  candidate {i}: clip {sc:.3f} qc {'PASS' if q.get('pass') else 'FAIL ' + ','.join(q.get('failed', []))}", flush=True)
        score = sc + (0 if q.get("pass") else -1)
        if ok and (best is None or score > best[0]): best = (score, i, tmp)
    if best is None: print("no candidate aligned"); sys.exit(1)
    os.makedirs(final_root, exist_ok=True); final = os.path.join(final_root, cfg["idPrefix"] + a.key); shutil.rmtree(final, ignore_errors=True); shutil.copytree(best[2], final)
    mp = os.path.join(final, "manifest.json"); m = json.load(open(mp))
    m["route"] = "edit"
    if a.src: m["variantOf"] = cfg["idPrefix"] + a.src; m["variant"] = a.outfit
    m["provenance"].update({"license": f"generated locally ({LICENSE})", "generator": [MODEL], "prompt": a.outfit, "seed": a.seed + best[1], "reference": results[best[1]]["ref"]})
    m["candidates"] = results; json.dump(m, open(mp, "w"), indent=1)
    if not a.keep_cands:
        for i in range(a.n): shutil.rmtree(os.path.join(cdir, f"aligned{i}"), ignore_errors=True)
    print(cfg["idPrefix"] + a.key, "picked candidate", best[1], "QC", "PASS" if m.get("qc", {}).get("pass") else "FAIL")

if __name__ == "__main__":
    main()
