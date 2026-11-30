# Label-vs-picture check: CLIP ranks each outfit's own label among all outfit labels for its thumbnail.
# A label ranked far down means the name probably does not describe what was drawn (e.g. a fashion vest
# labelled "Security vest"). Flags for human review; writes LABELCHECK.md.  .venv/bin/python labelcheck.py
import json, glob, os, re, torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor
H = os.path.dirname(os.path.abspath(__file__)); M = "openai/clip-vit-large-patch14"
model = CLIPModel.from_pretrained(M).eval(); proc = CLIPProcessor.from_pretrained(M)
def clean(l):
    l = l[5:-1] if l.startswith("EMT (") and l.endswith(")") else l
    return re.sub(r"\s*\((style \d+|alt)\)", "", l)
rows = []
for p in sorted(glob.glob(f"{H}/derived/medic_bun_x_*/manifest.json")):
    k = p.split("medic_bun_x_")[1].split("/")[0]; t = f"{H}/inventory_thumbs/o_{k}.webp"
    m = json.load(open(p)); l = m.get("outfitLabel") or m.get("label") or k
    if os.path.exists(t): rows.append((k, l, clean(l), t))
emb = lambda o: o if torch.is_tensor(o) else o.pooler_output
labs = sorted({r[2] for r in rows})
with torch.no_grad():
    te = emb(model.get_text_features(**proc(text=[f"an anime woman wearing {x}" for x in labs], return_tensors="pt", padding=True)))
    te = te / te.norm(dim=-1, keepdim=True); out = []
    for i in range(0, len(rows), 32):
        b = rows[i:i + 32]
        ie = emb(model.get_image_features(**proc(images=[Image.open(r[3]).convert("RGB") for r in b], return_tensors="pt")))
        s = (ie / ie.norm(dim=-1, keepdim=True)) @ te.T
        for r, sc in zip(b, s):
            order = sc.argsort(descending=True).tolist(); rank = order.index(labs.index(r[2])) + 1
            out.append((rank, r[0], r[1], [labs[j] for j in order[:3]]))
out.sort(reverse=True)
md = ["# Label check", "", f"Own label's rank among {len(labs)} labels (1 = best match). High rank = name may not match picture.", ""]
md += [f"- **{r}** `{k}` labelled \"{l}\"; picture looks like: {', '.join(top)} ![](inventory_thumbs/o_{k}.webp)" for r, k, l, top in out]
open(f"{H}/LABELCHECK.md", "w").write("\n".join(md) + "\n")
for r, k, l, top in out[:40]: print(r, k, "|", l, "| looks like:", top[0])
