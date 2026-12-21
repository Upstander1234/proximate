# Refined human parsing for anime outfit art. SegFormer (parse.py) is trained on photos and sees a squashed 512 px image,
# so its labels are blobby and miss thin parts. parse2 runs it on overlapping square windows (no aspect squash, 1:1-ish scale,
# horizontal-flip average), then snaps every class boundary to the drawing's own edges with a marker watershed.
#   python parse2.py img.png [...]  -> img.parse2.png (colour map), img.parse2.npy (labels, same LABELS as parse.py)
import sys, numpy as np, cv2, torch
from PIL import Image
sys.path.insert(0, __import__("os").path.dirname(__file__))
from parse import model, LABELS
L = {n: i for i, n in enumerate(LABELS)}

def _logits(flat_rgb):
    p, m = model(); h, w = flat_rgb.shape[:2]
    inp = p(images=Image.fromarray(flat_rgb), return_tensors="pt")
    with torch.no_grad():
        lg = m(**inp).logits
        fl = m(pixel_values=torch.flip(inp["pixel_values"], dims=[3])).logits
    lg = (torch.softmax(lg, 1) + torch.softmax(torch.flip(fl, dims=[3]), 1)) / 2
    return torch.nn.functional.interpolate(lg, size=(h, w), mode="bilinear", align_corners=False)[0].numpy()

def probs(flat_rgb, win=None):
    H, W = flat_rgb.shape[:2]; win = win or int(W * 1.25)
    if H <= win * 1.05:
        pad = np.full((max(H, W), max(H, W), 3), 128, np.uint8); pad[:H, :W] = flat_rgb
        return _logits(pad)[:, :H, :W]
    acc = np.zeros((len(LABELS), H, W), np.float32); wt = np.zeros((H, W), np.float32)
    step = win // 2; ys = list(range(0, H - win, step)) + [H - win]
    for y0 in dict.fromkeys(ys):
        pad = np.full((win, win, 3), 128, np.uint8); xs = (win - W) // 2 if win > W else 0
        pad[:, xs:xs + W] = flat_rgb[y0:y0 + win, :win][:, :W] if win < W else flat_rgb[y0:y0 + win]
        pr = _logits(pad)[:, :, xs:xs + W]
        wv = np.minimum(np.arange(win) + 1, win - np.arange(win)).astype(np.float32)[:, None] ** 1.5
        acc[:, y0:y0 + win] += pr * wv; wt[y0:y0 + win] += wv
    return acc / np.maximum(wt, 1e-6)

def figure(flat, bg_dist=38):
    border = np.concatenate([flat[:4].reshape(-1, 3), flat[-4:].reshape(-1, 3), flat[:, :4].reshape(-1, 3), flat[:, -4:].reshape(-1, 3)]).astype(np.float32)
    d = np.min([np.linalg.norm(flat.astype(np.float32) - c, axis=-1) for c in border[::max(1, len(border) // 64)]], axis=0)
    return d

def refine(flat, pr, marker_core=3):
    """flat: HxWx3 uint8; pr: class probabilities. Returns label map snapped to drawing edges."""
    H, W = flat.shape[:2]
    lab = pr.argmax(0).astype(np.uint8)
    markers = np.zeros((H, W), np.int32)               # 0 = unknown, label+1 = class seed
    k = np.ones((3, 3), np.uint8)
    for c in range(len(LABELS)):
        m = (lab == c).astype(np.uint8)
        if not m.any(): continue
        n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
        for i in range(1, n):
            if st[i, 4] < 30: continue
            comp = (cc == i).astype(np.uint8); dt = cv2.distanceTransform(comp, cv2.DIST_L2, 3)
            core = dt > min(marker_core + 1, 0.5 * dt.max())
            markers[core] = c + 1
    sm = cv2.bilateralFilter(flat, 5, 30, 5)
    ws = cv2.watershed(sm[:, :, ::-1].copy(), markers)
    out = np.where(ws > 0, ws - 1, lab).astype(np.uint8)
    return out

def clean(lab, min_px=150):
    out = lab.copy()
    for c in range(1, len(LABELS)):
        m = (out == c).astype(np.uint8); n, cc, st, _ = cv2.connectedComponentsWithStats(m, 8)
        for i in range(1, n):
            if st[i, 4] < min_px:
                comp = cc == i; ring = cv2.dilate(comp.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
                vals = out[ring & ~comp]
                out[comp] = np.bincount(vals).argmax() if vals.size else 0
    return out

GROUPS = {"bg": ["bg"], "hair": ["hair"], "skin": ["face", "legL", "legR", "armL", "armR"], "upper": ["upper"], "skirt": ["skirt"], "pants": ["pants"],
          "dress": ["dress"], "belt": ["belt"], "shoes": ["shoeL", "shoeR"], "hat": ["hat"], "sunglasses": ["sunglasses"], "bag": ["bag"], "scarf": ["scarf"]}

def _box(x, r): return cv2.boxFilter(x, -1, (2 * r + 1, 2 * r + 1), normalize=True, borderType=cv2.BORDER_REPLICATE)
def guided(p, I, r=5, eps=4e-4):
    """Edge-preserving smoothing of p guided by the grey image I (He et al. guided filter)."""
    mI, mp = _box(I, r), _box(p, r); cov = _box(I * p, r) - mI * mp; var = _box(I * I, r) - mI * mI
    a = cov / (var + eps); b = mp - a * mI
    return _box(a, r) * I + _box(b, r)

def refine2(flat, pr, core_erode=5, k=6, sigma=10.0, w_prior=0.35, r=4, eps=2e-4):
    """Group posteriors = parser prior x colour likelihood (per-image colour clusters from the confident cores), smoothed with
    a guided filter so boundaries follow the drawing's edges. Skin sub-labels (face/arms/legs) come from the parser."""
    H, W = flat.shape[:2]; names = list(GROUPS)
    G = np.stack([sum(pr[L[n]] for n in GROUPS[g]) for g in names]); top = G.argmax(0); conf = G.max(0)
    lab = cv2.cvtColor(flat, cv2.COLOR_RGB2LAB).astype(np.float32)
    cost = np.full((len(names), H, W), 1e3, np.float32)
    for gi, g in enumerate(names):
        core = cv2.erode(((top == gi) & (conf > 0.9)).astype(np.uint8), np.ones((3, 3), np.uint8), iterations=core_erode) > 0
        if core.sum() < 80: continue
        pts = lab[core]; pts = pts[np.random.RandomState(0).permutation(len(pts))[:6000]]
        kk = min(k, len(pts) // 20)
        _, lb, cen = cv2.kmeans(pts, kk, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5), 2, cv2.KMEANS_PP_CENTERS)
        cnt = np.bincount(lb.ravel(), minlength=kk); cen = cen[cnt > 0.06 * len(pts)]      # drop clusters made of mislabelled pixels
        d = np.min([np.sqrt(((lab - c) ** 2).sum(2)) for c in cen], axis=0)
        cost[gi] = d
    like = np.exp(-0.5 * (cost / sigma) ** 2)
    post = (G + 1e-3) ** w_prior * (like + 1e-3)
    post /= post.sum(0, keepdims=True)
    I = cv2.cvtColor(flat, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    sm = np.stack([guided(p, I, r, eps) for p in post]); gl = sm.argmax(0)
    out = np.zeros((H, W), np.uint8)
    for gi, g in enumerate(names):
        m = gl == gi
        if g == "bg": continue
        subs = [L[n] for n in GROUPS[g]]
        out[m] = np.array(subs)[np.argmax(pr[subs], axis=0)][m] if len(subs) > 1 else subs[0]
    return out

def parse2(img, bg=(128, 128, 128)):
    rgba = img.convert("RGBA"); flat = Image.new("RGB", rgba.size, bg); flat.paste(rgba, mask=rgba.split()[3]); flat = np.array(flat)
    pr = probs(flat)
    return clean(refine2(flat, pr)), pr

if __name__ == "__main__":
    import colorsys
    pal = np.array([[0,0,0]] + [[int(c*255) for c in colorsys.hsv_to_rgb(i/17, .8, .95)] for i in range(17)], np.uint8)
    for f in sys.argv[1:]:
        lab, _ = parse2(Image.open(f)); b = f.rsplit(".", 1)[0]
        Image.fromarray(pal[lab]).save(b + ".parse2.png"); np.save(b + ".parse2.npy", lab)
        print(f, {LABELS[i]: int((lab == i).sum()) for i in np.unique(lab)})
