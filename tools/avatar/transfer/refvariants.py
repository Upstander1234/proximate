# One outfit per CC0 reference: every picture in a garment's reference pool (refs/cc0/<key>, refs/vh/<key>,
# refs/discover/<store>__<item>) becomes its own outfit, so four ao dai references give four different ao dai.
# Appends "outfit" jobs to queue.txt (runqueue.sh): key <pool>__r<n>, the reference passed with --ref, the prompt naming
# the garment type and telling the model to copy the second image's design.
#   python refvariants.py [--min 0.9] [--only pool1,pool2] [--dry]
import os, sys, json, re, argparse
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..")

def pools():
    cat = {l.split("|")[1]: (l.split("|")[0], l.split("|")[2].strip()) for l in open(os.path.join(ROOT, "catalog", "female_outfits.txt")) if "|" in l and not l.startswith("#")}
    for src in ("cc0", "vh"):
        base = os.path.join(ROOT, "refs", src)
        if not os.path.isdir(base): continue
        for k in sorted(os.listdir(base)):
            if k.startswith("_") or k.startswith("hair_") or k not in cat: continue
            yield f"{src}_{k}", os.path.join(base, k), cat[k][1].lower(), cat[k][1]   # garment type only: the reference sets the design and colours
    base = os.path.join(ROOT, "refs", "discover")
    if os.path.isdir(base):
        for k in sorted(os.listdir(base)):
            item = k.split("__", 1)[-1].replace("-", " ")
            yield "d_" + re.sub(r"[^a-z0-9]+", "", k.lower())[:24], os.path.join(base, k), item, item.title()

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--min", type=float, default=0.9); ap.add_argument("--only", default=""); ap.add_argument("--dry", action="store_true")
    a = ap.parse_args(); only = set(filter(None, a.only.split(",")))
    qp = os.path.join(ROOT, "queue.txt"); have = open(qp).read() if os.path.exists(qp) else ""; out = []
    for pid, d, what, label in pools():
        if only and pid not in only: continue
        cp = os.path.join(d, "credits.json")
        if not os.path.exists(cp): continue
        for i, c in enumerate(json.load(open(cp))):
            lic = str(c.get("license", "")).lower()
            if not ("cc0" in lic or lic in ("pd", "pdm", "public domain")): continue   # references: CC0 or public domain only
            if c.get("relevance", c.get("outfit", 1)) < a.min: continue
            f = os.path.join(d, c["file"])
            if not os.path.exists(f): continue
            key = f"{pid}__r{i}"
            if f"|{key}|" in have or os.path.isdir(os.path.join(ROOT, "derived", "medic_bun_x_" + key)): continue
            prompt = f"{what}, exactly the design, cut, pattern and colours of the garment shown in the second image"
            out.append(f"outfit|{os.path.relpath(f, ROOT)}|{prompt}|{key}|{label} (style {i + 1})")
    print(len(out), "reference outfits")
    if a.dry: print("\n".join(out[:12])); return
    with open(qp, "a") as fh: fh.write("\n".join(out) + "\n")

if __name__ == "__main__":
    main()
