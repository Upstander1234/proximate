#!/usr/bin/env python3
"""Bare base from the underwear base. The body players see lives in the underwear item's own 'skin' layer, drawn over an
older, washed-out base_skin.webp. This makes a bare version of THAT body: the local FLUX.2 klein model repaints only the bra
and briefs as smooth, featureless mannequin skin (no anatomical detail), and every pixel outside the underwear area is kept
exactly from the original.
  bare_from_underwear.py RENDER_PNG OUT_DIR [--n 6] [--seed 1] [--steps 4]
RENDER_PNG: the base wearing only the starter underwear on transparent (tools/avatar/sweep.mjs writes it as _base.png).
Per candidate it measures, inside the underwear area: skin (share of pixels within dE 12 of the body's own skin palette;
leftover fabric fails), detail (mean Laplacian magnitude relative to the surrounding bare skin; featureless means <= 1.3),
and outside it: keep (99.5th percentile dE between the model output and the original, the generator's own noise; reported
for tolerance calibration, not used for the composite, which takes outside pixels from the original).
Writes candN.png (composited, RGBA), sheet.png, report.json. Best = passes, then lowest detail."""
import os, sys, json, time, argparse, numpy as np, cv2, torch
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
UW = R + "/public/avatars/wardrobe/underwear"
BG = (236, 236, 236)
PROMPT = ("Remove the bra and the briefs. Where they were, show smooth plain skin like a featureless mannequin or doll: "
          "no nipples, no anatomical detail, no lines, only soft even shading that matches the rest of her skin. "
          "Keep everything else exactly the same: bald head, face, body shape, pose, arms, line art, anime style, plain light grey background.")
ap = argparse.ArgumentParser(); ap.add_argument("render"); ap.add_argument("out")
ap.add_argument("--n", type=int, default=6); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--steps", type=int, default=4)
ap.add_argument("--guidance", type=float, default=1.0); ap.add_argument("--cool", type=float, default=20)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)

src = Image.open(a.render).convert("RGBA"); W, H = src.size
flat = Image.new("RGB", src.size, BG); flat.paste(src, mask=src.split()[3])
uw = np.zeros((H, W), np.uint8)
for n in ("fill", "line"):
    f = f"{UW}/underwear_{n}.webp"
    if os.path.exists(f): uw |= (np.asarray(Image.open(f).convert("RGBA").resize((W, H)))[..., 3] > 10).astype(np.uint8)
area = cv2.dilate(uw, np.ones((9, 9), np.uint8)) > 0                       # what the model may change
blend = cv2.GaussianBlur(area.astype(np.float32), (0, 0), 2.0)[..., None]   # soft edge for the composite
ring = (cv2.dilate(area.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0) & ~area & (np.asarray(src)[..., 3] > 200)

C = np.asarray(flat).astype(np.float32); lab = lambda x: cv2.cvtColor(x.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
Lc = lab(C); skinpts = Lc[ring & (cv2.cvtColor(C.astype(np.uint8), cv2.COLOR_RGB2GRAY) > 120)]
_, _, pal = cv2.kmeans(skinpts[::2], 6, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS)
def lap(x): return np.abs(cv2.Laplacian(cv2.cvtColor(x.astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32), cv2.CV_32F, ksize=3))
ring_detail = float(lap(C)[ring].mean())

Ws, Hs = (W + 15) // 16 * 16, (H + 15) // 16 * 16
pad = Image.new("RGB", (Ws, Hs), BG); pad.paste(flat, (0, 0))
from diffusers import Flux2KleinPipeline
p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16).to("mps")
rep = []
for i in range(a.n):
    if i: time.sleep(a.cool)
    g = torch.Generator("cpu").manual_seed(a.seed + i)
    res = p(image=pad, prompt=PROMPT, height=Hs, width=Ws, num_inference_steps=a.steps, guidance_scale=a.guidance, generator=g).images[0]
    Rm = np.asarray(res.convert("RGB")).astype(np.float32)[:H, :W]
    out = C * (1 - blend) + Rm * blend
    Lr = lab(Rm); dpal = np.min([np.sqrt(((lab(out) - c) ** 2).sum(2)) for c in pal], axis=0)
    inner = cv2.erode(area.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    m = {"seed": a.seed + i, "skin": round(float((dpal[inner] < 12).mean()), 4),
         "detail": round(float(lap(out)[inner].mean()) / max(1e-6, ring_detail), 3),
         "keep": round(float(np.percentile(np.sqrt(((Lr - Lc) ** 2).sum(2))[~area & (np.asarray(src)[..., 3] > 200)], 99.5)), 2)}
    m["pass"] = m["skin"] >= 0.97 and m["detail"] <= 1.3
    rgba = np.dstack([out.clip(0, 255).astype(np.uint8), np.asarray(src)[..., 3]])
    Image.fromarray(rgba).save(f"{a.out}/cand{i}.png"); res.save(f"{a.out}/raw{i}.png"); rep.append(m); print(i, m, flush=True)
best = sorted([r for r in rep if r["pass"]] or rep, key=lambda r: (not r["pass"], r["detail"]))[0]
json.dump({"candidates": rep, "best": best, "ring_detail": ring_detail, "prompt": PROMPT, "model": "FLUX.2 klein 4B (Apache-2.0)"}, open(a.out + "/report.json", "w"), indent=1)
tiles = [flat] + [Image.open(f"{a.out}/cand{i}.png") for i in range(a.n)]
sheet = Image.new("RGB", (W * len(tiles), H), BG)
for k, t in enumerate(tiles):
    b = Image.new("RGB", (W, H), BG); b.paste(t, mask=t.split()[3] if t.mode == "RGBA" else None); sheet.paste(b, (k * W, 0))
sheet.crop((0, int(H * 0.15), sheet.width, int(H * 0.7))).save(a.out + "/sheet.png"); print("best", best)
