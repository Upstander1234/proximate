# Automatic quality gate for generated outfits. Anything that fails is left out of the player library and listed for
# human review, so automated sourcing can run unattended without shipping broken sprites.
#   python qc.py <outfit_dir> [<outfit_dir> ...] [--base bases/medic.json] [--write]
# Checks (each measured on the composed sprite, against the base it was built on):
#   islands    detached opaque blobs away from the figure (the swimsuit failure: floating sleeve fragments)
#   fragments  small disconnected pieces inside a garment/skin layer (torn sleeves, background specks)
#   holes      enclosed see-through gaps where the base body was solid (a missing patch of shirt or skin)
#   face       the base's face skin is still present and unchanged
#   hands      skin exists at a visible wrist of the base (hands not erased or covered)
#   length     a long/maxi/mini/short variant really changed the bare leg showing (see length_check)
#   (warning)  new long sleeves in a different colour from the garment (see sleeve_mismatch)
import os, sys, json, argparse, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from base import load_base

def compose(d, man):
    lay = {l["name"]: np.array(Image.open(os.path.join(d, l["file"])).convert("RGBA")) for l in man["layers"]}
    H, W = next(iter(lay.values())).shape[:2]; a = np.zeros((H, W), np.float32)
    for n in man["order"]: a = np.maximum(a, lay[n][..., 3] / 255.0)
    return lay, a

def components(m):
    n, cc, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8); return n, cc, st

def enclosed(transparent):
    ff = transparent.astype(np.uint8).copy(); h, w = ff.shape; mk = np.zeros((h + 2, w + 2), np.uint8)
    for x in range(w):
        for y in (0, h - 1):
            if ff[y, x] == 1: cv2.floodFill(ff, mk, (x, y), 2)
    for y in range(h):
        for x in (0, w - 1):
            if ff[y, x] == 1: cv2.floodFill(ff, mk, (x, y), 2)
    return ff == 1

# length: a long/maxi variant must cover the legs, a mini/short one must bare more of them, measured as bare-leg pixels
# (legmask.py's mask) below 62% of the height. The sprite frame ends mid-shin, so a maxi leaves almost none visible.
# Hem position was tried first and rejected: shoes count as garment, so most parents measured as floor length.
# Measured over the 66 length variants (2026-11-30): 9 of the 10 manually flagged ones fail, and every failure checked
# by eye was real (the "long" polka/pink/floral dresses came out SHORTER than their floor-length parents; maxi skirts
# stopped at the knee). Shorts to pants (tornshorts__long) and real minis pass. Misses wrapskirt__maxi (parent already
# near floor length, unchanged): the same-as-parent case belongs to samecheck.py.
LENGTH_SUFFIXES = {"maxi": "longer", "long": "longer", "mini": "shorter", "short": "shorter"}
LEG_BAND = 0.62
def leg_px(d, man):
    lay = [l for l in man["layers"] if l["name"] == "legs"]
    if lay and os.path.exists(os.path.join(d, lay[0]["file"])):
        m = np.array(Image.open(os.path.join(d, lay[0]["file"])).convert("RGBA"))[..., 3] > 128
    else:
        from legmask import leg_mask          # pose model: only loaded when the mask was not saved yet
        m = leg_mask(d, man)
    return int(m[int(m.shape[0] * LEG_BAND):].sum())

def length_check(d, man, pdir, suf):
    a = leg_px(pdir, json.load(open(os.path.join(pdir, "manifest.json")))); b = leg_px(d, man)
    ok = (b < 5000 and b <= 0.7 * a + 1500) if LENGTH_SUFFIXES[suf] == "longer" else b >= 1.3 * a + 2000
    return {"pass": bool(ok), "want": LENGTH_SUFFIXES[suf], "parentLegPx": a, "legPx": b}

# sleeve colour (WARNING only, not a gate): garment pixels added over the parent's bare skin compared with the parent
# garment colours next to them (Lab). Catches 7 of the 14 flagged "separate undershirt" sleeves at dE 20, with 4 false
# hits (sleeves added over underwear or a swimsuit are a different colour by design), and cannot see a plain navy
# sleeve on a navy polka-dot dress, so it only marks the outfit for review.
SLEEVE_DE = 20.0
def _garment_lab(d, man):
    lay, _ = compose(d, man); H, W = next(iter(lay.values())).shape[:2]
    rgb = np.ones((H, W, 3), np.float32); garm = np.zeros((H, W), bool)
    for n in man["order"]:
        if n not in lay or n == "legs": continue
        a = lay[n][..., 3:4] / 255.0; rgb = rgb * (1 - a) + lay[n][..., :3] / 255.0 * a
        if n not in ("skin", "hair", "eyes", "ink"): garm |= lay[n][..., 3] > 128
    skin = (lay["skin"][..., 3] > 128) & ~garm if "skin" in lay else np.zeros((H, W), bool)
    lab = cv2.cvtColor((rgb * 255).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
    lab[..., 0] *= 100 / 255; lab[..., 1:] -= 128
    return garm, skin, lab

def sleeve_mismatch(d, man, pdir):
    gv, _, lv = _garment_lab(d, man); gp, sp, lp = _garment_lab(pdir, json.load(open(os.path.join(pdir, "manifest.json"))))
    if gv.shape != gp.shape: return None
    add = cv2.morphologyEx((gv & sp).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    if add.sum() < 400: return None
    near = (cv2.dilate(add.astype(np.uint8), np.ones((61, 61), np.uint8)) > 0) & gp
    px = lp[near if near.sum() > 300 else gp]
    if len(px) < 50: return None
    px = px[np.random.default_rng(0).choice(len(px), min(len(px), 20000), replace=False)]
    _, lbl, c = cv2.kmeans(px, 4, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 2, cv2.KMEANS_PP_CENTERS)
    c = c[np.bincount(lbl.ravel(), minlength=4) / len(lbl) > 0.08]
    return float(np.min(np.linalg.norm(c - np.median(lv[add], axis=0), axis=1)))

WRIST_CONF = 0.5
def check(d, base=None):
    cfg, bman, blay, bcomp = base or load_base()
    man = json.load(open(os.path.join(d, "manifest.json"))); lay, alpha = compose(d, man)
    fig = alpha > 0.16; res = {}
    # islands: everything not connected to the main figure
    n, cc, st = components(fig)
    main = 1 + int(np.argmax(st[1:, 4])) if n > 1 else 0
    others = [int(st[i, 4]) for i in range(1, n) if i != main]
    res["islands"] = {"pass": sum(a for a in others if a >= 30) < 150, "largest": max(others, default=0), "count": sum(1 for a in others if a >= 30)}
    # fragments per recolourable layer, ignoring the head (skin showing between hair strands is the base's own art).
    # A piece is FLOATING (a defect) when most of the ring around it is see-through; a piece embedded in the figure is
    # only a labelling slip (e.g. a badge parsed as skin) that affects recolouring, reported as a warning.
    head = np.zeros(fig.shape, bool)
    for n_ in cfg["headLayers"]: head |= blay[n_][..., 3] > 40
    head = cv2.dilate(head.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    frag = {}; floating = 0; slips = 0
    for name in ("top", "bottom", "skin"):
        if name not in lay: continue
        m = (lay[name][..., 3] > 40) & ~head; n2, c2, s2 = components(m)
        if n2 <= 1: continue
        big = s2[1:, 4].max(); fl = sl = 0
        for i in np.nonzero((s2[:, 4] >= 15) & (s2[:, 4] < 0.02 * big))[0]:
            if i == 0: continue
            piece = c2 == i; ring = (cv2.dilate(piece.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & ~piece
            if (~fig[ring]).mean() > 0.5: fl += int(s2[i, 4])
            else: sl += int(s2[i, 4])
        frag[name] = {"floating": fl, "mislabelled": sl}; floating += fl; slips += sl
    res["fragments"] = {"pass": floating < 150, "floating": floating, "layers": frag}
    # holes: enclosed transparency where the base was solid, ignoring slivers along a slightly moved arm
    # only where the BASE had clothing (its torso and legs): a gap where the base's arm used to be just means the
    # outfit's arm sits a little differently, which is fine
    bcloth = np.zeros(fig.shape, bool)
    for n_ in bman["order"]:
        if n_ not in cfg["headLayers"] and n_ not in (cfg["skinLayer"], cfg["inkLayer"]) and n_ in blay: bcloth |= blay[n_][..., 3] > 200
    if "torsoX" in cfg: x0, x1 = cfg["torsoX"]; bcloth[:, :x0] = False; bcloth[:, x1:] = False  # sleeves excluded
    bsolid = cv2.erode(bcloth.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0; hole = enclosed(~fig) & bsolid
    hole = cv2.morphologyEx(hole.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
    # a gap bordered partly by SKIN is the space between an arm and the body (a hand on the hip, an arm held away), i.e. a
    # different pose, not a missing patch of cloth; a real tear is surrounded by cloth on every side
    skin_now = (lay[cfg["skinLayer"]][..., 3] > 120) if cfg["skinLayer"] in lay else np.zeros_like(hole)
    hn, hc, hs, _ = cv2.connectedComponentsWithStats(hole.astype(np.uint8), 8)
    # judge each flagged piece by the WHOLE see-through gap it belongs to: the flagged piece is only the part where the
    # base was solid, and its own border is mostly cloth even when the gap is the space inside a bent arm (measured:
    # whole-gap borders 32-65% skin for hand-on-hip poses, flagged-piece borders often under 20%)
    gaps = enclosed(~fig); gn, gc, _, _ = cv2.connectedComponentsWithStats(gaps.astype(np.uint8), 8)
    for i in range(1, hn):
        comp = hc == i; ids = np.unique(gc[comp]); ids = ids[ids > 0]
        whole = np.isin(gc, ids) if len(ids) else comp
        ring = (cv2.dilate(whole.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & ~whole & fig
        if ring.any() and skin_now[ring].mean() > 0.2: hole &= ~comp
    res["holes"] = {"pass": int(hole.sum()) < 150, "area": int(hole.sum())}
    # face: base skin above the shoulders must be untouched
    sk = cfg["skinLayer"]; bs = blay[sk][..., 3] > 200; H = bs.shape[0]
    ys = np.nonzero(bs)[0]; top = ys.min(); face = bs.copy(); face[int(top + 0.12 * H):] = False
    same = (lay[sk][..., 3] > 200) & face if sk in lay else np.zeros_like(face)
    fr = float(same.sum() / max(1, face.sum()))
    res["face"] = {"pass": fr > 0.95, "kept": round(fr, 3)}
    # hands: the base's hands are its lowest skin (fingertips upward); the outfit must still show skin there. Long
    # sleeves may cover the forearm, so only the hand itself is tested, with slack for a slightly moved hand.
    ys_, xs_ = np.nonzero(bs); order_ = np.argsort(-ys_)[:1500]
    hand = np.zeros_like(bs); hand[ys_[order_], xs_[order_]] = True
    near = cv2.dilate(((lay[sk][..., 3] > 120) if sk in lay else np.zeros_like(bs)).astype(np.uint8), np.ones((31, 31), np.uint8)) > 0
    hr = float((near & hand).sum() / max(1, hand.sum()))
    if man.get("method") == "align":
        # aligned outfits use the SOURCE's own hands, drawn wherever that artist put them (on a hip, behind the back).
        # Find both wrists with the pose model on the composed sprite and require a hand-sized patch of skin at each
        # visible one; a wrist the model cannot see (hidden behind the body) is not tested.
        from pose import keypoints
        comp = np.zeros(alpha.shape + (4,), np.uint8); c3 = np.full(alpha.shape + (3,), 200.0)
        for n_ in man["order"]:
            b_ = lay[n_].astype(np.float32); a_ = b_[..., 3:] / 255; c3 = b_[..., :3] * a_ + c3 * (1 - a_)
        comp[..., :3] = c3.astype(np.uint8); comp[..., 3] = 255
        k = keypoints(Image.fromarray(comp), (0, 0, comp.shape[1] - 1, comp.shape[0] - 1)); skin_m = (lay[sk][..., 3] > 120) if sk in lay else np.zeros_like(bs)
        found = {}; drawn = {}
        for sd in ("L", "R"):
            x, y, conf = float(k["wr" + sd][0]), float(k["wr" + sd][1]), float(k["wr" + sd][2]); x, y, r = int(round(x)), int(round(y)), 34
            if conf < WRIST_CONF: continue  # hidden (behind the back, in a pocket): nothing to test
            if not (0 <= x < skin_m.shape[1] and 0 <= y < skin_m.shape[0]): continue
            found[sd] = int(skin_m[max(0, y - r):y + r, max(0, x - r):x + r].sum())
            drawn[sd] = round(float((alpha[max(0, y - 18):y + 18, max(0, x - 18):x + 18] > 0.5).mean()), 2)
                # what this catches is a hand ERASED (a hole where the wrist is). A hand in a pocket, in a glove, behind the
        # back or under a sleeve is a pose or a garment choice: something is drawn at the wrist either way.
        res["hands"] = {"pass": bool(drawn) and all(v > 0.5 for v in drawn.values()), "drawnAtWrist": drawn, "skinAtWrist": found}
    else:
        # pose transfers keep the base's own hands, so they must still be there in full
        res["hands"] = {"pass": hr > 0.6, "covered": round(hr, 3)}
    # staleInk: the base uniform's line art (collar, placket, belt pouch) left drawn over skin the new outfit bares.
    # Measured over all 574 outfits: 0 px for every clean build, 351 to 1012 px for the five legacy builds that kept
    # the base ink (date, jogging, elegant, flight, police_long), which show an outlined collar on a bare neck.
    if cfg["inkLayer"] in lay:
        cover = np.zeros(fig.shape, bool)
        for n_ in man["order"]:
            if n_ in lay and n_ not in (sk, cfg["inkLayer"]) and n_ not in cfg["headLayers"]: cover |= lay[n_][..., 3] > 128
        bare = (lay[sk][..., 3] > 128) & ~cover & bcloth if sk in lay else np.zeros_like(fig)
        stale = int(((lay[cfg["inkLayer"]][..., 3] > 100) & bare).sum())
        res["staleInk"] = {"pass": stale < 150, "px": stale}
    # edgeJag: stair-stepped/torn silhouette (matting cut the sleeve and pant outlines into teeth). Ratio of the raw
    # outline length to a 3 px-smoothed outline. Measured over 574 outfits: median 1.14; the screenshot-flagged
    # jogging/police_long variants 1.28-1.33. Fails at 1.27 (46 of 574).
    m8 = (alpha > 0.5).astype(np.uint8); s8 = (cv2.GaussianBlur(m8.astype(np.float32), (0, 0), 3) > 0.5).astype(np.uint8)
    per = lambda x: sum(cv2.arcLength(c, True) for c in cv2.findContours(x, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0])
    jag = round(per(m8) / max(1.0, per(s8)), 3)
    res["edgeJag"] = {"pass": jag < 1.27, "ratio": jag}
    # lineage: a variant is an edit of a parent outfit and inherits its defects (the date variants carry the date
    # outfit's stray collar lines baked into their skin), so it cannot pass when its parent fails
    par = man.get("variantOf")
    if par:
        here = os.path.dirname(os.path.abspath(d))      # a variant moved to derived/_failed/ still finds its parent
        pdir = next((x for x in (os.path.join(here, par), os.path.join(os.path.dirname(here), par)) if os.path.exists(os.path.join(x, "manifest.json"))), os.path.join(here, par))
        pm = os.path.join(pdir, "manifest.json")
        if os.path.exists(pm):
            pq = json.load(open(pm)).get("qc", {})
            res["lineage"] = {"pass": pq.get("pass", True) and not pq.get("failed"), "parent": par, "parentFailed": pq.get("failed", [])}
    # length also applies to an outfit built from a length reference (refs/length/, no variantOf): its parent is the
    # outfit named before the "__" in its own id. Without this the reference-built denimskirt__maxi was never measured.
    suf = man.get("id", os.path.basename(os.path.abspath(d))).rsplit("__", 1)[-1] if "__" in man.get("id", "") else None
    if suf in LENGTH_SUFFIXES:
        lpar = par or man["id"].rsplit("__", 1)[0]
        here = os.path.dirname(os.path.abspath(d))
        lpd = next((x for x in (os.path.join(here, lpar), os.path.join(os.path.dirname(here), lpar)) if os.path.exists(os.path.join(x, "manifest.json"))), None)
        if lpd: res["length"] = length_check(d, man, lpd, suf)
    ok = all(v["pass"] for v in res.values())
    warn = [f"{slips} px of garment/skin labelling slips (recolour may tint them wrong)"] if slips > 300 else []
    if par and man.get("outfitKind", "").endswith("__longsleeve") and os.path.exists(os.path.join(pdir, "manifest.json")):
        de = sleeve_mismatch(d, man, pdir)
        if de is not None and de >= SLEEVE_DE: warn.append(f"new sleeves differ from the garment (dE {de:.1f}): possible separate undershirt")
    res = json.loads(json.dumps(res, default=lambda o: o.item() if hasattr(o, "item") else str(o)))
    return {"pass": bool(ok), "warnings": warn, "checks": res, "failed": [k for k, v in res.items() if not v["pass"]]}

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("dirs", nargs="+"); ap.add_argument("--base", default=None)
    ap.add_argument("--write", action="store_true", help="store the result in each manifest (the kit build reads it)")
    a = ap.parse_args(); base = load_base(a.base); bad = 0
    for d in a.dirs:
        r = check(d, base); bad += not r["pass"]
        print(("PASS " if r["pass"] else "FAIL ") + os.path.basename(d.rstrip("/")),
              " ".join(f"{k}={'ok' if v['pass'] else 'X'}" for k, v in r["checks"].items()),
              json.dumps({k: {kk: vv for kk, vv in v.items() if kk not in ('pass', 'layers')} for k, v in r["checks"].items() if not v["pass"]}), *r["warnings"])
        if a.write:
            mp = os.path.join(d, "manifest.json"); m = json.load(open(mp)); m["qc"] = r; json.dump(m, open(mp, "w"), indent=1)
    sys.exit(1 if bad else 0)
