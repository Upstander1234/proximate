# Find hairstyle references in the CC0/PD reference pool: CLIP picks pictures of a woman whose hair is clearly visible,
# then labels the hairstyle (zero-shot). Licence is taken from each folder's credits.json (CC0 / public domain only).
#   python hairscan.py out.json
import os, sys, json, glob, torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor
torch.set_num_threads(2)   # keep the machine cool
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(HERE, "..", "refs")
STYLES = ["a bob haircut", "a pixie cut", "long straight hair", "long wavy hair", "curly hair", "an afro", "a high ponytail", "a low ponytail",
          "a single braid", "two braids", "a crown braid", "a bun on top of the head", "a low bun at the nape", "a chignon",
          "pigtails", "space buns", "a half-up hairstyle", "an updo with curls", "short wavy hair", "bangs with long hair", "a beehive", "finger waves"]
GATE = ["a photo or painting of a woman whose hairstyle is clearly visible", "a garment on its own", "a man", "a building or object", "a pattern or fabric", "a woman whose hair is hidden by a hat or scarf"]
m = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").eval(); p = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
def probs(im, texts):
    with torch.no_grad():
        o = m(**p(text=texts, images=im, return_tensors="pt", padding=True)); return o.logits_per_image.softmax(-1)[0].tolist()
out = []
for cp in glob.glob(os.path.join(R, "*", "*", "credits.json")) + glob.glob(os.path.join(R, "*", "credits.json")):
    d = os.path.dirname(cp)
    for c in json.load(open(cp)):
        lic = str(c.get("license", "")).lower(); f = os.path.join(d, c.get("file", ""))
        if not os.path.exists(f) or not ("cc0" in lic or lic in ("pd", "pdm", "public domain")): continue
        im = Image.open(f).convert("RGB"); g = probs(im, GATE)
        if g[0] < 0.6: continue
        st = probs(im, ["a woman with " + s for s in STYLES]); i = max(range(len(STYLES)), key=lambda k: st[k])
        out.append({"file": os.path.relpath(f, R), "gate": round(g[0], 3), "style": STYLES[i], "p": round(st[i], 3), "license": c.get("license"), "title": c.get("title", "")[:80]})
        print(out[-1]["file"], out[-1]["style"], out[-1]["p"], flush=True)
json.dump(sorted(out, key=lambda x: -x["gate"]), open(sys.argv[1], "w"), indent=1); print(len(out), "hair references")
