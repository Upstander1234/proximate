#!/usr/bin/env python3
"""Gate for a generated outfit-on-base image (Gemini / FLUX / anything) before it becomes a training pair.
Resizes it to the base's canvas and measures how far the body moved from the blank base:
  head  : mean abs RGB difference over the head rows (bald head and face must not change)
  face  : IoU of the parser's face mask against the base's face mask
  hands : IoU of the figure silhouette in the shoulder-to-hip rows against the base's (arms hang where the base's do)
  bg    : the corner colour must be a flat light grey
Pass: raw head <= 25 and raw face overlap >= 0.50 (head already roughly in place), seam <= 14 (neck continues the base's skin after the head is grafted back from the base), hands >= 0.55, bg flat. The saved image has the base's head grafted in.
  gate_generated.py BASE_PNG [--save DIR] IMG [IMG ...]   (--save writes the registered image of every passer)      prints a line per image; exit 1 if any fail"""
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../transfer"))
import parse as P
L = P.LABELS; FACE = L.index("face"); ARMS = [L.index("armL"), L.index("armR")]
def prep(f, size, bg=(236, 236, 236)):
    im = Image.open(f).convert("RGBA"); c = Image.new("RGB", im.size, bg); c.paste(im, mask=im.split()[3]); k = int(c.height * 0.012); c = c.crop((0, k, c.width, c.height))   # generators leave a dark strip on the top edge
    return c.resize(size, Image.LANCZOS)
def bbox(m):
    ys, xs = np.nonzero(m); return (xs.min(), ys.min(), xs.max(), ys.max()) if len(xs) else None
def register(base, img, lb, li):
    """Similarity (scale + shift, no rotation) that lays the generated image's face box on the base's; generators drift a few percent."""
    import cv2
    top = np.zeros(lb.shape, bool); top[: int(lb.shape[0] * 0.28)] = True
    bb, bi = bbox((lb == FACE) & top), bbox((li == FACE) & top)
    if not bb or not bi: return img, li
    s = (bb[3] - bb[1]) / max(1, bi[3] - bi[1]); cx, cy = (bi[0] + bi[2]) / 2, (bi[1] + bi[3]) / 2; tx, ty = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
    M = np.array([[s, 0, tx - s * cx], [0, s, ty - s * cy]], np.float32)
    out = cv2.warpAffine(np.asarray(img), M, base.size, flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE)
    # fine alignment on the top head rows with ECC. Affine is tried first but accepted only when it stays near a pure shift
    # (|scale-1| <= 9%, shear <= 5%): hoods and collars in view can drag the fit into a stretched head. Else translation only.
    hh = int(base.height * 0.24); g1 = cv2.cvtColor(np.asarray(base), cv2.COLOR_RGB2GRAY)[:hh].astype(np.float32); g2 = cv2.cvtColor(out, cv2.COLOR_RGB2GRAY)[:hh].astype(np.float32)
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6); best = None
    for mode in (cv2.MOTION_AFFINE, cv2.MOTION_TRANSLATION):
        W = np.eye(2, 3, dtype=np.float32)
        try: _, W = cv2.findTransformECC(g1, g2, W, mode, crit, None, 5)
        except cv2.error: continue
        if mode == cv2.MOTION_AFFINE and not (abs(W[0, 0] - 1) <= 0.09 and abs(W[1, 1] - 1) <= 0.09 and abs(W[0, 1]) <= 0.05 and abs(W[1, 0]) <= 0.05): continue
        best = W; break
    if best is not None: out = cv2.warpAffine(out, best, base.size, flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    return Image.fromarray(out), P.parse(Image.fromarray(out))
def graft(base, img, lb, li=None, feather=4):
    """Paste the base's head (everything above the chin) over the generated image with a soft edge, so a training target can never
    teach the model to change the head. Returns the grafted image and the seam error: mean colour difference between the two images
    on the rows just below the cut, where the generated neck must continue the base's skin."""
    import cv2
    # the base's parser labels neck and chest skin as face, so find the chin from the face-mask width: first row below the widest (cheek) row where it narrows to 65%
    w0 = (lb == FACE)[: int(base.height * 0.30)].sum(1); y0 = int(w0.argmax()); cut = next((y for y in range(y0, len(w0)) if w0[y] < 0.65 * w0[y0]), int(base.height * 0.21))
    b, g = np.asarray(base).astype(np.float32), np.asarray(img).astype(np.float32)
    w = np.zeros(b.shape[:2], np.float32); w[:cut] = 1.0; w = cv2.GaussianBlur(w, (0, 0), feather / 2)[..., None]
    out = (b * w + g * (1 - w)).clip(0, 255).astype(np.uint8)
    # seam: only where the generated image itself draws skin just below the cut (a collar or hood legitimately covers the neck)
    band = slice(cut + 2, cut + 12); skin = np.isin(li[band], [FACE] + ARMS + [L.index("legL"), L.index("legR")]) if li is not None else np.ones(b[band].shape[:2], bool)
    tone = np.median(b[:cut][(lb == FACE)[:cut]], axis=0); skin &= np.abs(g[band] - tone).sum(2) < 90   # parser labels white tees and collars as skin at the edges: keep only skin-coloured pixels
    seam = float(np.abs(b[band] - g[band]).mean(2)[skin].mean()) if skin.sum() >= 30 else 0.0
    return Image.fromarray(out), seam
def measure(base, img, lb=None):
    lb = P.parse(base) if lb is None else lb
    img, li = register(base, img, lb, P.parse(img))
    h = base.height; head = int(h * 0.26)
    raw = np.asarray(img).astype(int); d = float(np.abs(np.asarray(base).astype(int)[:head] - raw[:head]).mean())
    img, seam = graft(base, img, lb, li)
    ba, ia = np.asarray(base).astype(int), np.asarray(img).astype(int)
    f = lambda m: float(m.sum())
    t = np.zeros(lb.shape, bool); t[:head] = True; fb, fi = (lb == FACE) & t, (li == FACE) & t
    li = P.parse(Image.fromarray(raw.astype(np.uint8))); fi = (li == FACE) & t; face = f(fb & fi) / max(1.0, f(fb | fi))   # raw (pre-graft) head overlap: the head must already sit where the base's does
    r0, r1 = int(h * 0.30), int(h * 0.62)                       # shoulders to hips: where the arms hang; sleeves hide arm skin, so compare silhouettes
    fg = lambda a: (np.abs(a - np.array([236, 236, 236])).sum(2) > 45)[r0:r1]
    sb, si = fg(ba), fg(ia); hands = f(sb & si) / max(1.0, f(sb | si))
    corner = np.concatenate([ia[:20, :20].reshape(-1, 3), ia[-20:, -20:].reshape(-1, 3)])
    flat = bool(corner.std(0).max() < 8 and corner.mean() > 200)
    import roundtrip as RT   # on-base test: paste the garment pieces onto the base and compare with the image (base body must not show beside the clothes)
    onb = RT.onbase(np.asarray(base), np.asarray(img), P.parse(img))[0]
    return {"head": round(d, 1), "face": round(face, 2), "seam": round(seam, 1), "hands": round(hands, 2), "onbase": round(onb, 3), "bg": flat}, img
def passes(m): return m["head"] <= 25 and m["face"] >= 0.50 and m["seam"] <= 14 and m["hands"] >= 0.55 and m["onbase"] <= 0.06 and m["bg"]
if __name__ == "__main__":
    base_png, files = sys.argv[1], sys.argv[2:]
    save = None
    if files and files[0] == "--save": save, files = files[1], files[2:]; os.makedirs(save, exist_ok=True)
    base = prep(base_png, (479, 1024)); lb = P.parse(base); bad = 0
    for f in files:
        m, reg = measure(base, prep(f, (479, 1024)), lb); ok = passes(m); bad += not ok
        if save and ok: reg.save(f"{save}/{os.path.splitext(os.path.basename(f))[0]}_reg.png")
        print("PASS" if ok else "FAIL", os.path.basename(f), m)
    sys.exit(1 if bad else 0)
