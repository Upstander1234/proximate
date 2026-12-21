#!/usr/bin/env python3
"""The image model paints ONLY the surface of a template garment. Shape, alpha, pose and outline come from templates.py, so the
model cannot change them. Low-strength SDXL img2img (Animagine XL 3.1) over the template render; the result is clipped to the
template alpha, shifted back to the item's colour, and the template's line art is redrawn on top.
  paint.py OUT_DIR [--items "tee:#f4f3f0,pants:#8fb0cc"] [--strengths 0.3,0.5] [--seeds 1,2] [--steps 28]
Writes <item>_s<strength>_<seed>.png (RGBA layer), sheet.png, report.json (measured consistency)."""
import os, sys, json, numpy as np, cv2, torch
from PIL import Image
import templates as T

a = sys.argv[1:]; opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
os.environ.setdefault("HF_HUB_OFFLINE", "1")
out = a[0]; os.makedirs(out, exist_ok=True)
items = [i.split(":") for i in opt("--items", "tee:#f4f3f0,pants:#8fb0cc").split(",")]
strengths = [float(v) for v in opt("--strengths", "0.3,0.5").split(",")]
seeds = [int(v) for v in opt("--seeds", "1,2").split(",")]
WORDS = {"tee": "cotton t-shirt", "tank": "tank top", "pants": "denim jeans", "shorts": "shorts"}
w, h = 720, 1536                                                      # 1.5x the base, multiples of 8

def paint(pipe, name, color, strength, seed):
    img = T.compose([(name, color)]).resize((w, h), Image.LANCZOS)
    alpha, ink, _ = T.geometry(name)
    mask = Image.fromarray(((alpha > 0.02) * 255).astype(np.uint8)).resize((w, h), Image.NEAREST)
    res = pipe(prompt=f"anime style, {WORDS[name]}, soft cel shading, natural fabric folds, clean line art",
               negative_prompt="skin, pattern, print, logo, text, lowres, blurry", image=img, mask_image=mask, height=h, width=w,
               strength=strength, num_inference_steps=opt("--steps", 28), guidance_scale=5.0,
               generator=torch.Generator("cpu").manual_seed(seed)).images[0]
    rgb = np.asarray(res.resize((T.W, T.H), Image.LANCZOS))
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    want = cv2.cvtColor(np.asarray(T.compose([(name, color)])), cv2.COLOR_RGB2LAB).astype(np.float32)
    core = (alpha > 0.99) & (ink < 0.05)
    lab += np.median(want[core], 0) - np.median(lab[core], 0)          # colour lock: the item's colour, not the model's
    rgb = cv2.cvtColor(lab.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB).astype(np.float32)
    line = np.array(T.LINE, np.float32) * 0.6 + np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)], np.float32) * 0.15
    rgb = rgb * (1 - ink[..., None]) + line * ink[..., None]
    layer = np.dstack([rgb, alpha * 255]).round().clip(0, 255).astype(np.uint8)
    layer[layer[..., 3] == 0] = 0
    return layer

def main():
    from diffusers import StableDiffusionXLInpaintPipeline
    pipe = StableDiffusionXLInpaintPipeline.from_pretrained("cagliostrolab/animagine-xl-3.1", torch_dtype=torch.float16).to("mps")
    report, tiles = {}, []
    for name, color in items:
        tiles.append([T.compose([(name, color)])])
        core = (T.geometry(name)[0] > 0.99)
        for s in strengths:
            runs = []
            for seed in seeds:
                layer = paint(pipe, name, color, s, seed); runs.append(layer)
                Image.fromarray(layer).save(f"{out}/{name}_s{s}_{seed}.png")
                worn = T.compose([]).convert("RGBA"); worn.alpha_composite(Image.fromarray(layer)); tiles[-1].append(worn.convert("RGB"))
                print("done", name, s, seed, flush=True)
            again = paint(pipe, name, color, s, seeds[0])
            lab = [cv2.cvtColor(r[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32) for r in runs]
            d = np.sqrt(((lab[0] - lab[-1]) ** 2).sum(2))[core]
            report[f"{name}@{s}"] = {
                "params": {"model": "cagliostrolab/animagine-xl-3.1", "color": color, "strength": s, "seeds": seeds, "steps": opt("--steps", 28), "guidance": 5.0},
                "alpha_iou_with_template": min(float(((r[..., 3] > 127) & (T.geometry(name)[0] > 0.5)).sum() / ((r[..., 3] > 127) | (T.geometry(name)[0] > 0.5)).sum()) for r in runs),
                "change_from_flat_dE_mean": round(float(np.sqrt(((lab[0] - cv2.cvtColor(T.render(name, color)[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)) ** 2).sum(2))[core].mean()), 2),
                "alpha_identical": all(np.array_equal(r[..., 3], runs[0][..., 3]) for r in runs),
                "same_seed_max_diff": int(np.abs(again.astype(int) - runs[0].astype(int)).max()),
                "seed_to_seed_dE_mean": round(float(d.mean()), 2), "seed_to_seed_dE_p99": round(float(np.percentile(d, 99)), 2)}
            print(name, s, report[f"{name}@{s}"], flush=True)
    json.dump(report, open(out + "/report.json", "w"), indent=1)
    sheet = Image.new("RGB", (T.W * len(tiles[0]), 640 * len(tiles)))
    for y, row in enumerate(tiles):
        for x, t in enumerate(row):
            sheet.paste(t.crop((0, 180, T.W, 820)), (x * T.W, y * 640))
    sheet.save(out + "/sheet.png")

if __name__ == "__main__":
    main()
