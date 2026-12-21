# Edit-LoRA for FLUX.2 klein 4B on Apple Silicon (MPS): teaches the model "put the garment of image 2 on the figure of image 1,
# and change NOTHING else (pose, arms, face, body, framing)". Same flow-matching loss as train_lora.py, but the transformer sees
# the way the pipeline feeds it at inference: [noisy target tokens | base tokens | reference tokens], loss on the target tokens only.
#   Pair folder (lora/edit_pairs/): <name>_base.png  <name>_tgt.png  <name>_ref.png  <name>.txt   (base and target are the SAME size,
#   pixel-registered; the reference may be in any pose, which is the point: the target keeps the base's pose, not the reference's)
#   .venv/bin/python lora/train_edit_lora.py --steps 1200 --out lora/out/edit_pose
# Extra loss weight is put on the tokens where target and base AGREE (the body that must not move) via --keep-weight.
import os, glob, time, random, argparse, numpy as np, torch
from PIL import Image
os.environ.setdefault("HF_HUB_OFFLINE", "1")
from diffusers import Flux2KleinPipeline
from peft import LoraConfig, get_peft_model_state_dict
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--data", default=HERE + "/edit_pairs"); ap.add_argument("--out", default=HERE + "/out/edit_pose")
ap.add_argument("--steps", type=int, default=1200); ap.add_argument("--rank", type=int, default=32); ap.add_argument("--lr", type=float, default=8e-5)
ap.add_argument("--w", type=int, default=512); ap.add_argument("--h", type=int, default=1024); ap.add_argument("--refw", type=int, default=384); ap.add_argument("--refh", type=int, default=576)
ap.add_argument("--keep-weight", type=float, default=2.0); ap.add_argument("--save-every", type=int, default=200)
ap.add_argument("--cool", type=float, default=float(os.environ.get("TRAIN_COOL", "0.3"))); ap.add_argument("--limit", type=int, default=0)
ap.add_argument("--resume", default=None)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); dev = "mps"
LOG = open(a.out + "/train.log", "a")
def log(s): print(s, flush=True); LOG.write(s + "\n"); LOG.flush()
PROMPT = open(HERE + "/edit_prompt.txt").read().strip()

def fit(im, w, h, bg=(200, 200, 200)):
    s = min(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    c = Image.new("RGB", (w, h), bg); c.paste(im, ((w - im.width) // 2, (h - im.height) // 2)); return c
def tens(im): return torch.from_numpy(np.asarray(im)).permute(2, 0, 1)[None].float().div(127.5).sub(1).to(dev, torch.bfloat16)

p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
names = sorted(f[:-9] for f in glob.glob(a.data + "/*_base.png") if os.path.exists(f[:-9] + "_tgt.png") and os.path.exists(f[:-9] + "_ref.png"))
if a.limit: names = names[:a.limit]
log(f"{len(names)} pairs")
cache = a.out + f"/cache_{a.w}x{a.h}_{len(names)}.pt"
if os.path.exists(cache): data = torch.load(cache)
else:
    data = []; p.text_encoder.to(dev); p.vae.to(dev)
    with torch.no_grad():
        pe = {}
        for n in names:
            t = open(n + ".txt").read().strip() if os.path.exists(n + ".txt") else PROMPT
            if t not in pe: e, i = p.encode_prompt(t, device=dev); pe[t] = (e.cpu(), i.cpu())
            emb, tid = pe[t]
            base = fit(Image.open(n + "_base.png").convert("RGB"), a.w, a.h); tgt = fit(Image.open(n + "_tgt.png").convert("RGB"), a.w, a.h)
            ref = fit(Image.open(n + "_ref.png").convert("RGB"), a.refw, a.refh, (255, 255, 255))
            keep = (np.abs(np.asarray(base).astype(int) - np.asarray(tgt).astype(int)).sum(2) < 24).astype(np.float32)   # pixels the edit must leave alone
            k = torch.from_numpy(keep)[None, None]; k = torch.nn.functional.avg_pool2d(k, 16)[0, 0]                       # one value per 16 px token
            data.append({"emb": emb, "tid": tid, "tgt": p._encode_vae_image(tens(tgt), None).cpu(), "base": p._encode_vae_image(tens(base), None).cpu(),
                         "ref": p._encode_vae_image(tens(ref), None).cpu(), "keep": k.flatten()})
    torch.save(data, cache); p.text_encoder.to("cpu"); p.vae.to("cpu")
del p.text_encoder, p.vae; torch.mps.empty_cache()

tr = p.transformer.to(dev); tr.requires_grad_(False)
tr.add_adapter(LoraConfig(r=a.rank, lora_alpha=a.rank, init_lora_weights="gaussian",
                          target_modules=r".*(attn\.(to_q|to_k|to_v|add_q_proj|add_k_proj|add_v_proj|to_add_out|to_qkv_mlp_proj)|attn\.to_out\.0|single_transformer_blocks\.\d+\.attn\.to_out|ff\.linear_(in|out))$"))
if a.resume: p.load_lora_weights(a.resume)
params = [q for q in tr.parameters() if q.requires_grad]
for q in params: q.data = q.data.float()
log(f"trainable params {sum(q.numel() for q in params)/1e6:.1f}M")
opt = torch.optim.AdamW(params, lr=a.lr, weight_decay=1e-4)
tr.enable_gradient_checkpointing() if hasattr(tr, "enable_gradient_checkpointing") else None
def save(tag):
    Flux2KleinPipeline.save_lora_weights(os.path.join(a.out, tag), transformer_lora_layers=get_peft_model_state_dict(tr)); log(f"saved {tag}")

t0 = time.time(); ema = None; tr.train()
for step in range(1, a.steps + 1):
    d = random.choice(data)
    x0 = d["tgt"].to(dev, torch.bfloat16); x0p = p._pack_latents(x0); ids = p._prepare_latent_ids(x0).to(dev)
    cond = [d["base"].to(dev, torch.bfloat16), d["ref"].to(dev, torch.bfloat16)]
    cids = p._prepare_image_ids(cond).to(dev); cp = torch.cat([p._pack_latents(c) for c in cond], dim=1)
    s = torch.sigmoid(torch.randn(1, device=dev)); noise = torch.randn_like(x0p); xs = (1 - s) * x0p + s * noise
    with torch.autocast("mps", dtype=torch.bfloat16):
        pred = tr(hidden_states=torch.cat([xs, cp], 1), timestep=s.to(torch.bfloat16), guidance=None, encoder_hidden_states=d["emb"].to(dev),
                  txt_ids=d["tid"].to(dev), img_ids=torch.cat([ids, cids], 1), return_dict=False)[0][:, :xs.shape[1]]
    w = (1 + (a.keep_weight - 1) * d["keep"].to(dev))[None, :, None]
    loss = (((pred.float() - (noise - x0p).float()) ** 2) * w).mean()
    loss.backward(); torch.nn.utils.clip_grad_norm_(params, 1.0); opt.step(); opt.zero_grad(set_to_none=True)
    ema = loss.item() if ema is None else 0.98 * ema + 0.02 * loss.item()
    if step % 20 == 0: log(f"step {step}/{a.steps} loss {ema:.4f} {(time.time()-t0)/step:.1f}s/step")
    if step % a.save_every == 0 or step == a.steps: save(f"step{step}")
    if a.cool: time.sleep(a.cool)
log("TRAIN-DONE")
