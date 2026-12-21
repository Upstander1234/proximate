# New HAIRSTYLE for a base from a same-pose picture of the character with different hair. The source is registered
# with the same similarity transform the outfit import uses (align.py); its hair becomes the new hair layer, the base's
# old hair and the old hair's line work are removed, and any spot the old hair covered that the new hair does not is
# filled from the source's own forehead/neck so no hole shows. Hair colour is NOT baked in as a style: the editor
# recolours hair, so one style serves every colour.
#   python makehair.py <src> --id medic_shaggy --style shaggy --label "Shaggy" [--base bases/medic.json]
# Writes a full sprite family next to the base's own folder (src/avatar/sprites/<id>), discovered by the editor.
import os, sys, json, argparse, datetime, shutil, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from parse import parse, LABELS
from transfer import kp, lum
from base import load_base
from align import similarity, figure_mask, FIT

L = {n: i for i, n in enumerate(LABELS)}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("--id", required=True); ap.add_argument("--style", required=True)
    ap.add_argument("--label", required=True); ap.add_argument("--base", default=None); ap.add_argument("--license", default="owner-supplied")
    ap.add_argument("--author", default=""); ap.add_argument("--debug", action="store_true")
    a = ap.parse_args()
    cfg, man, lay, comp = load_base(a.base); Ht, Wt = comp.shape[:2]
    src = np.array(Image.open(a.src).convert("RGB")); ls = parse(Image.fromarray(src)); fg = figure_mask(src, ls)
    ks = kp(np.dstack([src, np.full(src.shape[:2], 255, np.uint8)])); kt = kp(comp)
    # register on the HEAD (eyes, nose, shoulders): the hair must sit on this face, the hips do not matter here
    pts = ["nose", "eyeL", "eyeR", "shL", "shR"]
    M = similarity([ks[n] for n in pts], [kt[n] for n in pts])
    W = lambda im, it=cv2.INTER_LINEAR: cv2.warpAffine(im, M, (Wt, Ht), flags=it, borderValue=0)
    w = W(src); wl = W(ls, cv2.INTER_NEAREST); wfg = W(fg.astype(np.uint8), cv2.INTER_NEAREST) > 0
    # the parser misses pale strands and labels some outer strands "hat" (no hat is ever asked for): take hat as hair,
    # then grow the hair by colour from what was found, never into the face, arms or past the figure
    hair = np.isin(wl, [L["hair"], L["hat"]]) & wfg
    if hair.sum() > 500:
        lab = cv2.cvtColor(w, cv2.COLOR_RGB2LAB).astype(np.float32)
        core = cv2.erode(hair.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        ref = np.median(lab[core if core.sum() > 200 else hair], 0)
        ab = np.hypot(lab[..., 1] - ref[1], lab[..., 2] - ref[2])
        skin_lbl = np.isin(wl, [L["face"], L["armL"], L["armR"]])
        like = wfg & ~skin_lbl & (ab < 9) & (np.abs(lab[..., 0] - ref[0]) < 45)
        grown = hair | like
        # strand outlines between hair pixels belong to the hair too
        grown |= (cv2.morphologyEx(grown.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0) & wfg & ~skin_lbl
        n, cc, _, _ = cv2.connectedComponentsWithStats(grown.astype(np.uint8), 8)
        ids = np.unique(cc[hair]); hair = np.isin(cc, ids[ids > 0])
    hair = cv2.morphologyEx(hair.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    n, cc, st, _ = cv2.connectedComponentsWithStats(hair.astype(np.uint8), 8)  # drop specks; keep real strands
    hair = np.isin(cc, [i for i in range(1, n) if st[i, 4] > 200])
    # the source's glasses frames get parsed as hair where they cross the temples: around the eyes, near-black hair
    # pixels are frame, not hair (the base keeps its own eyes; glasses are a separate optional layer).
    # A frame is dark RELATIVE TO THE HAIR: with black hair the fixed V < 70 test took the hair itself and cut a
    # rectangular hole beside the eye (masc_afro, 2026-12-01; hair median V ~30). So the cut-off is also kept 45 below
    # the hair's own median brightness, which switches the test off for black hair (frames cannot be told apart there).
    hsv = cv2.cvtColor(w, cv2.COLOR_RGB2HSV); hairV = float(np.median(hsv[..., 2][hair])) if hair.any() else 255.0
    ey = np.nonzero(lay["eyes"][..., 3] > 40)
    if len(ey[0]):
        y0, y1, x0, x1 = ey[0].min() - 30, ey[0].max() + 30, ey[1].min() - 45, ey[1].max() + 45
        zone = np.zeros_like(hair); zone[max(0, y0):y1, max(0, x0):x1] = True
        frame = zone & hair & (hsv[..., 2] < min(70, hairV - 45))
        hair &= ~cv2.dilate(frame.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    old = lay["hair"][..., 3] > 20
    out = {k: v.copy() for k, v in lay.items()}
    newhair = np.zeros_like(lay["hair"]); newhair[..., :3] = w; newhair[..., 3] = np.where(hair, 255, 0)
    out["hair"] = newhair
    # line work of the old hair lives in the ink layer: drop ink that sat on old hair and is not on the face
    if cfg["inkLayer"] in out:
        face = lay[cfg["skinLayer"]][..., 3] > 200
        inkk = out[cfg["inkLayer"]]; kill = (cv2.dilate(old.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & ~cv2.erode(face.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
        inkk[kill & ~hair, 3] = 0; inkk[hair, 3] = 0
        # old hair outline drawn OUTSIDE the old hair mask (wisps, the bun's outer stroke): any head-area ink that is
        # neither on the face nor inside the source figure belongs to hair that no longer exists
        head = np.zeros_like(old); head[: cfg.get("headMaxY", Ht // 3)] = True
        inkk[head & ~wfg & ~cv2.dilate(face.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool), 3] = 0
    # gaps: where the old hair was and the new hair is not, the skin underneath was never drawn. Fill from the source
    # (forehead, ears, neck) inside its own figure; outside the source figure the gap is simply background.
    gap = old & ~hair
    # never copy the source's own backdrop: the parser's face label bleeds a few pixels into it beside the ears, and
    # those pale pixels showed as white smudges where the old (wider) hair had been (masc_wolf, masc_manbun, 2026-12-01).
    # Backdrop = within 22 levels of the median border colour of the source (the generator draws a plain light grey).
    bgc = np.median(np.concatenate([src[:6].reshape(-1, 3), src[-6:].reshape(-1, 3), src[:, :6].reshape(-1, 3), src[:, -6:].reshape(-1, 3)]), 0)
    srcbg = np.abs(w.astype(np.int16) - bgc.astype(np.int16)).max(-1) < 22
    srcskin = np.isin(wl, [L["face"], L["armL"], L["armR"]]) & wfg & ~srcbg
    skin = out[cfg["skinLayer"]]; fill = gap & srcskin & (skin[..., 3] < 200)
    skin[fill, :3] = w[fill]; skin[fill, 3] = 255
    # whatever the base drew on its old hair (bun ties, clips in the fixed layer) goes with the old hair
    headz = np.zeros_like(old); headz[: cfg.get("headMaxY", Ht // 3)] = True
    # base pixels around the OLD hair (its wisps, ties, anti-aliased rim, in whatever layer) that the new head does not
    # explain go too; the face itself (eyes, its skin) is far enough inside to be untouched
    near_old = headz & (cv2.dilate(old.astype(np.uint8), np.ones((15, 15), np.uint8)) > 0)
    eyez = cv2.dilate((lay["eyes"][..., 3] > 20).astype(np.uint8), np.ones((41, 61), np.uint8)) > 0
    drop = near_old & ~hair & ~srcskin & ~eyez
    for k in out:
        if k != "hair": out[k][drop, 3] = 0
    # notches: closed gaps inside the head silhouette (between the new hair and the cheeks) are filled from the source
    from scipy.ndimage import binary_fill_holes
    allm = np.zeros_like(old)
    for k in out: allm |= out[k][..., 3] > 120
    closed = cv2.morphologyEx(allm.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))) > 0
    notch = binary_fill_holes(closed) & ~allm & headz & wfg & ~srcbg
    to_hair = notch & ~srcskin
    out["hair"][to_hair, :3] = w[to_hair]; out["hair"][to_hair, 3] = 255
    # inside the eye zone the source shows glasses frame: paint those pixels from the surrounding hair instead
    hsv2 = cv2.cvtColor(w, cv2.COLOR_RGB2HSV); eyezb = cv2.dilate((lay["eyes"][..., 3] > 20).astype(np.uint8), np.ones((61, 121), np.uint8)) > 0
    fr = ((to_hair | hair) & eyezb & (hsv2[..., 2] < min(90, hairV - 45))); fr = cv2.dilate(fr.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    fr &= out["hair"][..., 3] > 0
    if fr.any():
        out["hair"][..., :3] = cv2.inpaint(out["hair"][..., :3].copy(), fr.astype(np.uint8) * 255, 4, cv2.INPAINT_TELEA)
    to_skin = notch & srcskin
    out[cfg["skinLayer"]][to_skin, :3] = w[to_skin]; out[cfg["skinLayer"]][to_skin, 3] = 255
    # pale rim: the hair mask's outer pixels are the source's anti-aliased edge, half backdrop, and showed as a white
    # outline on a dark scene (masc_manbun, masc_ponytail, masc_afro, 2026-12-01). Peel hair pixels that touch the
    # outside (no layer opaque next to them) and sit within 60 levels of the backdrop colour, up to 3 pixels deep.
    for _ in range(3):
        anyop = np.zeros_like(old)
        for k in out: anyop |= out[k][..., 3] > 0
        outside = cv2.dilate((~anyop).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        hv = out["hair"]; pale = np.abs(hv[..., :3].astype(np.int16) - bgc.astype(np.int16)).max(-1) < 60
        rim = (hv[..., 3] > 0) & outside & pale
        if not rim.any(): break
        hv[rim, 3] = 0
    # backdrop pockets between strands (between a bun and the crown) never touch the outside, so the peel above misses
    # them; measured on masc_manbun: 127 pale hair pixels, median 17 levels from the backdrop. Any hair pixel within 30
    # levels of the backdrop is backdrop (hair highlights of every hair colour sit further away) and becomes see-through.
    pocket = (out["hair"][..., 3] > 0) & (np.abs(out["hair"][..., :3].astype(np.int16) - bgc.astype(np.int16)).max(-1) < 30)
    out["hair"][pocket, 3] = 0
    od =os.path.normpath(os.path.join(cfg["layersDir"], "..", a.id)); os.makedirs(od, exist_ok=True)
    layers = []
    for l in man["layers"]:
        b = out[l["name"]]
        if not (b[..., 3] > 0).any(): continue
        Image.fromarray(b).save(os.path.join(od, l["file"]), lossless=True)
        sel = b[..., 3] > 200; L2 = dict(l)
        if sel.any():
            L2["base"] = "#%02x%02x%02x" % tuple(int(x) for x in b[..., :3][sel].reshape(-1, 3).mean(0))
            L2["Lb"] = round(float(lum(b[..., :3][sel].reshape(-1, 1, 3)).mean()), 3)
        L2["pixels"] = int((b[..., 3] > 0).sum()); layers.append(L2)
    m = dict(man); m.update({"id": a.id, "label": f"{man['label'].split(' (')[0]} ({a.label})", "hairStyle": a.style, "hairLabel": a.label,
        "layers": layers, "order": [x for x in man["order"] if x in {l['name'] for l in layers}],
        "hairFrom": {"license": a.license, "author": a.author, "file": os.path.basename(a.src), "added": datetime.date.today().isoformat()}})
    json.dump(m, open(os.path.join(od, "manifest.json"), "w"), indent=2)
    if a.debug:
        c = np.full((Ht, Wt, 3), 200, np.float32)
        for nme in m["order"]:
            b = out[nme].astype(np.float32); al = b[..., 3:] / 255; c = b[..., :3] * al + c * (1 - al)
        Image.fromarray(c.astype(np.uint8)).save(os.path.join(os.path.dirname(__file__), "..", "derived", f"_{a.id}_preview.png"))
    print(a.id, "hair px", int(hair.sum()), "gap filled", int(fill.sum()), "scale %.3f" % np.hypot(M[0, 0], M[0, 1]))

if __name__ == "__main__":
    main()
