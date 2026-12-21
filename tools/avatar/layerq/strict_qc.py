#!/usr/bin/env python3
"""Extra checks, on top of cutout.py's and edge_qc.py's (neither is changed): whole pieces of a garment that are missing or
broken off, which the edge checks do not see. The artist's own drawing sets how much is normal. No check can declare a pass.
  strict_qc.py REF_IMAGE OUT_DIR CLASSES    after cutout.py wrote into OUT_DIR; exit 1 on FAIL
  strict_qc.py test                         every check fires on a planted defect and not without it"""
import os, sys, numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(1, HERE + "/../transfer")

def holes(G, B):
    """Body showing through a hole that the garment closes all round."""
    n, cc, st, _ = cv2.connectedComponentsWithStats((~G).astype(np.uint8), 4)
    body = np.bincount(cc.ravel(), B.ravel(), n)
    h, w = G.shape
    return sum(int(st[i, 4]) for i in range(1, n) if st[i, 4] >= 12 and body[i] > 0.5 * st[i, 4]
               and st[i, 0] > 0 and st[i, 1] > 0 and st[i, 0] + st[i, 2] < w and st[i, 1] + st[i, 3] < h)

def bays(G, B):
    """Large bites out of the garment with body in them, neckline included (the art's own neckline sets the allowance)."""
    e = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))
    pad = np.pad(G.astype(np.uint8), 41)
    d = (cv2.morphologyEx(pad, cv2.MORPH_CLOSE, e)[41:-41, 41:-41] > 0) & ~G & B
    n, cc, st, _ = cv2.connectedComponentsWithStats(d.astype(np.uint8), 8)
    return int(sum(st[i, 4] for i in range(1, n) if st[i, 4] >= 150))

def doubled(G, base_gray, B):
    """A line of the bare body running beside the garment's edge, a few px out: reads as a second, ghost outline."""
    ink = (base_gray < 95) & (cv2.erode(B.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0)    # lines inside the figure only
    dist = cv2.distanceTransform((~G).astype(np.uint8), cv2.DIST_L2, 5)
    g = base_gray.astype(np.float32)
    gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    jxx, jyy, jxy = (cv2.GaussianBlur(a, (0, 0), 3) for a in (gx * gx, gy * gy, gx * gy))
    across = 0.5 * np.arctan2(2 * jxy, jxx - jyy)                       # direction across the base's line
    smooth = cv2.GaussianBlur(dist, (0, 0), 2)
    out = np.arctan2(cv2.Sobel(smooth, cv2.CV_32F, 0, 1), cv2.Sobel(smooth, cv2.CV_32F, 1, 0))  # direction out of the garment
    found = ink & (dist >= 1.9) & (dist <= 7) & (np.abs(np.cos(across - out)) > 0.9)
    for y, x in zip(*np.nonzero(found)):                  # it is a second line only if bare skin shows between the two
        t = np.arange(1, 8)
        ys = np.clip(np.rint(y - t * np.sin(out[y, x])).astype(int), 0, G.shape[0] - 1)
        xs = np.clip(np.rint(x - t * np.cos(out[y, x])).astype(int), 0, G.shape[1] - 1)
        end = int(np.argmax(G[ys, xs])) if G[ys, xs].any() else len(t)
        found[y, x] = bool((base_gray[ys[:end], xs[:end]] > 120).any())
    return found

def lost(cloth, drawn):
    """Cloth the art's own parse is sure of that the cut mask left out. Judged against the parse, not against the mask, so a
    bite taken by the cut itself cannot hide in its own reference."""
    sure = cv2.erode(cloth.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    n, _, st, _ = cv2.connectedComponentsWithStats((sure & ~drawn).astype(np.uint8), 8)
    return int(sum(st[i, 4] for i in range(1, n) if st[i, 4] >= 40))

def pieces(G):
    """Separate parts of 30 px or more."""
    n, _, st, _ = cv2.connectedComponentsWithStats(G.astype(np.uint8), 8)
    return sum(1 for i in range(1, n) if st[i, 4] >= 30)

def judge(ours, art):
    limits = {"holes_px": art["holes_px"], "bays_px": int(art["bays_px"] * 1.1) + 100, "pieces": max(1, art["pieces"])}
    return limits, [k for k in ours if ours[k] > limits[k]]

def measure(G, B):
    return {"holes_px": holes(G, B), "bays_px": bays(G, B), "pieces": pieces(G)}

def test():
    B = np.zeros((300, 300), bool); B[20:280, 60:240] = True
    G = np.zeros_like(B); G[80:240, 70:230] = True
    clean = measure(G, B)
    assert clean == {"holes_px": 0, "bays_px": 0, "pieces": 1}, clean
    a = G.copy(); a[140:160, 140:160] = False
    assert measure(a, B)["holes_px"] == 400, "holes did not fire"
    b = G.copy(); b[150:180, 70:100] = False
    assert measure(b, B)["bays_px"] > 300, "bays did not fire"
    c = G.copy(); c[255:265, 100:120] = True
    assert measure(c, B)["pieces"] == 2, "pieces did not fire"
    assert judge(measure(a, B), clean)[1] == ["holes_px", "bays_px"] and judge(clean, clean)[1] == []
    gray = np.full((300, 300), 220, np.uint8); gray[40:260, 150:152] = 30        # a body line at x 150
    near, over, cross = (np.zeros_like(B) for _ in range(3))
    near[60:240, 100:146] = True; over[60:240, 100:153] = True; cross[146:154, 100:200] = True
    assert doubled(near, gray, B).sum() > 200, "doubled line did not fire"
    assert doubled(over, gray, B).sum() == 0, "doubled line fired on a covered line"
    assert doubled(cross, gray, B).sum() < 20, "doubled line fired on a crossing line"
    cloth = np.zeros_like(B); cloth[50:250, 50:250] = True
    bitten = cloth.copy(); bitten[50:90, 130:160] = False
    assert lost(cloth, cloth) == 0 and lost(cloth, bitten) > 500, "lost cloth did not fire"
    print("strict_qc test ok")

def main():
    if sys.argv[1] == "test":
        return test()
    import cutout as C, edge_qc as E
    ref, out, classes = sys.argv[1:4]
    stem = os.path.splitext(os.path.basename(ref))[0]
    layer = np.asarray(Image.open(f"{out}/{stem}__{classes.replace(',', '_')}.png").convert("RGBA"))
    ours = measure(layer[..., 3] > 127, C.T.base_rgba()[..., 3] > 128)
    src = np.asarray(C.flat(ref))
    matte = np.asarray(Image.open(f"{out}/{stem}.matte.png").convert("RGB"))       # the art's garment, rest magenta
    drawn = ~((matte[..., 0] > 250) & (matte[..., 1] < 5) & (matte[..., 2] > 250))
    drawn = cv2.resize(drawn.astype(np.float32), (src.shape[1], src.shape[0]), interpolation=cv2.INTER_AREA) > 0.5
    # the art at the base's scale, so that pixel counts compare
    k = np.hypot(*cv2.estimateAffinePartial2D(*points(C, out, stem), method=cv2.LMEDS)[0][0, :2])
    size = (round(src.shape[1] * k), round(src.shape[0] * k))
    fig = E.figure_of(src, np.median(np.concatenate([src[:, :20], src[:, -20:]], 1), axis=(0, 1)).astype(np.float32))
    scale = lambda a: cv2.resize(a.astype(np.float32), size, interpolation=cv2.INTER_AREA) > 0.5
    art = measure(scale(drawn), scale(fig))
    limits, fail = judge(ours, art)
    for key in ours:
        print(f"{'FAIL' if key in fail else 'ok  '} {key}: ours {ours[key]}, reference art {art[key]}, limit {limits[key]}")
    from parse import LABELS
    lab = np.load(f"{out}/{stem}.labels.npy")
    gone = lost(np.isin(lab, [LABELS.index("upper"), LABELS.index("dress")]), drawn)
    fail += ["lost_px"] if gone > 0 else []
    print(f"{'FAIL' if gone else 'ok  '} lost_px: {gone} px of parsed cloth missing from the cut, limit 0")
    base = C.T.base_rgba()
    ghost = int(doubled(layer[..., 3] > 127, cv2.cvtColor(base[..., :3], cv2.COLOR_RGB2GRAY), base[..., 3] > 128).sum())
    fail += ["doubled_px"] if ghost > 8 else []
    print(f"{'FAIL' if ghost > 8 else 'ok  '} doubled_px: {ghost} px of body line showing beside the garment's edge, limit 8")
    print("STRICT:", "FAIL (" + ", ".join(fail) + ")" if fail else "no missing pieces found (still needs eyes)")
    sys.exit(1 if fail else 0)

def points(C, out, stem):
    ks, kb = np.load(f"{out}/{stem}.kp.npy"), np.load(f"{out}/base.kp.npy")
    use = [C.NAMES.index(n) for n in C.USE["upper"]]
    use = [i for i in use if ks[i, 2] > 0.4 and kb[i, 2] > 0.4]
    return ks[use, :2].astype(np.float32), kb[use, :2].astype(np.float32)

if __name__ == "__main__":
    main()
