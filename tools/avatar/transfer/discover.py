# Broad CC0 / public-domain outfit discovery: wide queries (decades, jobs, world dress, subcultures) on Wikimedia
# Commons, kept only when CLIP says the picture shows a woman's outfit. Output feeds new catalog entries and their
# references:  python discover.py [--per 6]   ->  ../refs/discover/<slug>/<n>.png + credits.json
import os, sys, json, argparse, time, io, re
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from fetchrefs import commons, museums, ok, get, re_strip  # noqa: F401  (same licence policy and blocklist)

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "refs", "discover")
QUERIES = (
    # decades of everyday women's fashion
    [f"{d} women's fashion" for d in ("1920s", "1930s", "1940s", "1960s", "1970s", "1980s", "1990s", "2000s")]
    # jobs a player might hold or meet on a day in the life
    + [f"woman {j} uniform" for j in ("nurse", "paramedic", "pilot", "flight attendant", "chef", "waitress", "postal worker",
       "soldier", "sailor", "firefighter", "police officer", "train conductor", "mail carrier", "scientist lab coat",
       "construction worker", "astronaut", "veterinarian", "pharmacist", "dentist", "judge robe", "graduation gown")]
    # world dress
    + ["hanbok", "sari", "kimono woman", "dirndl", "kente dress", "huipil", "salwar kameez", "abaya", "qipao", "ao dai",
       "kaftan", "flamenco dress", "hanfu", "sarong", "poncho woman", "barong", "lehenga", "baju kurung"]
    # subcultures and styles
    + ["punk fashion woman", "hippie fashion", "preppy outfit", "cottagecore dress", "streetwear woman", "cosplay woman",
       "rockabilly dress", "grunge fashion", "business suit woman", "ballet costume", "figure skating dress",
       "equestrian riding outfit", "ski suit woman", "wetsuit woman", "cycling kit woman", "tennis dress", "golf outfit woman",
       "wedding dress", "prom dress", "graduation dress", "maternity dress", "school uniform", "church dress", "overalls woman"]
)
FOILS = ["a landscape", "a building", "a document or text", "a close-up of fabric", "a group of many people", "an object"]

_clip = {}
def outfit_score(im):
    import torch
    from transformers import CLIPModel, CLIPProcessor
    if not _clip:
        _clip["m"] = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").eval(); _clip["p"] = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
    inp = _clip["p"](text=["a full-length photo or drawing of a woman showing her whole outfit"] + FOILS, images=im, return_tensors="pt", padding=True)
    with torch.no_grad(): lg = _clip["m"](**inp).logits_per_image[0]
    return float(lg.softmax(0)[0])

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--per", type=int, default=6); ap.add_argument("--min-score", type=float, default=0.6)
    ap.add_argument("--stores", action="store_true", help="search catalog/mall_stores.txt (store|item) instead of the built-in queries")
    ap.add_argument("--museums", action="store_true"); a = ap.parse_args()
    items = [(None, q) for q in QUERIES]
    if a.stores:
        items = [tuple(l.strip().split("|")) for l in open(os.path.join(HERE, "..", "catalog", "mall_stores.txt")) if "|" in l and not l.startswith("#")]
    for store, q in items:
        slug = re.sub(r"[^a-z0-9]+", "-", q.lower()).strip("-"); d = os.path.join(OUT, (store + "__" if store else "") + slug)
        if os.path.exists(os.path.join(d, "credits.json")): continue
        os.makedirs(d, exist_ok=True); credits = []
        try: res = commons(q) + (museums(q) if a.museums else [])
        except Exception as e: print(q, "search failed", e); continue
        for r in res:
            if len(credits) >= a.per: break
            if not ok(r): continue
            try: im = Image.open(io.BytesIO(get(r["url"]))).convert("RGB"); time.sleep(1.5)
            except Exception: continue
            if min(im.size) < 300: continue
            sc = outfit_score(im)
            if sc < a.min_score: continue
            n = len(credits); im.save(os.path.join(d, f"{n}.png"))
            credits.append({"file": f"{n}.png", "title": r.get("title"), "author": r.get("creator"), "source": r.get("source"), "page": r.get("foreign_landing_url"),
                            "license": r["license"], "license_url": r.get("license_url"), "query": q, "store": store, "outfit": round(sc, 3)})
        json.dump(credits, open(os.path.join(d, "credits.json"), "w"), indent=1)
        print(q, len(credits), flush=True)
        time.sleep(1)

if __name__ == "__main__":
    main()
