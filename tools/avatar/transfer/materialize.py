# Turn an imported outfit's garment layers into recolourable materials, the way hand-made layered sprites do it
# (one neutral fill tinted in code, outline art on its own layer, a second colour region for trim):
#   1. LINES: the garment's dark outline strokes move to "<g>line", a layer with no colour binding, so recolouring the
#      fabric never recolours (or washes out) its line work. The fill under the strokes is inpainted from the fabric.
#   2. TRIM: when the fabric clearly has two large colour regions (hi-vis bands, a contrast collar, a two-tone jacket)
#      the smaller one moves to "<g>trim", bound to the outfit item's `trim` colour ("upperTrim"/"lowerTrim").
#      Fine patterns (plaid, prints) are left whole: their regions are many small pieces, not one coherent region.
#   python materialize.py derived/medic_bun_x_hivis [--no-trim]
# Idempotent: rerunning on a materialized outfit leaves it unchanged (it skips garments already split).
import os, sys, json, argparse, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from transfer import lum

GARMENTS = {"top": "upper", "bottom": "lower"}

def load(d, f): return np.array(Image.open(os.path.join(d, f)).convert("RGBA"))

def stats(b):
    sel = b[..., 3] > 200
    if not sel.any(): return "#888888", 0.5
    rgb = b[..., :3][sel].reshape(-1, 3)
    return "#%02x%02x%02x" % tuple(int(x) for x in rgb.mean(0)), round(float(lum(rgb.reshape(-1, 1, 3)).mean()), 3)

def split_lines(b):
    a = b[..., 3] > 120
    L = cv2.cvtColor(b[..., :3], cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32)
    # local fabric lightness from the fabric only (masked blur), so a dark garment's own tone is not read as line
    w = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 6); m = cv2.GaussianBlur(np.where(a, L, 0), (0, 0), 6) / np.maximum(w, 1e-3)
    dark = a & (L < np.minimum(m - 28, 95))
    # strokes are thin: keep dark pixels that an opening of the dark mask removes, plus anything darker than ink-black
    thick = cv2.morphologyEx(dark.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
    line = (dark & ~thick) | (a & (L < 40) & (m > 80))  # ink-black on light fabric only: dark fabric is not line
    n, cc, st, _ = cv2.connectedComponentsWithStats(line.astype(np.uint8), 8)
    line = np.isin(cc, [i for i in range(1, n) if st[i, 4] >= 12])
    return line

def sharpness(lab, region, a):
    # median colour step across the region's border inside the garment: trim meets the fabric at a hard seam, shading
    # fades over many pixels, so its border has a small step
    g = cv2.GaussianBlur(lab, (0, 0), 1.2)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
    mag = np.sqrt((gx * gx + gy * gy).sum(-1))
    k = np.ones((3, 3), np.uint8)
    border = (cv2.dilate(region.astype(np.uint8), k) > 0) & ~(cv2.erode(region.astype(np.uint8), k) > 0)
    border &= cv2.erode(a.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    return float(np.median(mag[border])) if border.sum() > 50 else 0.0

def split_trim(fill_rgb, a, debug=False):
    lab = cv2.cvtColor(fill_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    X = lab[a]
    if len(X) < 2000: return None
    Z = X * np.array([0.5, 1, 1], np.float32)
    _, lbl, C = cv2.kmeans(Z, 3, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 4, cv2.KMEANS_PP_CENTERS)
    lbl = lbl.ravel(); cnt = np.bincount(lbl, minlength=3); major = int(np.argmax(cnt))
    out = np.zeros(a.shape, bool)
    for k in range(3):
        if k == major: continue
        frac = cnt[k] / len(lbl); dE = float(np.linalg.norm((C[k] - C[major]) / np.array([0.5, 1, 1])))
        m = np.zeros(a.shape, np.uint8); m[a] = (lbl == k)
        m = cv2.medianBlur(m * 255, 5) > 0
        m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
        n, cc, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8), 8)
        big = [i for i in range(1, n) if st[i, 4] >= 250]
        keep = np.isin(cc, big) & a
        sh = sharpness(lab, keep, a) if big else 0
        ok = frac >= 0.02 and dE >= 30 and big and keep.sum() >= 0.7 * m.sum() and len(big) <= 12 and sh >= SHARP
        if debug: print(f"   cluster {k}: frac {frac:.2f} dE {dE:.0f} pieces {len(big)} sharp {sh:.1f} -> {'TRIM' if ok else 'no'}")
        if ok: out |= keep
    tot = out.sum() / max(1, a.sum())
    return out if 0.02 <= tot <= 0.5 else None

SHARP = 100.0  # measured: real seams 112-269, shading borders 66-88

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("--no-trim", action="store_true"); ap.add_argument("--debug", action="store_true"); ap.add_argument("--trim-bottom", action="store_true", help="also split trim on bottoms (off by default: a highlight on shorts read as a seam)"); a = ap.parse_args()
    mp = os.path.join(a.dir, "manifest.json"); m = json.load(open(mp))
    names = {l["name"] for l in m["layers"]}; report = []
    for g, bind in GARMENTS.items():
        if g not in names or f"{g}line" in names: continue
        b = load(a.dir, f"{g}.webp"); alpha = b[..., 3].copy()
        line = split_lines(b)
        ln = np.zeros_like(b); ln[..., :3] = b[..., :3]; ln[..., 3] = np.where(line, alpha, 0)
        rgb = cv2.inpaint(b[..., :3].copy(), (line * 255).astype(np.uint8), 3, cv2.INPAINT_TELEA)
        fill = b.copy(); fill[..., :3] = rgb
        new = [(f"{g}line", ln, None)]
        trim = None if a.no_trim or (g == "bottom" and not a.trim_bottom) else split_trim(rgb, alpha > 200, a.debug)
        if trim is not None:
            tr = np.zeros_like(b); tr[..., :3] = rgb; tr[..., 3] = np.where(trim, alpha, 0)
            fill[..., 3] = np.where(trim, 0, alpha)
            new.insert(0, (f"{g}trim", tr, bind + "Trim"))
        Image.fromarray(fill).save(os.path.join(a.dir, f"{g}.webp"), lossless=True)
        base, Lb = stats(fill)
        for l in m["layers"]:
            if l["name"] == g: l.update(base=base, Lb=Lb, pixels=int((fill[..., 3] > 0).sum()))
        idx = m["order"].index(g)
        for k, (nm, arr, bd) in enumerate(new):
            Image.fromarray(arr).save(os.path.join(a.dir, f"{nm}.webp"), lossless=True)
            bs, lb = stats(arr)
            m["layers"].append({"name": nm, "file": f"{nm}.webp", "base": bs, "Lb": lb, "pixels": int((arr[..., 3] > 0).sum())})
            if bd: m["bind"][nm] = bd
            m["order"].insert(idx + 1 + k, nm)
        report.append(f"{g}: line {int(line.sum())} px" + (f", trim {int(trim.sum())} px" if trim is not None else ", no trim region"))
    m["materials"] = True
    json.dump(m, open(mp, "w"), indent=1)
    print(os.path.basename(a.dir.rstrip("/")), "|", "; ".join(report) or "already materialized")

if __name__ == "__main__":
    main()
