# OpenGameArt CC0 character art as outfit references (game art is often anime / visual-novel style, close to ours).
#   python oga.py harvest   -> ../refs/oga/_pool/<node>__<n>.png + pool.json   (CC0 2D art, licence read from each page)
#   python oga.py assign    -> copies pool pictures into ../refs/oga/<key>/ for catalog outfits CLIP matches clearly
# Licence: only nodes whose page lists CC0 as a licence are taken (the search filter alone is not trusted).
import os, sys, re, json, time, io, html, urllib.request, urllib.parse
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "refs", "oga"); POOL = os.path.join(ROOT, "_pool")
UA = {"User-Agent": "proximate-avatar-tool/0.1"}
QUERIES = ["girl", "woman", "female character", "visual novel", "anime character", "anime girl", "character portrait", "dress",
           "uniform", "nurse", "school girl", "maid", "office", "casual", "kimono", "witch", "princess", "doctor", "police", "sprite girl",
           "fashion", "clothes", "outfit", "paper doll", "dress up", "bust portrait", "standing character"]
BLOCK = re.compile(r"nsfw|nude|naked|lingerie|erotic|fetish|sexy|bikini armor", re.I)

def get(url, tries=5):
    for t in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r: return r.read(30_000_000)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 503) or t == tries - 1: raise
            time.sleep(20 * (t + 1))

def harvest():
    os.makedirs(POOL, exist_ok=True); pp = os.path.join(POOL, "pool.json")
    pool = json.load(open(pp)) if os.path.exists(pp) else {}
    nodes = set()
    for q in QUERIES:
        for page in range(3):
            u = "https://opengameart.org/art-search-advanced?" + urllib.parse.urlencode({"keys": q, "field_art_type_tid[]": 9, "field_art_licenses_tid[]": 4, "page": page})
            try: h = get(u).decode("utf-8", "replace")
            except Exception as e: print(q, "search failed", e); break
            found = set(re.findall(r'href="/content/([a-z0-9-]+)"', h)) - {"faq"}
            if not found: break
            nodes |= found; time.sleep(1)
        print(q, len(nodes), flush=True)
    for nd in sorted(nodes):
        if nd in pool: continue
        try: h = get(f"https://opengameart.org/content/{nd}").decode("utf-8", "replace")
        except Exception: continue
        title = html.unescape((re.search(r"<title>(.*?)\|", h) or re.search(r"<title>(.*?)</title>", h)).group(1)).strip()
        lic = re.search(r'field-name-field-art-licenses.*?</div>\s*</div>\s*</div>', h, re.S)
        if not lic or "CC0" not in lic.group(0) or BLOCK.search(title) or BLOCK.search(h[:20000]):
            pool[nd] = {"skipped": True}; continue
        author = re.search(r'field-name-author-submitter.*?<a[^>]*>([^<]+)</a>', h, re.S)
        imgs = re.findall(r'https://opengameart\.org/sites/default/files/[^"\']+?\.(?:png|jpe?g|webp)', h)
        files = []
        for i, im_url in enumerate(dict.fromkeys(imgs)):
            if "styles/" in im_url and "medium" in im_url: continue
            try: im = Image.open(io.BytesIO(get(im_url))).convert("RGBA")
            except Exception: continue
            if min(im.size) < 160 or im.size[0] * im.size[1] > 40_000_000: continue
            bg = Image.new("RGBA", im.size, (220, 220, 220, 255)); bg.alpha_composite(im)
            fn = f"{nd}__{i}.png"; bg.convert("RGB").save(os.path.join(POOL, fn)); files.append(fn); time.sleep(0.5)
        pool[nd] = {"title": title, "author": author.group(1).strip() if author else None, "page": f"https://opengameart.org/content/{nd}",
                    "license": "CC0", "files": files}
        json.dump(pool, open(pp, "w"), indent=1); print("node", nd, len(files), flush=True); time.sleep(1)

def assign(min_p=0.5, per=4):
    import torch
    from transformers import CLIPModel, CLIPProcessor
    m = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").eval(); p = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
    cat = [l.strip().split("|") for l in open(os.path.join(HERE, "..", "catalog", "female_outfits.txt")) if "|" in l and not l.startswith("#")]
    labels = [f"a drawing of a woman wearing {lab.lower()}" for _, _, lab in cat] + ["a drawing of a monster or animal", "a drawing of a man", "a pixel art sprite sheet", "a drawing of armour or a fantasy warrior", "a tileset or object"]
    pool = json.load(open(os.path.join(POOL, "pool.json"))); best = {}
    for nd, info in pool.items():
        for fn in info.get("files", []):
            im = Image.open(os.path.join(POOL, fn)).convert("RGB")
            with torch.no_grad(): pr = m(**p(text=labels, images=im, return_tensors="pt", padding=True)).logits_per_image[0].softmax(-1)
            j = int(pr.argmax())
            if j < len(cat) and float(pr[j]) >= min_p: best.setdefault(cat[j][1], []).append((float(pr[j]), nd, fn))
    for key, lst in best.items():
        d = os.path.join(ROOT, key); os.makedirs(d, exist_ok=True); cr = []
        for k, (pr_, nd, fn) in enumerate(sorted(lst, reverse=True)[:per]):
            Image.open(os.path.join(POOL, fn)).save(os.path.join(d, f"{k}.png"))
            i = pool[nd]; cr.append({"file": f"{k}.png", "title": i["title"], "author": i["author"], "page": i["page"], "license": "CC0", "source": "opengameart", "relevance": round(pr_, 3)})
        json.dump(cr, open(os.path.join(d, "credits.json"), "w"), indent=1); print(key, len(cr))

if __name__ == "__main__":
    {"harvest": harvest, "assign": assign}[sys.argv[1]]()
