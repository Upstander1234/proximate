# LoRA trainer for FLUX.2 klein 4B on Apple Silicon (MPS), flow matching, as the pipeline itself denoises:
#   x_s = (1 - s) * x0 + s * noise, model(x_s, timestep=s) predicts (noise - x0).
# Training set: lora/train/*.jpg with a same-named .txt caption. Text embeddings and latents are computed once and
# cached, then the text encoder and VAE are freed so only the transformer + LoRA sit in memory.
#   .venv/bin/python lora/train_lora.py --steps 1500 --out lora/out/style_bd
import os, glob, json, math, time, random, argparse, torch
from PIL import Image
os.environ.setdefault("HF_HUB_OFFLINE", "1")
from diffusers import Flux2KleinPipeline
from peft import LoraConfig, get_peft_model_state_dict

ap = argparse.ArgumentParser()
ap.add_argument("--data", default=os.path.join(os.path.dirname(__file__), "train"))
ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "out", "style_bd"))
ap.add_argument("--steps", type=int, default=1500); ap.add_argument("--rank", type=int, default=16)
ap.add_argument("--lr", type=float, default=1e-4); ap.add_argument("--w", type=int, default=512); ap.add_argument("--h", type=int, default=1024)
ap.add_argument("--save-every", type=int, default=250); ap.add_argument("--cool", type=float, default=float(os.environ.get("TRAIN_COOL", "0.3")))
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); dev = "mps"
LOG = open(os.path.join(a.out, "train.log"), "a")
def log(s): print(s, flush=True); LOG.write(s + "\n"); LOG.flush()

p = Flux2KleinPipeline.from_pretrained("black-forest-labs/FLUX.2-klein-4B", torch_dtype=torch.bfloat16)
items = sorted(f for f in glob.glob(os.path.join(a.data, "*.jpg")) if os.path.exists(f[:-4] + ".txt"))
log(f"{len(items)} captioned images")

cache = os.path.join(a.out, f"cache_{a.w}x{a.h}.pt")
if os.path.exists(cache): data = torch.load(cache)
else:
    data = []
    p.text_encoder.to(dev); p.vae.to(dev)
    with torch.no_grad():
        for f in items:
            cap = open(f[:-4] + ".txt").read().strip()
            emb, tid = p.encode_prompt(cap, device=dev)
            im = Image.open(f).convert("RGB")
            # fit into w x h on the training gray, keeping aspect
            s = min(a.w / im.width, a.h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
            c = Image.new("RGB", (a.w, a.h), (232, 232, 232)); c.paste(im, ((a.w - im.width) // 2, a.h - im.height));
            x = torch.from_numpy(__import__("numpy").asarray(c)).permute(2, 0, 1)[None].float().div(127.5).sub(1).to(dev, torch.bfloat16)
            lat = p._encode_vae_image(x, None)                      # (1, C, H, W), patchified + batch-normed
            data.append({"emb": emb.cpu(), "tid": tid.cpu(), "lat": lat.cpu()})
            # mirrored copy doubles the data without changing style
            lat2 = p._encode_vae_image(torch.flip(x, [3]), None); data.append({"emb": emb.cpu(), "tid": tid.cpu(), "lat": lat2.cpu()})
    torch.save(data, cache)
    p.text_encoder.to("cpu"); p.vae.to("cpu")
del p.text_encoder, p.vae; torch.mps.empty_cache()

tr = p.transformer.to(dev); tr.requires_grad_(False)
tr.add_adapter(LoraConfig(r=a.rank, lora_alpha=a.rank, init_lora_weights="gaussian",
                          target_modules=r".*(attn\.(to_q|to_k|to_v|add_q_proj|add_k_proj|add_v_proj|to_add_out|to_qkv_mlp_proj)|attn\.to_out\.0|single_transformer_blocks\.\d+\.attn\.to_out|ff\.linear_(in|out))$"))
params = [q for q in tr.parameters() if q.requires_grad]
for q in params: q.data = q.data.float()
log(f"trainable params {sum(q.numel() for q in params)/1e6:.1f}M")
opt = torch.optim.AdamW(params, lr=a.lr, weight_decay=1e-4)
tr.enable_gradient_checkpointing() if hasattr(tr, "enable_gradient_checkpointing") else None

def save(tag):
    sd = get_peft_model_state_dict(tr)
    Flux2KleinPipeline.save_lora_weights(os.path.join(a.out, tag), transformer_lora_layers=sd)
    log(f"saved {tag}")

t0 = time.time(); ema = None; tr.train()
for step in range(1, a.steps + 1):
    d = random.choice(data)
    x0 = d["lat"].to(dev, torch.bfloat16); B, C, H, W = x0.shape
    ids = p._prepare_latent_ids(x0).to(dev)
    x0p = p._pack_latents(x0)
    s = torch.sigmoid(torch.randn(1, device=dev))            # logit-normal timestep sampling, as Flux training does
    noise = torch.randn_like(x0p)
    xs = (1 - s) * x0p + s * noise
    with torch.autocast("mps", dtype=torch.bfloat16):
      pred = tr(hidden_states=xs, timestep=s.to(torch.bfloat16), guidance=None, encoder_hidden_states=d["emb"].to(dev),
                txt_ids=d["tid"].to(dev), img_ids=ids, return_dict=False)[0]
    loss = torch.nn.functional.mse_loss(pred.float(), (noise - x0p).float())
    loss.backward(); torch.nn.utils.clip_grad_norm_(params, 1.0); opt.step(); opt.zero_grad(set_to_none=True)
    ema = loss.item() if ema is None else 0.98 * ema + 0.02 * loss.item()
    if step % 25 == 0: log(f"step {step}/{a.steps} loss {ema:.4f} {(time.time()-t0)/step:.1f}s/step")
    if step % a.save_every == 0 or step == a.steps: save(f"step{step}")
    if a.cool: time.sleep(a.cool)
log("TRAIN-DONE")
