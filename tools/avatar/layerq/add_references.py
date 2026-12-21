#!/usr/bin/env python3
"""Add the reference library (tools/avatar/refs, CC0 / public domain only) to layerq/mega_queue.jsonl. Idempotent: rebuilds the
reference-derived jobs every run, keeps the wardrobe jobs from build_queue.py (run that first).
  1. refs/cc0/<outfit>/*       -> attached as extra `references` to wardrobe jobs of the same outfit; folders with no wardrobe item become new jobs
  2. refs/discover/<topic>/*   -> whole-outfit period/uniform photos (credits.json, licence field checked): jobs with slot "outfit_split"
  3. refs/clothing-dataset     -> adult_usable.csv product photos (CC0): one job each, slot from the label; unblocks shoes and hats
Not queued: refs/shisei (pose line art, not clothing), refs/oga (game sprites/faces), _notcc0, _excluded, owner_outfits (kept apart on purpose).
  add_references.py"""
import os, json, csv, glob, collections
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
REF = R + "/tools/avatar/refs"; IMG = (".png", ".jpg", ".jpeg", ".webp"); rel = lambda p: os.path.relpath(p, R)
jobs = [json.loads(l) for l in open(HERE + "/mega_queue.jsonl")]
jobs = [j for j in jobs if j.get("tier") in ("test", "mega")]   # (owner/cc0new/discover/dataset tiers are rebuilt below)               # drop earlier reference-derived jobs
for j in jobs: j["references"] = [j["reference"]] if j.get("reference") else []
by_outfit = collections.defaultdict(list)
for j in jobs: by_outfit[j["source_outfit"]].append(j)
OK_LIC = ("cc0", "public domain", "pd", "publicdomain")
def lic_ok(entry): return str(entry.get("license", "")).lower().replace("-", " ").strip() in OK_LIC or str(entry.get("license", "")).lower().startswith(("cc0", "public"))
SLOT_KW = [("dress", "dress"), ("gown", "dress"), ("qipao", "dress"), ("cheongsam", "dress"), ("aodai", "dress"), ("skirt", "bottom"), ("pants", "bottom"), ("jeans", "bottom"), ("shorts", "bottom"),
           ("jacket", "outer"), ("coat", "outer"), ("blazer", "outer"), ("cardigan", "outer"), ("hoodie", "outer"), ("parka", "outer"), ("vest", "outer"), ("shirt", "top"), ("tee", "top"), ("top", "top"), ("sweater", "top"),
           ("hair", "hair"), ("glasses", "acc_face"), ("hat", "acc_head"), ("cap", "acc_head"), ("bag", "acc_bag"), ("belt", "acc_waist"), ("shoe", "shoes"), ("boot", "shoes")]
def slot_of(name):
    n = name.lower()
    return next((s for k, s in SLOT_KW if k in n), "outfit_split")
new, attached = [], 0
for d in sorted(glob.glob(REF + "/cc0/*/")):
    name = os.path.basename(d.rstrip("/")); fs = sorted(f for f in glob.glob(d + "*") if f.lower().endswith(IMG))
    cred = {}
    if os.path.exists(d + "credits.json"):
        try:
            c = json.load(open(d + "credits.json")); cred = {e.get("file"): e for e in (c if isinstance(c, list) else [c])}
        except Exception: pass
    fs = [f for f in fs if not cred or lic_ok(cred.get(os.path.basename(f), {"license": "cc0"}))]
    if not fs: continue
    if name in by_outfit:
        for j in by_outfit[name]: j["references"] += [rel(f) for f in fs if rel(f) not in j["references"]]; attached += 1
    else:
        new.append({"id": f"cc0:{name}", "slot": slot_of(name), "piece": f"the {slot_of(name).replace('outfit_split', 'outfit')} shown ({name})", "label": name, "reference": rel(fs[0]), "references": [rel(f) for f in fs],
                    "source_outfit": name, "base": ["light", "dark"], "probe": None, "variants": [], "seeds": 6, "priority": 3, "status": "pending", "tier": "cc0new", "blocked_by": None})
for d in sorted(glob.glob(REF + "/discover/*/")):
    name = os.path.basename(d.rstrip("/")); fs = sorted(f for f in glob.glob(d + "*") if f.lower().endswith(IMG))
    try: c = json.load(open(d + "credits.json")); cred = {e.get("file"): e for e in (c if isinstance(c, list) else [c])}
    except Exception: cred = {}
    fs = [f for f in fs if lic_ok(cred.get(os.path.basename(f), {}))]
    if fs: new.append({"id": f"discover:{name}", "slot": "outfit_split", "piece": f"each garment of the outfit ({name.replace('-', ' ')}), one piece per job after splitting", "label": name, "reference": rel(fs[0]), "references": [rel(f) for f in fs],
                       "source_outfit": name, "base": ["light", "dark"], "probe": None, "variants": [], "seeds": 4, "priority": 5, "status": "pending", "tier": "discover", "blocked_by": None})
for p_ in sorted(glob.glob(REF + "/owner_outfits/*.jpg")):    # owner-supplied (not CC0; separate by rule, added to the pool by the owner on 2026-12-02): whole outfits, cleanest references we have
    n_ = os.path.basename(p_)[len("outfit-reference-"):-4]
    new.append({"id": f"owner:{n_}", "slot": "outfit_split", "piece": f"each garment of the outfit ({n_}), one piece per job after splitting", "label": n_, "reference": rel(p_), "references": [rel(p_)],
                "source_outfit": n_, "base": ["light", "dark"], "probe": None, "variants": [], "seeds": 6, "priority": 1, "status": "pending", "tier": "owner", "blocked_by": None, "provenance": "owner-supplied"})
MAP = {"T-Shirt": "top", "Longsleeve": "top", "Shirt": "top", "Polo": "top", "Undershirt": "top", "Blouse": "top", "Top": "top", "Hoodie": "outer", "Pants": "bottom", "Shorts": "bottom", "Skirt": "bottom",
       "Dress": "dress", "Outwear": "outer", "Blazer": "outer", "Shoes": "shoes", "Hat": "acc_head"}
NOUN = {"top": "top", "bottom": "bottoms", "dress": "dress", "outer": "outer layer", "shoes": "shoes", "acc_head": "hat"}
cnt = collections.Counter()
with open(REF + "/clothing-dataset/adult_usable.csv") as f:
    for row in csv.reader(f):
        if len(row) < 2 or row[1] not in MAP: continue
        p = REF + "/clothing-dataset/" + row[0]
        if not os.path.exists(p): continue
        s = MAP[row[1]]; cnt[s] += 1
        new.append({"id": f"cd:{os.path.basename(p)[:-4]}", "slot": s, "piece": f"the {row[1].lower()} ({NOUN[s]}) shown", "label": row[1], "reference": rel(p), "references": [rel(p)], "source_outfit": None,
                    "base": ["light", "dark"], "probe": ({"top": "pants", "outer": "top"}.get(s)), "variants": ["over_pants", "under_pants"] if s == "shoes" else [], "seeds": 4, "priority": 6, "status": "pending", "tier": "dataset", "blocked_by": None})
for j in jobs:                        # shoes now have references from the dataset
    if j["slot"] == "shoes" and j["status"] == "blocked": j["status"] = "pending"; j["blocked_by"] = "needs the shoes slot in the wardrobe spec"; j["reference"] = j["references"][0] if j["references"] else None
allj = jobs + new
TEST = set(json.load(open(HERE + "/test_set.json"))["ids"])
for j in allj:
    if j["id"] in TEST: j["tier"] = "test"      # test_set.json is the source of truth for the first runs
with open(HERE + "/mega_queue.jsonl", "w") as f:
    for j in sorted(allj, key=lambda j: (j["tier"] != "test", j["priority"], j["id"])): f.write(json.dumps(j) + "\n")
print(len(allj), "jobs;", "wardrobe jobs given extra refs:", attached, "| new cc0 jobs:", sum(1 for j in new if j["tier"] == "cc0new"), "| discover:", sum(1 for j in new if j["tier"] == "discover"), "| dataset by slot:", dict(cnt))
print("references per job (wardrobe): mean", round(sum(len(j["references"]) for j in jobs) / max(1, len(jobs)), 2), "max", max(len(j["references"]) for j in jobs))
