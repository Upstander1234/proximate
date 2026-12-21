#!/usr/bin/env python3
"""Remove one-row-wide spikes and notches from a bottom garment's outer silhouette, a pixel or two at a time.
For each row the garment's left and right edge (fill and line layers together) is compared with the median of the same edge over
the 9 rows around it. Where a row's edge sticks out or in by 2..MAX_STEP px it is moved to that median: inward spikes are cut
(alpha 0), notches are filled with the garment colour from just inside. Larger departures are real shape (hem, pocket flap, flare) and
are left alone. Repeats up to 3 times; stops when no spike remains.
Usage: smoothBottomOutline.py OUTFIT check|fix"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/avatars/wardrobe/")
ROWS = (640, 960); MAX_STEP = 6; TOL = 2
def alpha(f):
    return np.array(Image.open(f).convert("RGBA"))[:, :, 3] > 40 if os.path.exists(f) else None
def edges(g):
    L = np.full(g.shape[0], -1, int); R = np.full(g.shape[0], -1, int)
    for y in range(*ROWS):
        xs = np.where(g[y])[0]
        if len(xs): L[y], R[y] = xs.min(), xs.max()
    return L, R
def spikes(e):
    out = {}
    ys = [y for y in range(*ROWS) if e[y] >= 0]
    for y in ys:
        win = [e[k] for k in range(y - 4, y + 5) if ROWS[0] <= k < ROWS[1] and e[k] >= 0]
        if len(win) < 7: continue
        m = int(np.median(win)); d = e[y] - m
        if TOL <= abs(d) <= MAX_STEP: out[y] = m
    return out
def run(o, fix):
    ff = f"{W}{o}/bottom_fill.webp"; lf = f"{W}{o}/bottom_line.webp"
    fill = np.array(Image.open(ff).convert("RGBA")); g = fill[:, :, 3] > 40
    ln = alpha(lf); union = g | ln if ln is not None else g
    total = 0
    for it in range(3):
        L, R = edges(union); sl, sr = spikes(L), spikes(R)
        n = len(sl) + len(sr); total += n
        if not n: break
        if not fix: break
        solid = ndi.binary_erosion(g, iterations=3); nn = ndi.distance_transform_edt(~solid, return_indices=True)[1]
        for y, m in sl.items():
            if L[y] < m:    # edge sticks out: cut it
                fill[y, L[y]:m, 3] = 0; union[y, L[y]:m] = False; g[y, L[y]:m] = False
                if ln is not None: union[y, L[y]:m] = ln[y, L[y]:m]
            else:           # notch: fill it
                xs = np.arange(m, L[y]); fill[y, xs, :3] = fill[nn[0][y, xs], nn[1][y, xs], :3]; fill[y, xs, 3] = 255; g[y, xs] = True; union[y, xs] = True
        for y, m in sr.items():
            if R[y] > m: fill[y, m + 1:R[y] + 1, 3] = 0; g[y, m + 1:R[y] + 1] = False; union[y, m + 1:R[y] + 1] = ln[y, m + 1:R[y] + 1] if ln is not None else False
            else:
                xs = np.arange(R[y] + 1, m + 1); fill[y, xs, :3] = fill[nn[0][y, xs], nn[1][y, xs], :3]; fill[y, xs, 3] = 255; g[y, xs] = True; union[y, xs] = True
    if fix and total: Image.fromarray(fill).save(ff, "WEBP", lossless=True, exact=True)
    return total
if __name__ == "__main__":
    o, mode = sys.argv[1], sys.argv[2]
    n = run(o, mode == "fix")
    print(f"{o}: {n} spike rows {'fixed' if mode == 'fix' else 'found'}")
    sys.exit(1 if mode == "check" and n else 0)
