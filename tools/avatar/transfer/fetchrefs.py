# CC0 / public-domain garment reference pictures for the edit route (edit.py --ref), from the Openverse index.
#   python fetchrefs.py ../catalog/female_outfits.txt [--per 4] [--only key1,key2]
# Writes ../refs/cc0/<key>/<n>.<ext> plus credits.json (title, author, source page, licence) per key.
# Licence policy: CC0 from any source; "public domain mark" only from institutions (Flickr users often apply PDM to
# photos they do not own, e.g. a brand's product shots). Every downloaded file is opened and re-saved as PNG, so
# nothing is kept that is not a decodable image.
import os, re, sys, json, argparse, time, io, urllib.request, urllib.parse, urllib.error
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "refs", "cc0")
UA = {"User-Agent": "proximate-avatar-tool/0.1"}
PDM_OK = {"europeana", "smithsonian", "met", "nypl", "clevelandmuseum", "brooklynmuseum", "rijksmuseum", "wikimedia", "europeana", "rawpixel", "nasa"}
STOP = {"a", "an", "the", "with", "and", "over", "to", "of", "at", "in", "on", "her", "worn", "showing", "small", "light", "dark"}

def queries(prompt, label):
    # the label is the cleanest garment name; the prompt's first clause adds a variant
    first = prompt.split(",")[0]
    words = [w for w in first.replace(":", " ").split() if w.lower() not in STOP][:5]
    return [label.lower(), " ".join(words), label.lower() + " outfit"]

def get(url, tries=6):
    """GET with backoff: Wikimedia and Openverse both answer 429 when pushed."""
    for t in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r: return r.read(20_000_000)
        except urllib.error.HTTPError as e:
            if e.code != 429 or t == tries - 1: raise
            wait = int(e.headers.get("Retry-After") or 20 * (t + 1)); print("  rate limited, waiting", wait, "s", flush=True); time.sleep(wait)

def commons(q):
    """Wikimedia Commons file search; keeps CC0 and public-domain files (licence read per file from its metadata)."""
    u = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "format": "json", "generator": "search",
        "gsrnamespace": 6, "gsrsearch": q + " filetype:bitmap", "gsrlimit": 50, "prop": "imageinfo", "iiprop": "url|extmetadata|size", "iiurlwidth": 900})
    d = json.loads(get(u))
    out = []
    for p in sorted(d.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 0)):
        ii = p["imageinfo"][0]; m = ii.get("extmetadata", {}); lic = (m.get("LicenseShortName", {}).get("value") or "").strip()
        if lic not in ("CC0", "Public domain", "PD", "Public Domain"): continue   # CC0 or public domain (owner decision 2026-11-26)
        if min(ii.get("width", 0), ii.get("height", 0)) < 400: continue
        out.append({"id": "commons:" + str(p["pageid"]), "url": ii.get("thumburl") or ii["url"], "title": p["title"], "creator": re_strip(m.get("Artist", {}).get("value")),
                    "source": "wikimedia", "foreign_landing_url": ii.get("descriptionurl"), "license": "cc0" if lic == "CC0" else "pd",
                    "license_url": m.get("LicenseUrl", {}).get("value"), "width": ii.get("width"), "height": ii.get("height")})
    return out

def met(q, n=40):
    """The Met (Open Access, CC0): search ids, then keep public-domain objects with an image."""
    ids = json.loads(get("https://collectionapi.metmuseum.org/public/collection/v1.1/search?" + urllib.parse.urlencode({"hasImages": "true", "q": q, "limit": n}))).get("objectIDs") or []
    out = []
    for i in ids[:n]:
        try: o = json.loads(get(f"https://collectionapi.metmuseum.org/public/collection/v1/objects/{i}"))
        except Exception: continue
        if not o.get("isPublicDomain") or not o.get("primaryImageSmall"): continue
        out.append({"id": f"met:{i}", "url": o["primaryImageSmall"], "title": "Met: " + (o.get("title") or ""), "creator": o.get("artistDisplayName") or "The Metropolitan Museum of Art",
                    "source": "met", "foreign_landing_url": o.get("objectURL"), "license": "cc0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/"})
    return out

def aic(q, n=25):
    """Art Institute of Chicago: public-domain works are released CC0; images through its IIIF server."""
    d = json.loads(get("https://api.artic.edu/api/v1/artworks/search?" + urllib.parse.urlencode({"q": q, "limit": n, "fields": "id,title,image_id,is_public_domain,artist_display"})))
    base = d.get("config", {}).get("iiif_url", "https://www.artic.edu/iiif/2")
    return [{"id": f"aic:{x['id']}", "url": f"{base}/{x['image_id']}/full/843,/0/default.jpg", "title": "AIC: " + (x.get("title") or ""), "creator": x.get("artist_display") or "Art Institute of Chicago",
             "source": "aic", "foreign_landing_url": f"https://www.artic.edu/artworks/{x['id']}", "license": "cc0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/"}
            for x in d.get("data", []) if x.get("is_public_domain") and x.get("image_id")]

def cma(q, n=25):
    """Cleveland Museum of Art Open Access (CC0 filter in the query)."""
    d = json.loads(get("https://openaccess-api.clevelandart.org/api/artworks/?" + urllib.parse.urlencode({"q": q, "cc0": 1, "has_image": 1, "limit": n})))
    return [{"id": f"cma:{x['id']}", "url": x["images"]["web"]["url"], "title": "CMA: " + (x.get("title") or ""), "creator": "Cleveland Museum of Art",
             "source": "clevelandmuseum", "foreign_landing_url": x.get("url"), "license": "cc0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/"}
            for x in d.get("data", []) if x.get("share_license_status") == "CC0" and (x.get("images") or {}).get("web")]

def si(q, n=40):
    """Smithsonian Open Access: keeps media marked CC0. Key: env SI_API_KEY (free at api.data.gov); DEMO_KEY allows
    only ~50 searches a day."""
    d = json.loads(get("https://api.si.edu/openaccess/api/v1.0/search?" + urllib.parse.urlencode({"q": q + " AND online_visual_material:true",
        "api_key": os.environ.get("SI_API_KEY", "DEMO_KEY"), "rows": n})))
    out = []
    for x in d.get("response", {}).get("rows", []):
        dn = x["content"]["descriptiveNonRepeating"]; media = dn.get("online_media", {}).get("media", [])
        for mm in media[:1]:
            if mm.get("usage", {}).get("access") != "CC0" or not mm.get("thumbnail"): continue
            url = mm["thumbnail"].split("&max=")[0] + "&max=900"
            out.append({"id": "si:" + x["id"], "url": url, "title": "SI: " + x.get("title", ""), "creator": "Smithsonian " + x.get("unitCode", ""),
                        "source": "smithsonian", "foreign_landing_url": dn.get("record_link") or dn.get("guid"), "license": "cc0",
                        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/"})
    return out

def smk(q, n=30):
    """Statens Museum for Kunst (Denmark): public-domain works, released CC0."""
    d = json.loads(get("https://api.smk.dk/api/v1/art/search/?" + urllib.parse.urlencode({"keys": q, "filters": "[public_domain:true],[has_image:true]", "rows": n})))
    out = []
    for x in d.get("items", []):
        url = x.get("image_thumbnail")
        if not url: continue
        t = (x.get("titles") or [{}])[0].get("title", "")
        out.append({"id": "smk:" + x.get("object_number", url), "url": url, "title": "SMK: " + t, "creator": ", ".join(p.get("name", "") for p in x.get("production", [])[:1] if isinstance(p, dict)) or "SMK",
                    "source": "smk", "foreign_landing_url": x.get("frontend_url"), "license": "cc0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/"})
    return out

def europeana(q, n=40):
    """Europeana (thousands of European museums, incl. ethnographic collections from Latin America, Africa, Asia):
    keeps only CC0 and Public Domain Mark items. Key: env EUROPEANA_KEY, else the public demo key."""
    d = json.loads(get("https://api.europeana.eu/record/v2/search.json?" + urllib.parse.urlencode({"wskey": os.environ.get("EUROPEANA_KEY", "api2demo"),
        "query": q, "reusability": "open", "media": "true", "qf": "TYPE:IMAGE", "rows": n, "profile": "rich"})))
    out = []
    for x in d.get("items", []):
        r = (x.get("rights") or [""])[0]
        lic = "cc0" if "publicdomain/zero" in r else "pdm" if "publicdomain/mark" in r else None
        img = (x.get("edmIsShownBy") or x.get("edmPreview") or [None])[0]
        if not lic or not img: continue
        out.append({"id": "eu:" + x["id"], "url": img, "title": "Europeana: " + (x.get("title") or [""])[0], "creator": (x.get("dataProvider") or ["Europeana"])[0],
                    "source": "europeana", "foreign_landing_url": x.get("guid"), "license": lic, "license_url": r})
    return out

def museums(q):
    out = []
    for f in (europeana, si, met, aic, cma, smk):
        try: out += f(q)
        except Exception as e: print("  ", f.__name__, "failed", e, flush=True)
    return out

def re_strip(h):
    import re
    return re.sub(r"<[^>]+>", "", h or "").strip()[:200]

_clip = {}
def relevance(im, label):
    """CLIP probability that the picture shows this garment rather than a generic scene (softmax against foils)."""
    import torch
    from transformers import CLIPModel, CLIPProcessor
    if not _clip:
        _clip["m"] = CLIPModel.from_pretrained("openai/clip-vit-large-patch14").eval(); _clip["p"] = CLIPProcessor.from_pretrained("openai/clip-vit-large-patch14")
    texts = [f"a picture of a woman's {label.lower()}", "a painting of a landscape", "a group of people", "a piece of patterned fabric", "a building", "a portrait of a person's face", "a document or text"]
    inp = _clip["p"](text=texts, images=im, return_tensors="pt", padding=True)
    with torch.no_grad(): lg = _clip["m"](**inp).logits_per_image[0]
    return float(lg.softmax(0)[0])

def search(q, tries=5):
    for t in range(tries):
        try: return _search(q)
        except urllib.error.HTTPError as e:
            if e.code != 429 or t == tries - 1: raise
            wait = int(e.headers.get("Retry-After") or 30 * (t + 1)); print("  rate limited, waiting", wait, "s", flush=True); time.sleep(wait)

def _search(q):
    u = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode({"q": q, "license": "cc0,pdm", "page_size": 20})
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30) as r:
        return json.load(r).get("results", [])

BLOCK = re.compile(r"cross-dress|femboy|feminization|fetish|pvc|EFTA|lingerie|nude|naked|erotic|bdsm|bondage|sexy", re.I)

def ok(r):
    if BLOCK.search(r.get("title") or ""): return False
    if r["license"] == "pdm" and r.get("source") not in PDM_OK: return False
    if r["license"] not in ("cc0", "pdm", "pd"): return False   # CC0 or public domain
    w, h = r.get("width") or 0, r.get("height") or 0
    return (w == 0 or min(w, h) >= 400)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("catalog"); ap.add_argument("--per", type=int, default=4); ap.add_argument("--pool", type=int, default=16); ap.add_argument("--min-score", type=float, default=0.5); ap.add_argument("--prefix", default="", help="key prefix, e.g. hair_ for the hairstyle catalog"); ap.add_argument("--only", default=""); ap.add_argument("--no-commons", action="store_true"); ap.add_argument("--museums", action="store_true", help="also The Met, Art Institute of Chicago, Cleveland Museum of Art (all CC0)"); ap.add_argument("--openverse", action="store_true", help="also search Openverse (about 200 anonymous searches a day)")
    a = ap.parse_args(); only = set(filter(None, a.only.split(",")))
    for line in open(a.catalog):
        line = line.strip()
        if not line or line.startswith("#"): continue
        prompt, key, label = line.split("|")
        if only and key not in only: continue
        key = a.prefix + key; d = os.path.join(OUT, key); os.makedirs(d, exist_ok=True)
        cp = os.path.join(d, "credits.json"); credits = json.load(open(cp)) if os.path.exists(cp) else []
        seen = {c["id"] for c in credits}
        # gather candidates, then keep the ones CLIP finds most like the garment (keyword search returns paintings,
        # fabric fragments and crowd photos too)
        cands = []
        for q in queries(prompt, label):
            if len(cands) >= a.pool: break
            try: res = ([] if a.no_commons else commons(q)) + (search(q) if a.openverse else []) + (museums(q) if a.museums else [])
            except Exception as e: print(key, "search failed", e); continue
            for r in res:
                if len(cands) >= a.pool: break
                if r["id"] in seen or not ok(r) or any(c[1]["id"] == r["id"] for c in cands): continue
                try:
                    raw = get(r["url"]); time.sleep(1.5)
                    im = Image.open(io.BytesIO(raw)).convert("RGB")
                except Exception: continue
                if min(im.size) < 300: continue
                cands.append((im, r, q))
            time.sleep(4 if a.openverse else 1)
        scored = sorted(((relevance(im, label), im, r, q) for im, r, q in cands), key=lambda t: -t[0])
        for sc, im, r, q in scored:
            if len(credits) >= a.per or sc < a.min_score: break
            n = len(credits); im.save(os.path.join(d, f"{n}.png"))
            credits.append({"id": r["id"], "file": f"{n}.png", "title": r.get("title"), "author": r.get("creator"), "source": r.get("source"),
                            "page": r.get("foreign_landing_url"), "license": r["license"], "license_url": r.get("license_url"), "query": q, "relevance": round(sc, 3)})
        json.dump(credits, open(cp, "w"), indent=1)
        print(key, len(credits), "refs", flush=True)

if __name__ == "__main__":
    main()
