# Same-character outfit import: the source is the SAME character drawn in the same pose and style as the medic base
# (only scale/position differ), so no re-posing or restyling is needed. One similarity transform (scale + rotation +
# shift) fitted on stable keypoints registers it to the medic frame; the medic's head (hair, eyes, face, its ink) is kept
# so every outfit shares one face and stays compatible with every hairstyle, and everything below the chin (clothes,
# arms, legs, hands) comes straight from the source drawing, line work included.
#   python align.py <src.jpg|png> <out_dir> --id medic_bun_x_<k> --label "<label>" [--debug]
import os, sys, json, argparse, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from parse import parse, LABELS
from transfer import kp, lum
from base import load_base
import datetime

L = {n: i for i, n in enumerate(LABELS)}
FIT = ["nose", "eyeL", "eyeR", "shL", "shR", "hipL", "hipR"]

def similarity(src_pts, dst_pts):
    M, _ = cv2.estimateAffinePartial2D(np.float32(src_pts), np.float32(dst_pts), method=cv2.LMEDS)
    return M

def figure_mask(img, lab):
    # parse gives the figure; tighten it against the plain background by colour distance from the border colour
    border = np.concatenate([img[:4].reshape(-1, 3), img[-4:].reshape(-1, 3), img[:, :4].reshape(-1, 3), img[:, -4:].reshape(-1, 3)]).astype(np.float32)
    d = np.min([np.linalg.norm(img.astype(np.float32) - c, axis=-1) for c in border[:: max(1, len(border) // 64)]], axis=0)
    fg = (lab != L["bg"]) | (d > 38)
    fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, cc, st, _ = cv2.connectedComponentsWithStats(fg, 8)
    keep = np.argmax(st[1:, 4]) + 1 if n > 1 else 0
    fg = cc == keep
    # fill holes (light shirts read as background by the colour test)
    ff = (~fg).astype(np.uint8); h, w = ff.shape; m = np.zeros((h + 2, w + 2), np.uint8); cv2.floodFill(ff, m, (0, 0), 2)
    # fill enclosed pockets only when they are NOT background-coloured: a white shirt the colour test missed is filled,
    # the background seen through the gap between an arm and the body is not
    hn, hc, _, _ = cv2.connectedComponentsWithStats((ff == 1).astype(np.uint8), 8)
    for i in range(1, hn):
        comp = hc == i
        if (d[comp] > 38).mean() > 0.5: fg |= comp
    # peel the anti-aliased rim that still carries the background colour (a pale halo on a grey game backdrop)
    for _ in range(3):
        rim = fg & (cv2.dilate((~fg).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0)
        fg &= ~(rim & (d < 70))
    return fg

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("src")
    ap.add_argument("--key", required=True, help="short outfit key; the id is the base's idPrefix + key")
    ap.add_argument("--label", required=True); ap.add_argument("--base", default=None, help="base config JSON (default bases/medic.json)")
    ap.add_argument("--out", default=None, help="output folder (default <base outDir>/<id>)")
    # provenance: recorded on every outfit so nothing unlicensed can be published by accident
    ap.add_argument("--license", default="owner-supplied"); ap.add_argument("--author", default=""); ap.add_argument("--source-url", default="")
    ap.add_argument("--debug", action="store_true")
    ap.add_argument("--keep-hair", action="store_true", help="keep the source's hair BELOW the chin (a braid or long hair over the shoulder), merged into the hair layer so it recolours with the hair")
    a = ap.parse_args()
    cfg, man, lay, mcomp = load_base(a.base); Ht, Wt = mcomp.shape[:2]
    a.id = cfg["idPrefix"] + a.key; a.out = a.out or os.path.join(cfg["outDir"], a.id)
    src = np.array(Image.open(a.src).convert("RGB"))
    ls = parse(Image.fromarray(src)); fg = figure_mask(src, ls)
    srcA = np.dstack([src, (fg * 255).astype(np.uint8)])
    ks = kp(np.dstack([src, np.full(src.shape[:2], 255, np.uint8)])); kt = kp(mcomp)
    M = similarity([ks[n] for n in FIT], [kt[n] for n in FIT])
    W = lambda im, interp=cv2.INTER_LINEAR: cv2.warpAffine(im, M, (Wt, Ht), flags=interp, borderValue=0)
    w = W(srcA); wl = W(ls, cv2.INTER_NEAREST); wfg = w[..., 3] > 127
    # head line: just below the medic's chin (lowest face pixel near the centre line)
    # chin from the medic's own face: lowest face-skin pixel in the column band under the nose
    nx, ny = kt["nose"]; shy = (kt["shL"][1] + kt["shR"][1]) / 2
    lt = parse(Image.fromarray(mcomp)); col = lt[int(ny):int(shy), int(nx) - 3:int(nx) + 4]
    off = np.nonzero(~(col == L["face"]).any(1))[0]
    chin = int(ny + off[0]) if len(off) else int(ny + 0.5 * (shy - ny))
    yy = np.mgrid[0:Ht, 0:Wt][0]
    blend = np.clip((yy - chin + 6) / 12.0, 0, 1).astype(np.float32)  # 12 px feather into the neck
    below = yy > chin - 6  # source starts inside the feather
    cloth = np.isin(wl, [L[k] for k in ("upper", "dress", "scarf")]) & wfg & below
    lower = np.isin(wl, [L[k] for k in ("pants", "skirt", "belt", "shoeL", "shoeR", "bag")]) & wfg & below
    # tattooed or printed arms: the clothes parser reads a sleeve tattoo as a SLEEVE, which would recolour the arm with
    # the shirt. Inside each arm's shoulder-elbow-wrist corridor, "cloth" whose colour (ink blurred away) matches the
    # skin is moved to skin. A real sleeve has its own fabric colour and is left alone.
    tp = lambda n: M @ np.array([ks[n][0], ks[n][1], 1.0])
    shw = np.linalg.norm(tp("shL") - tp("shR")); arm = np.zeros((Ht, Wt), bool); YX = np.mgrid[0:Ht, 0:Wt].astype(np.float32)
    for sd in ("L", "R"):
        for a_, b_ in (("sh", "el"), ("el", "wr")):
            A, B = tp(a_ + sd), tp(b_ + sd); v = B - A; L2 = max(float(v @ v), 1.0)
            t = np.clip(((YX[1] - A[0]) * v[0] + (YX[0] - A[1]) * v[1]) / L2, 0, 1)
            dd = np.hypot(YX[1] - (A[0] + t * v[0]), YX[0] - (A[1] + t * v[1])); arm |= dd < 0.24 * shw
    sk_ref = np.isin(wl, [L[k] for k in ("face", "armL", "armR", "legL", "legR")]) & wfg & below
    if sk_ref.sum() > 200 and arm.any():
        lab_img = cv2.cvtColor(cv2.medianBlur(w[..., :3], 15), cv2.COLOR_RGB2LAB).astype(np.float32)
        ref = np.median(lab_img[sk_ref], axis=0)
        skinlike = np.linalg.norm(lab_img[..., 1:] - ref[1:], axis=-1) < 10
        moved = cloth & arm & skinlike
        moved = cv2.morphologyEx(moved.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
        cloth &= ~moved
    # what is left of "cloth" on the arm after that is either a real sleeve (large) or an accessory: a watch, bracelet,
    # glove or wristband (small). Accessories go to a non-recolouring "fixed" layer, like the base's own fixed art.
    acc = np.zeros((Ht, Wt), bool)
    if arm.any():
        rest = cloth & arm; n3, c3, s3, _ = cv2.connectedComponentsWithStats(rest.astype(np.uint8), 8)
        for i in range(1, n3):
            if s3[i, 4] >= 0.03 * max(1, cloth.sum()): continue
            pc = c3 == i; ring = (cv2.dilate(pc.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & ~pc
            if not (ring & cloth & ~arm).any(): acc |= pc  # an island on the arm, not the end of the garment
        cloth &= ~acc
    # dress/skirt boundary: anything the parser left unlabelled inside the figure joins the nearest garment or skin
    body = wfg & below & ~cloth & ~lower & ~np.isin(wl, [L["hair"], L["bg"]])  & ~acc
    def rgba(m, rgb, alpha=None):
        o = np.zeros((Ht, Wt, 4), np.uint8); o[..., :3] = rgb; o[..., 3] = 255 if alpha is None else alpha; o[~m] = 0; return o
    # skin: medic head/neck above the line, source below, feathered so the neck has no seam
    mskin = lay[cfg["skinLayer"]].astype(np.float32); mskin[yy > chin + 6, 3] = 0  # medic body skin never shows: only its face/neck top
    sskin = np.where(body[..., None], w, 0).astype(np.float32)
    sa = body.astype(np.float32) * blend; ma = (mskin[..., 3] / 255) * (1 - blend)
    tot = np.clip(sa + ma, 1e-6, None)
    skin_rgb = (sskin[..., :3] * sa[..., None] + mskin[..., :3] * ma[..., None]) / tot[..., None]
    skin = rgba(tot > 0.02, skin_rgb.astype(np.uint8), (np.clip(tot, 0, 1) * 255).astype(np.uint8))
    # medic ink only on the head; the source's own line work is already in its pixels
    ink = lay[cfg["inkLayer"]].copy(); ink[below & (lay[cfg["inkLayer"]][..., 3] > 0), 3] = (ink[below & (lay[cfg["inkLayer"]][..., 3] > 0), 3] * (1 - blend[below & (lay[cfg["inkLayer"]][..., 3] > 0)])).astype(np.uint8)
    out = {"skin": skin, "bottom": rgba(lower, w[..., :3]), "top": rgba(cloth, w[..., :3]), "ink": ink, **{n: lay[n] for n in cfg["headLayers"]}}
    out["fixed"] = rgba(acc, w[..., :3])
    if a.keep_hair:
        # the base's head stays; only hair hanging below the chin (a braid, long hair over the shoulder) comes from the
        # source. Each hanging strand is extended UP its own columns until it tucks under the base's hair, and its
        # colours are matched to the base hair so it reads as the same hair, not a paler clip-on.
        hsrc = (wl == L["hair"]) & wfg
        low = cv2.morphologyEx((hsrc & (yy > chin - 6)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        nh, ch_, sh2, _ = cv2.connectedComponentsWithStats(low, 8)
        bh = lay[cfg["headLayers"][0]][..., 3] > 200
        add = np.zeros((Ht, Wt), bool)
        for i in range(1, nh):
            if sh2[i, 4] < 300: continue
            x0_, x1_ = sh2[i, 0] - 6, sh2[i, 0] + sh2[i, 2] + 6
            ext = hsrc.copy(); ext[:, :max(0, x0_)] = False; ext[:, x1_:] = False; ext[:max(0, chin - 90)] = False
            nn, cc_, _, _ = cv2.connectedComponentsWithStats(((ch_ == i) | ext).astype(np.uint8), 8)
            lbls = np.unique(cc_[ch_ == i]); add |= np.isin(cc_, lbls[lbls > 0])
        add &= ~bh
        if add.any() and bh.any():
            hl = out["hair"].copy(); labs = cv2.cvtColor(w[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
            labb = cv2.cvtColor(lay["hair"][..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
            mu_s, sd_s = labs[add].mean(0), labs[add].std(0) + 1e-3; mu_b, sd_b = labb[bh].mean(0), labb[bh].std(0)
            matched = np.clip((labs - mu_s) / sd_s * sd_b + mu_b, 0, 255).astype(np.uint8)
            rgb = cv2.cvtColor(matched, cv2.COLOR_LAB2RGB)
            hl[add, :3] = rgb[add]; hl[add, 3] = 255; out["hair"] = hl
        for k_ in ("top", "bottom", "skin", "fixed"): out[k_][add] = 0
    # drop anything not attached to the figure (background specks the matte let through)
    union = np.zeros((Ht, Wt), bool)
    for b in out.values(): union |= b[..., 3] > 40
    n_, cc_, st_, _ = cv2.connectedComponentsWithStats(union.astype(np.uint8), 8)
    if n_ > 1:
        stray = np.isin(cc_, [i for i in range(1, n_) if i != 1 + int(np.argmax(st_[1:, 4]))])
        for k_ in ("skin", "top", "bottom"): out[k_][stray] = 0
    # boundary pixels between garment and skin layers join whichever neighbouring layer their colour matches best
    # (local masked average), so a parser edge that strays half a stroke into the arm does not recolour with the shirt
    labc = cv2.cvtColor(w[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    keys = ("top", "bottom", "skin"); masks = {k_: out[k_][..., 3] > 40 for k_ in keys}
    loc = {}
    for k_ in keys:
        mk_ = masks[k_].astype(np.float32); den = cv2.GaussianBlur(mk_, (0, 0), 8) + 1e-4
        loc[k_] = np.dstack([cv2.GaussianBlur(labc[..., c] * mk_, (0, 0), 8) / den for c in range(3)]); loc[k_ + "_n"] = den
    for _ in range(3):
        for k_ in keys:
            edge = masks[k_] & (yy > chin + 6)
            others = [o for o in keys if o != k_]
            near = {o: (cv2.dilate(masks[o].astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) for o in others}
            edge &= np.any([near[o] for o in others], axis=0)
            if not edge.any(): continue
            dk = np.linalg.norm(labc - loc[k_], axis=-1)
            for o in others:
                do = np.linalg.norm(labc - loc[o], axis=-1)
                mv = edge & near[o] & (loc[o + "_n"] > 0.05) & (do + 8 < dk)
                if mv.any():
                    out[o][mv, :3] = out[k_][mv, :3]; out[o][mv, 3] = out[k_][mv, 3]; out[k_][mv] = 0
                    masks[o] |= mv; masks[k_] &= ~mv; edge &= ~mv
    # crumbs: tiny pieces of one layer left behind by the relabelling join whichever layer surrounds them, or are
    # dropped when they float free (a 1-2 px rim the matte let through)
    for _ in range(2):
        for k_ in ("top", "bottom", "skin"):
            m_ = out[k_][..., 3] > 40
            n2, c2, s2, _ = cv2.connectedComponentsWithStats(m_.astype(np.uint8), 8)
            if n2 <= 2: continue
            big = s2[1:, 4].max(); st_y = s2[:, 1] + s2[:, 3]  # piece bottom row; head crumbs (skin between hair) are the base art
            for i in range(1, n2):
                if s2[i, 4] >= max(150, 0.02 * big) or st_y[i] < chin + 6: continue
                piece = c2 == i; ring = (cv2.dilate(piece.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & ~piece
                votes = {o: int((out[o][..., 3][ring] > 40).sum()) for o in ("top", "bottom", "skin") if o != k_}
                tgt = max(votes, key=votes.get)
                if votes[tgt] > 0.3 * ring.sum():
                    out[tgt][piece, :3] = out[k_][piece, :3]; out[tgt][piece, 3] = out[k_][piece, 3]
                out[k_][piece] = 0
    order = ["skin", "bottom", "top", "fixed", "hair", "eyes", "ink"]
    os.makedirs(a.out, exist_ok=True); layers = []
    for n in order:
        b = out[n]; m = b[..., 3] > 0
        if not m.any(): continue
        Image.fromarray(b).save(os.path.join(a.out, n + ".webp"), lossless=True)
        sel = b[..., 3] > 200
        base = b[..., :3][sel].reshape(-1, 3).mean(0) if sel.any() else np.array([128, 128, 128])
        Lb = float(lum(b[..., :3][sel].reshape(-1, 1, 3)).mean()) if sel.any() else 0.5
        layers.append({"name": n, "file": n + ".webp", "base": "#%02x%02x%02x" % tuple(int(v) for v in base), "Lb": round(Lb, 3), "pixels": int(m.sum())})
    names = [l["name"] for l in layers]
    mm = dict(man); mm.update({"id": a.id, "label": f"{cfg['labelPrefix']} ({a.label})", "base": cfg["id"], "bind": {k: v for k, v in cfg["bind"].items() if k in names},
              "order": [n for n in order if n in names], "overlay": None, "outfitKind": "x_" + a.key, "outfitLabel": a.label,
              "transferredFrom": os.path.basename(a.src), "method": "align",
              "provenance": {"license": a.license, "author": a.author, "sourceUrl": a.source_url, "file": os.path.basename(a.src), "added": datetime.date.today().isoformat()}, "layers": layers})
    json.dump(mm, open(os.path.join(a.out, "manifest.json"), "w"), indent=1)
    if a.debug:
        comp = np.full((Ht, Wt, 3), 200, np.float32)
        for n in order:
            b = out[n].astype(np.float32); al = b[..., 3:] / 255; comp = b[..., :3] * al + comp * (1 - al)
        Image.fromarray(comp.astype(np.uint8)).save(os.path.join(a.out, "_preview.png"))
    from qc import check
    r = check(a.out); mm["qc"] = r; json.dump(mm, open(os.path.join(a.out, "manifest.json"), "w"), indent=1)
    print(a.id, names, "scale %.3f" % np.hypot(M[0, 0], M[0, 1]), "QC", "PASS" if r["pass"] else "FAIL " + ",".join(r["failed"]))

if __name__ == "__main__":
    main()
