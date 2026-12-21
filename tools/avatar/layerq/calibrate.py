#!/usr/bin/env python3
"""Calibrate the base-preservation tolerances (docs/art-brief/AVATAR_LAYER_PLAN.md) from the model's own no-op noise.
Canonical reference = the original base, never an encoded copy. Two noise sources are measured against it:
  vae : encode+decode the base through FLUX.2 klein's VAE only (floor of any generated image)
  edit: N full no-op edits ("keep everything exactly the same") through the pipeline, different seeds, as generation runs
Per run: LAB dE over figure pixels (99.0/99.5/99.9 percentiles), translation (phase correlation, px), and the connected components of
dE > 15 (count, largest area). Writes OUT/calibration.json with the distributions and the proposed tolerances (1.5x the 99.5th percentile
of the pooled no-op dE, 99.5th percentile of the shift and of the largest blob). The 1.5x factor is a starting heuristic, not a guarantee.
  calibrate.py BASE_RGBA_PNG OUT_DIR [--edits 12] [--vae 50] [--steps 4]"""
import os, sys, json, time, numpy as np, cv2, torch
from PIL import Image
a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
NE, NV, STEPS = opt("--edits", 12), opt("--vae", 50), opt("--steps", 4); START, BATCH = opt("--start", 0), opt("--batch", 1); out = a[1]; os.makedirs(out, exist_ok=True)
src = Image.open(a[0]).convert("RGBA"); W, H = src.size; BG = (236, 236, 236)
flat = Image.new("RGB", src.size, BG); flat.paste(src, mask=src.split()[3]); C = np.asarray(flat); fig = np.asarray(src)[..., 3] > 200
lab = lambda x: cv2.cvtColor(np.ascontiguousarray(x), cv2.COLOR_RGB2LAB).astype(np.float32); Lc = lab(C); g0 = cv2.cvtColor(C, cv2.COLOR_RGB2GRAY).astype(np.float32)
def measure(img):
    x = np.asarray(img.convert("RGB"))[:H, :W]; de = np.sqrt(((lab(x) - Lc) ** 2).sum(2)); v = de[fig]
    (dx, dy), _ = cv2.phaseCorrelate(g0, cv2.cvtColor(x, cv2.COLOR_RGB2GRAY).astype(np.float32))
    n, _, st, _ = cv2.connectedComponentsWithStats(((de > 15) & fig).astype(np.uint8), 8); areas = st[1:, 4] if n > 1 else np.array([0])
    return {"p99": float(np.percentile(v, 99)), "p995": float(np.percentile(v, 99.5)), "p999": float(np.percentile(v, 99.9)), "mean": float(v.mean()), "shift": float(np.hypot(dx, dy)),
            "blobs": int(len(areas) if areas.max() > 0 else 0), "largest": int(areas.max()), "frac_over6": float((v > 6).mean())}
from diffusers import Flux2KleinPipeline
os.environ.setdefault("HF_HUB_OFFLINE", "1")
p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
vae_runs, edit_runs = [], []
prev = out + '/calibration_partial.json'
if START and os.path.exists(prev): _d = json.load(open(prev)); vae_runs, edit_runs = _d.get('vae', []), _d.get('edit', [])[:START]
Ws, Hs = (W + 15) // 16 * 16, (H + 15) // 16 * 16; pad = Image.new("RGB", (Ws, Hs), BG); pad.paste(flat, (0, 0))
if NV:
    p.vae.to("mps")
    with torch.no_grad():
        t = torch.from_numpy(np.asarray(pad)).permute(2, 0, 1)[None].float().div(127.5).sub(1).to("mps", torch.bfloat16)
        for i in range(NV):   # the VAE encode samples a latent, so repeats differ
            z = p.vae.encode(t).latent_dist.sample(); r = p.vae.decode(z).sample[0].float().add(1).mul(127.5).clamp(0, 255).permute(1, 2, 0).byte().cpu().numpy()
            vae_runs.append(measure(Image.fromarray(r)))
    json.dump({"vae": vae_runs}, open(out + "/calibration_partial.json", "w")); print("vae done", flush=True)
p.to("mps")
import threading, queue
q = queue.Queue(); lock = threading.Lock()
def worker():                      # CPU side: measure and save each finished image while the GPU makes the next batch
    while True:
        item = q.get()
        if item is None: return
        i, res = item; m = measure(res); res.save(f"{out}/noop{i}.png")
        with lock: edit_runs.append(m); json.dump({"vae": vae_runs, "edit": edit_runs}, open(out + "/calibration_partial.json", "w"))
        print("edit", i, {k: round(v, 3) for k, v in m.items()}, flush=True)
th = threading.Thread(target=worker); th.start()
i = START
while i < NE:
    nb = min(BATCH, NE - i); gens = [torch.Generator("cpu").manual_seed(100 + i + k) for k in range(nb)]
    try: ims = p(image=pad, prompt="Keep the image exactly the same. Change nothing.", height=Hs, width=Ws, num_inference_steps=STEPS, guidance_scale=1.0, generator=gens, num_images_per_prompt=nb).images
    except Exception as e: print("batch failed, falling back to 1:", repr(e)[:160], flush=True); BATCH = 1; nb = 1; ims = [p(image=pad, prompt="Keep the image exactly the same. Change nothing.", height=Hs, width=Ws, num_inference_steps=STEPS, guidance_scale=1.0, generator=gens[0]).images[0]]
    for k, im in enumerate(ims): q.put((i + k, im))
    i += len(ims)
q.put(None); th.join()
pool = lambda k, rs: np.array([r[k] for r in rs])
res = {"vae": vae_runs, "edit": edit_runs, "n_vae": len(vae_runs), "n_edit": len(edit_runs)}
for name, rs in (("vae", vae_runs), ("edit", edit_runs)):
    if rs: res[name + "_summary"] = {k: {"median": float(np.median(pool(k, rs))), "p995": float(np.percentile(pool(k, rs), 99.5)), "max": float(pool(k, rs).max())} for k in rs[0]}
ref = edit_runs or vae_runs
res["proposed"] = {"dE_tolerance": round(1.5 * float(np.percentile(pool("p995", ref), 99.5)), 2), "max_shift_px": round(float(np.percentile(pool("shift", ref), 99.5)), 2),
                   "max_blob_px_at_dE15": int(np.percentile(pool("largest", ref), 99.5)), "note": "dE tolerance = 1.5 x the 99.5th percentile of per-run p99.5 dE over the no-op edits (heuristic)"}
json.dump(res, open(out + "/calibration.json", "w"), indent=1); print(json.dumps(res["proposed"]))
