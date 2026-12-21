#!/usr/bin/env python3
"""Edge checks on the FINISHED picture (what the eye sees), calibrated on the reference art itself: the art is what clean looks
like, so our rate of each defect must not exceed the art's. No check can declare a pass: the best verdict is NEEDS EYES.
  edge_qc.py REF_IMAGE LAYER.png LABELS.npy OUT_MARKED.png      exit 1 on FAIL
  edge_qc.py test                                              every check fires on a planted defect and not without it"""
import os, sys, numpy as np, cv2
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(1, os.path.dirname(os.path.abspath(__file__)) + "/../transfer")

def rim_of(m):
    m = m.astype(np.uint8)
    return (m > 0) & ~(cv2.erode(m, np.ones((3, 3), np.uint8)) > 0)

def specks(gray, band):
    """Isolated dots: tiny blobs that differ sharply from their neighbourhood."""
    d = (np.abs(gray.astype(np.int16) - cv2.medianBlur(gray, 5)) > 25) & band
    n, cc, st, _ = cv2.connectedComponentsWithStats(d.astype(np.uint8), 8)
    return np.isin(cc, [i for i in range(1, n) if st[i, 4] <= 6])

def jagged(mask):
    """Outline points more than 0.8 px off the smoothed outline."""
    out = np.zeros(mask.shape, bool)
    for c in cv2.findContours(mask.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]:
        p = c[:, 0].astype(np.float32)
        if len(p) < 30:
            continue
        k = cv2.getGaussianKernel(15, 2.5)
        q = cv2.filter2D(np.vstack([p[-7:], p, p[:7]]), -1, k)[7:-7]
        bad = np.linalg.norm(p - q.reshape(p.shape), axis=1) > 0.8
        out[p[bad, 1].astype(int), p[bad, 0].astype(int)] = True
    return out

def unlined(gray, mask):
    """Garment edge with no line art within 2 px."""
    dark = cv2.dilate((gray < 110).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    return rim_of(mask) & ~dark

def measure(rgb, garment, figure):
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    band = cv2.dilate((rim_of(garment) | rim_of(figure)).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    hits = {"specks": specks(gray, band), "jagged_outline": jagged(garment) | jagged(figure), "edge_without_line": unlined(gray, garment)}
    edge = max(1, int(rim_of(garment).sum()))
    return {k: 1000 * float(v.sum()) / edge for k, v in hits.items()}, hits

def figure_of(rgb, bg):
    """Everything that is not backdrop."""
    d = np.linalg.norm(rgb.astype(np.float32) - bg, axis=2)
    m = cv2.morphologyEx((d > 14).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    return m > 0

def reference(ref, labels):
    """The art at the scale it is drawn on the base, with its own garment mask."""
    from parse import LABELS
    rgb = np.asarray(Image.open(ref).convert("RGB")); lab = np.load(labels)
    m = cv2.medianBlur(np.isin(lab, [LABELS.index("upper")]).astype(np.uint8), 5) > 0
    w = max(4, rgb.shape[1] // 25)
    bg = (np.median(rgb[:, :w], 1) + np.median(rgb[:, -w:], 1))[:, None] / 2
    return rgb, m, m                                   # the garment's own outline only: hair and limbs are not the standard

def test():
    img = np.full((200, 200, 3), 236, np.uint8); m = np.zeros((200, 200), np.uint8); cv2.circle(m, (100, 100), 60, 1, -1)
    img[m > 0] = (200, 215, 230); cv2.circle(img, (100, 100), 60, (40, 30, 30), 2, cv2.LINE_AA)
    clean = measure(img, m > 0, m > 0)[0]
    dots = img.copy()
    for x in range(75, 126, 10): dots[37:39, x:x + 2] = (30, 30, 30)
    assert measure(dots, m > 0, m > 0)[0]["specks"] > clean["specks"], "specks did not fire"
    saw = m.copy()
    for x in range(60, 141, 6): saw[152:166, x:x + 3] ^= 1
    assert measure(img, saw > 0, saw > 0)[0]["jagged_outline"] > clean["jagged_outline"] + 20, "jagged did not fire"
    bare = np.full_like(img, 236); bare[m > 0] = (200, 215, 230)
    assert measure(bare, m > 0, m > 0)[0]["edge_without_line"] > clean["edge_without_line"] + 500, "missing line did not fire"
    print("edge_qc test ok; clean-circle rates", {k: round(v, 1) for k, v in clean.items()})

def main():
    if sys.argv[1] == "test":
        return test()
    import cutout as C
    ref, layer_f, labels, out = sys.argv[1:5]
    layer = np.asarray(Image.open(layer_f).convert("RGBA")); worn = np.asarray(C.wear(layer))
    G = layer[..., 3] > 127
    near = cv2.dilate(G.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0      # the body's outline counts only beside the garment
    near[: np.nonzero(G)[0].min() + 4] = False
    ours, hits = measure(worn, G, figure_of(worn, np.array([236, 236, 236], np.float32)) & near)
    B = C.T.base_rgba()[..., 3] > 128
    slivers = np.zeros(G.shape, bool)
    for y in range(G.shape[0]):
        C.thin_runs(slivers[y], G[y], B[y], 12, 6)
    for x in range(G.shape[1]):
        C.thin_runs(slivers[:, x], G[:, x], B[:, x], 12, 6, True)
    art = measure(*reference(ref, labels))[0]
    fail = []
    for k in ours:
        limit = art[k] * 1.1 + 1
        bad = ours[k] > limit
        fail += [k] if bad else []
        print(f"{'FAIL' if bad else 'ok  '} {k}: ours {ours[k]:.1f} per 1000 edge px, reference art {art[k]:.1f}, limit {limit:.1f}")
    R = np.asarray(Image.open(C.HERE + "/../base/regions/regions.png"))
    slivers &= ~np.isin(R, [7, 8, 11])                                       # a forearm or hand is narrow by nature
    n = int(slivers.sum()); bad = n > 0; fail += ["body_slivers"] if bad else []
    print(f"{'FAIL' if bad else 'ok  '} body_slivers: {n} px of body or gap showing beside the garment, limit 0")
    mark = worn.copy(); mark[slivers] = (0, 90, 255)
    for k, col in (("specks", (255, 0, 0)), ("jagged_outline", (255, 0, 255)), ("edge_without_line", (0, 200, 0))):
        mark[cv2.dilate(hits[k].astype(np.uint8), np.ones((2, 2), np.uint8)) > 0] = col
    Image.fromarray(mark[200:700, 90:440]).resize((1050, 1500), Image.NEAREST).save(out)
    print("VERDICT:", "FAIL (" + ", ".join(fail) + ")" if fail else "NEEDS EYES (no automatic pass)")
    sys.exit(1 if fail else 0)

if __name__ == "__main__":
    main()
