"""Which outfits hide the front of the camisole (base_0), as bits of its "hide" UV (bit k = outfit k of
outfits.json). Plain numpy, no bpy, so polish.py (the bake) and fix_underlayer_mask.py (the shipped glTF
files) share one rule. Coordinates are Blender's: x across, y back (the front is -y), z up.

Under a closed neckline none of the camisole can be seen, so all of it goes. Left in, it stood up to 18 mm
proud of the T-shirt beside the bust, as two dark slivers. Under an open neckline it stays where the opening
shows it, and goes where the top covers it."""
import numpy as np

CLOSED_NECKS = ("crew", "boat")
# A point counts as covered only with this much top above it, so none of the camisole goes at a V's bottom. A
# strap top's square edge sits level with the camisole's own, where the same margin left dark specks.
ABOVE = {"strap": 0.003}
ABOVE_ELSE = 0.02
DEPTH = 0.05   # a hit farther than this behind the point is the back of the top, seen through the opening


def top_of(outfit):
    return next(p for p in outfit["parts"] if p["kind"] == "top")


def covered(points, tris):
    """For each point, whether one of the triangles (n, 3, 3) lies over it, seen from the front, near it in
    depth."""
    a, b, c = tris[:, 0], tris[:, 1], tris[:, 2]
    den = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2])
    ok = np.abs(den) > 1e-12
    a, b, c, den = a[ok], b[ok], c[ok], den[ok]
    out = np.zeros(len(points), bool)
    for i, (x, y, z) in enumerate(points):
        u = ((b[:, 2] - c[:, 2]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (z - c[:, 2])) / den
        v = ((c[:, 2] - a[:, 2]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (z - c[:, 2])) / den
        w = 1 - u - v
        hit = (u >= -1e-6) & (v >= -1e-6) & (w >= -1e-6)
        depth = u[hit] * a[hit, 1] + v[hit] * b[hit, 1] + w[hit] * c[hit, 1]
        out[i] = bool(np.any(depth < y + DEPTH))
    return out


def front_bits(points, outfits, tops):
    """points (n, 3): the camisole's vertices. outfits: outfits.json. tops: {outfit id: triangles (n, 3, 3)
    of its garments}. Returns (bits to set on every point, bits to set on each front point, which points are
    the front ones)."""
    height = max(t[..., 2].max() for t in tops.values())  # the shoulders of the highest top
    front = (np.abs(points[:, 0]) < 0.1) & (points[:, 1] < points[:, 1].mean()) & (points[:, 2] > 0.8 * height)
    everywhere = 0
    bits = np.zeros(front.sum(), np.int64)
    at = points[front]
    for k, (name, outfit) in enumerate(outfits.items()):
        if top_of(outfit).get("neck", "crew") in CLOSED_NECKS:
            everywhere |= 1 << k
            continue
        above = ABOVE.get(top_of(outfit).get("neck"), ABOVE_ELSE)
        under = np.ones(len(at), bool)
        for dx, dz in ((0, 0), (-above / 2, above), (0, above), (above / 2, above)):
            under &= covered(at + np.array([dx, 0, dz]), tops[name])
        bits[under] |= 1 << k
    return everywhere, bits, front
