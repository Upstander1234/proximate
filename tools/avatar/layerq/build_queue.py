#!/usr/bin/env python3
"""Stage the one-piece-per-generation queue (docs/art-brief/AVATAR_LAYER_PLAN.md) from the wardrobe index.
Writes layerq/mega_queue.jsonl (every job, status pending/blocked) and layerq/test_set.json (the jobs to run first).
One job = ONE piece drawn on the locked base from a reference image. The old transfer queue (tools/avatar/queue.txt) is left alone.
Job fields: id, slot, piece, label, reference (path or null), source_outfit, base ("light","dark"), probe (null | "top" | "pants"),
variants (["tucked"] for tuckable tops), seeds, priority, status, blocked_by.
  build_queue.py [--list]"""
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.abspath(HERE + "/../../..")
idx = json.load(open(R + "/public/avatars/wardrobe/index.json"))
SRC = [R + "/src/assets/avatar-src/outfits", R + "/src/assets/avatar-src/outfits/_other_pose", R + "/tools/avatar/refs/cc0/offpose", R + "/src/assets/avatar-src"]
def ref_for(o):
    for mp in (R + f"/tools/avatar/derived/medic_bun_x_{o}/manifest.json", R + f"/tools/avatar/derived/medic_bun_x_underwear__{o}/manifest.json"):
        if not os.path.exists(mp): continue
        f = json.load(open(mp)).get("provenance", {}).get("file")
        for d in SRC:
            if f and os.path.exists(d + "/" + f): return os.path.relpath(d + "/" + f, R)
        D = R + "/tools/avatar/derived"                 # outfits invented from a text prompt: the model's own earlier picture of the outfit is the reference
        for c in (f"{D}/_medic_bun_x_{o}_edit/{f}", f"{D}/_medic_bun_x_{o}_{f[:-4]}.png" if f else ""):
            if f and os.path.exists(c): return os.path.relpath(c, R)
    return None
NOUN = {"top": "top", "bottom": "bottoms", "dress": "dress", "outer": "outer layer (jacket, coat or overshirt)", "legwear": "legwear", "underwear": "underwear"}
SKIP_SUFFIX = "__inner"            # alternate cuts worn under an outer: superseded by outers generated over a probe top
TUCKABLE = {"croptee", "bardot", "shouldertop", "deepvtee", "croptop"}                 # never tucked: crop tops, off-shoulder, etc. (rule from the plan: not every top is tuckable)
jobs = []; seen = set()
for it in idx["items"]:
    s = it["slot"]; o = it["outfit"]
    if o.endswith(SKIP_SUFFIX) or it["id"] in seen: continue
    seen.add(it["id"]); ref = ref_for(o)
    probe = "top" if s == "outer" else ("pants" if s == "top" else None)               # outers over the probe top; tops over probe pants (their hem/waist)
    label = it.get("label") or o
    # labels often name the whole outfit ("Bardot top and jeans"), so name the slot piece of that outfit, never the label alone
    piece = f"the {NOUN[s]} of the {label} outfit" if s in NOUN else f"the {label.lower()} accessory"
    pr = {"dress": 1, "top": 1, "bottom": 1, "outer": 2, "legwear": 3, "underwear": 3}.get(s, 4)
    jobs.append({"id": it["id"], "slot": s, "piece": piece, "label": label, "reference": ref, "source_outfit": o,
                 "base": ["light", "dark"], "probe": probe, "variants": (["tucked"] if s == "top" and o not in TUCKABLE else []),
                 "seeds": 6, "priority": pr, "status": "pending" if ref else "blocked", "blocked_by": None if ref else "no reference image found"})
# gaps the wardrobe index does not cover: shoes have no slot yet
for sh in ("sneakers", "boots", "flats"):
    jobs.append({"id": f"shoes_{sh}", "slot": "shoes", "piece": f"the {sh}", "label": sh, "reference": None, "source_outfit": None, "base": ["light", "dark"],
                 "probe": "pants", "variants": ["over_pants", "under_pants"], "seeds": 6, "priority": 4, "status": "blocked", "blocked_by": "needs a shoes slot in the wardrobe spec and a reference image"})
# first runs: the plan's vertical slice (t-shirt, pants, open jacket, shoes, accessory) plus two hard cases
def pick(pred): return next((j["id"] for j in jobs if pred(j) and j["status"] == "pending"), None)
test = [x for x in [
    pick(lambda j: j["id"] == "loosetee:top"), pick(lambda j: j["slot"] == "bottom" and "jean" in (j["label"] + j["source_outfit"]).lower()) or pick(lambda j: j["slot"] == "bottom"),
    pick(lambda j: j["id"] == "flannel:outer"), pick(lambda j: j["id"] == "underwear__acc_pendant:acc_neck"),
    pick(lambda j: j["id"] == "breton:top"),     # hard: stripes against skin
    pick(lambda j: j["id"] == "hoodie:outer"),   # hard: oversized sleeves and hood (back piece)
] if x]
for j in jobs: j["tier"] = "test" if j["id"] in test else "mega"
json.dump({"about": "first runs; calibration and the region map come before generation", "ids": test, "notes": "shoes: blocked until a slot and reference exist"}, open(HERE + "/test_set.json", "w"), indent=1)
with open(HERE + "/mega_queue.jsonl", "w") as f:
    for j in sorted(jobs, key=lambda j: (j["tier"] != "test", j["priority"], j["id"])): f.write(json.dumps(j) + "\n")
n = {k: sum(1 for j in jobs if j["status"] == k) for k in ("pending", "blocked")}
print(len(jobs), "jobs", n, "test:", test)
if "--list" in sys.argv:
    for j in jobs:
        if j["status"] == "blocked": print("blocked:", j["id"], j["blocked_by"])
