#!/usr/bin/env python3
"""Round-trip parser check. Parse an image, rebuild it from its parts (skin parts become the person's own skin tone, background parts the
flat background, garment parts keep their pixels) and compare the rebuild with the original. A pixel that changes colour was mislabelled:
  skin label on a non-skin colour  (garment, hair or tattoo labelled skin: it would turn skin-coloured)
  bg label on a non-background colour (a white tee or pale garment labelled background: it would vanish)
  garment label on an isolated small patch of skin colour (skin carried into a garment piece)
Ink lines and one-pixel edges are excluded. Skin tone is learned per image from the face core (or, with --palette IMG, from that image: the base).
  roundtrip.py [--palette BASE.png] [--fix DIR] IMG [IMG ...]     per-image error rate (share of figure pixels), mean, and a pass count at <= 1%"""
import sys, os, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parse as P
L = {n: i for i, n in enumerate(P.LABELS)}
SKIN = [L[n] for n in ("face", "legL", "legR", "armL", "armR")]
GAR = [L[n] for n in ("upper", "skirt", "pants", "dress", "belt", "scarf")]   # hair and accessories can legitimately be skin-coloured
def load(f, bg=(128, 128, 128)):
    im = Image.open(f)
    if im.mode in ("RGBA", "LA"): c = Image.new("RGB", im.size, bg); c.paste(im, mask=im.convert("RGBA").split()[3]); return c
    return im.convert("RGB")
def palette(rgb, lab, k=4):
    f = lab == L["face"]; f = cv2.erode(f.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=2) > 0
    if f.sum() < 200: f = np.isin(lab, SKIN)
    if f.sum() < 200: return None
    pts = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)[f][::3]
    _, _, cen = cv2.kmeans(pts, min(k, len(pts)), None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS); return cen
def errors(rgb, lab, pal, bgp, skin_tol=24, bg_tol=14):
    """Boolean error maps (skin_wrong, bg_wrong, garment_skin) and the figure-pixel count."""
    lb = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32); g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    ink = cv2.dilate((g < 80).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    edge = cv2.dilate(lab, np.ones((3, 3), np.uint8)) != cv2.erode(lab, np.ones((3, 3), np.uint8))
    dskin = np.min([np.sqrt(((lb - c) ** 2).sum(2)) for c in pal], axis=0); dbg = np.min([np.sqrt(((lb - c) ** 2).sum(2)) for c in bgp], axis=0)
    skin_w = np.isin(lab, SKIN) & (dskin > skin_tol) & ~ink & ~edge
    bg_w = (lab == 0) & (dbg > bg_tol) & ~edge
    gs = np.isin(lab, GAR) & (dskin < 9) & ~ink & ~edge; n, cc, st, _ = cv2.connectedComponentsWithStats(gs.astype(np.uint8), 8)
    small = np.isin(cc, [i for i in range(1, n) if st[i, 4] < 2500]) & gs
    fig = max(1, int(((lab > 0) | (dbg > bg_tol)).sum()))
    return skin_w, bg_w, small, fig
def run(f, pal_img=None):
    rgb = np.array(load(f)); lab = P.parse(Image.fromarray(rgb)); pal = None
    if pal_img is not None: pal = pal_img
    else: pal = palette(rgb, lab)
    if pal is None: return None
    brd = np.concatenate([rgb[:8].reshape(-1, 3), rgb[-8:].reshape(-1, 3), rgb[:, :8].reshape(-1, 3), rgb[:, -8:].reshape(-1, 3)]); bl = cv2.cvtColor(brd[None], cv2.COLOR_RGB2LAB).astype(np.float32)[0]   # walls, floors and gradients: a palette, not one colour
    _, _, bgc = cv2.kmeans(bl[::2], 8, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS)
    s, b, sm, fig = errors(rgb, lab, pal, bgc); return {"skin": int(s.sum()), "bg": int(b.sum()), "garskin": int(sm.sum()), "rate": round(float((s.sum() + b.sum() + sm.sum()) / fig), 4)}, (rgb, lab, s, b, sm)
if __name__ == "__main__":
    a = sys.argv[1:]; pal = None; fix = None
    if "--palette" in a:
        i = a.index("--palette"); r = np.array(load(a[i + 1], (236, 236, 236))); pal = palette(r, P.parse(Image.fromarray(r))); a = a[:i] + a[i + 2:]
    if "--fix" in a: i = a.index("--fix"); fix = a[i + 1]; a = a[:i] + a[i + 2:]; os.makedirs(fix, exist_ok=True)
    rates = []
    for f in a:
        r = run(f, pal)
        if not r: continue
        s, (rgb, lab, sk, bg, sm) = r; rates.append(s["rate"]); print(os.path.basename(f), s)
        if fix:
            n = os.path.splitext(os.path.basename(f))[0]; Image.fromarray(rgb).save(f"{fix}/{n}.png"); np.save(f"{fix}/{n}.lab.npy", lab)
            np.save(f"{fix}/{n}.err.npy", sk | bg | sm)
    print(f"mean error rate {np.mean(rates):.4f}; {sum(r <= 0.01 for r in rates)}/{len(rates)} at <= 1%")

def onbase(base_rgb, img_rgb, lab, shift=4, tol=28):
    """The real use: paste the garment pieces (labels upper/skirt/pants/dress/belt/scarf, shoes, bag, hat, hair) from img onto the base and compare
    with img. A pixel is wrong if no pixel within `shift` px of the same place in the rebuild is within `tol` (LAB) of the original: this forgives the
    few-pixel drift and slight redrawing generators introduce but not a missing garment or skin carried onto the base. Returns error rate, maps."""
    keep = np.isin(lab, GAR + [L[n] for n in ("shoeL", "shoeR", "bag", "hat", "hair", "sunglasses")])
    keep = cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0 if False else keep
    recon = np.where(keep[..., None], img_rgb, base_rgb)
    a = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32); b = cv2.cvtColor(recon, cv2.COLOR_RGB2LAB).astype(np.float32)
    best = np.full(a.shape[:2], 1e9, np.float32)
    for dy in range(-shift, shift + 1, 2):
        for dx in range(-shift, shift + 1, 2):
            bs = np.roll(b, (dy, dx), (0, 1)); best = np.minimum(best, np.sqrt(((a - bs) ** 2).sum(2)))
    head = np.zeros(lab.shape, bool); head[: int(lab.shape[0] * 0.24)] = True      # the head is the base's: only the body is judged
    err = (best > tol) & ~head; fig = max(1, int(((lab > 0) & ~head).sum()))
    return float(err.sum() / fig), err, recon
