# Plan design variations of existing outfits (sleeves, length, fit, pattern, layering) and append them to queue.txt as
# "variant" jobs; runqueue.sh runs edit.py --from <outfit> with each instruction. Colour is NOT a variation here: the
# editor recolours every outfit (main + trim), so these are shape and pattern changes only.
#   python variants.py [--per 4] [--only key1,key2] [--dry]
import os, sys, json, re, argparse
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..")

# (label pattern, [(variant slug, instruction, label suffix)])  first matching rules win, in order
RULES = [
    (r"scrub|uniform|turnout|ems|police|patrol|corpsman|wildland|flight suit|lifeguard|hi-vis|ranger|security|chef|nurse|doctor", [
        ("longsleeve", "give the top long sleeves in the same fabric, color and print as the garment itself, as one continuous piece, not a separate undershirt or layer underneath", "long sleeves"),
        ("jacket", "add a matching zip-up work jacket worn open over the top", "with jacket"),
        ("vest", "add a dark fleece vest over the top", "with vest"),
    ]),
    (r"dress|gown|cheongsam|ao dai|yukata|kimono|romper|pinafore|dungaree", [
        ("short", "make the dress or skirt part much shorter, above the knee", "short"),
        ("long", "make the dress or skirt part ankle length", "long"),
        ("sleeveless", "make it sleeveless with thin shoulder straps", "sleeveless"),
        ("longsleeve", "give it long fitted sleeves in the same fabric, color and print as the garment itself, as one continuous piece, not a separate undershirt or layer underneath", "long sleeves"),
        ("floral", "change the fabric to a small floral print in the same main colour", "floral"),
        ("polka", "change the fabric to a polka-dot print in the same main colour", "polka dot"),
        ("cardigan", "add a short cropped cardigan worn open over it", "with cardigan"),
    ]),
    (r"skirt", [
        ("mini", "make the skirt a short mini skirt", "mini"),
        ("maxi", "make the skirt ankle length", "maxi"),
        ("plaid", "change the skirt fabric to plaid", "plaid skirt"),
        ("tucked", "tuck the top into the skirt and add a thin belt", "tucked"),
        ("jacket", "add a cropped denim jacket worn open over the top", "with denim jacket"),
    ]),
    (r"jean|chino|trouser|pants|cargo|legging|slacks|jogger|sweat", [
        ("shorts", "change the trousers into shorts of the same fabric, mid-thigh length", "shorts"),
        ("wideleg", "make the trousers wide-leg", "wide-leg"),
        ("crop", "make the top cropped above the navel", "cropped top"),
        ("striped", "change the top to a horizontal striped pattern in the same main colour", "striped top"),
        ("layer", "add an open flannel shirt over the top", "with flannel"),
        ("tucked", "tuck the top into the trousers and add a brown belt", "tucked"),
    ]),
    (r"short", [
        ("long", "change the shorts into full-length trousers of the same fabric", "trousers"),
        ("crop", "make the top cropped above the navel", "cropped top"),
        ("layer", "add a light zip hoodie worn open over the top", "with hoodie"),
    ]),
    (r"sweater|hoodie|jacket|coat|parka|blazer|cardigan|vest|flannel|leather|raincoat", [
        ("open", "wear the outer layer open over a plain white t-shirt", "open"),
        ("crop", "make the outer layer cropped at the waist", "cropped"),
        ("long", "make the outer layer longer, to mid-thigh", "long"),
    ]),
    (r".*", [
        ("longsleeve", "give the top long sleeves in the same fabric, color and print as the garment itself, as one continuous piece, not a separate undershirt or layer underneath", "long sleeves"),
        ("sleeveless", "make the top sleeveless", "sleeveless"),
        ("pattern", "change the main fabric to a subtle striped pattern in the same colour", "striped"),
    ]),
]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--per", type=int, default=4); ap.add_argument("--only", default=""); ap.add_argument("--dry", action="store_true")
    a = ap.parse_args(); only = set(filter(None, a.only.split(",")))
    der = os.path.join(ROOT, "derived"); qp = os.path.join(ROOT, "queue.txt")
    have = open(qp).read() if os.path.exists(qp) else ""
    lines = []
    for d in sorted(os.listdir(der)):
        if not d.startswith("medic_bun_x_"): continue
        mp = os.path.join(der, d, "manifest.json")
        if not os.path.exists(mp): continue
        m = json.load(open(mp))
        if m.get("variantOf"): continue                      # no variations of variations
        key = d[len("medic_bun_x_"):]
        if only and key not in only: continue
        label = m.get("outfitLabel") or key
        for pat, vs in RULES:
            if re.search(pat, label, re.I):
                for slug, instr, suf in vs[:a.per]:
                    nk = f"{key}__{slug}"
                    if os.path.isdir(os.path.join(der, "medic_bun_x_" + nk)) or f"|{nk}|" in have: continue
                    lines.append(f"variant|{key}|{instr}|{nk}|{label} ({suf})")
                break
    print(len(lines), "variation jobs")
    if a.dry: print("\n".join(lines[:15])); return
    with open(qp, "a") as f: f.write("\n".join(lines) + "\n")

if __name__ == "__main__":
    main()
