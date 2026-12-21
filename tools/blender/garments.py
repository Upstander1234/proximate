# Run inside patient_mh.py for --player: cuts every garment in outfits.json from the posed body (so it
# bends exactly as the skin does), pushes it out by its ease, and lays its painted sheet on it.
import json

from mathutils.bvhtree import BVHTree

SPEC = json.load(open(os.path.join(ROOT, "tools", "blender", "outfits.json")))
me = body.data

# The neutral base mesh has a bump at the groin that clothes would follow. Flatten it on both builds.
top_ = max(v.co.z for v in me.vertices)
groin = [v.index for v in me.vertices if abs(v.co.x) < 0.075 and 0.43 * top_ < v.co.z < 0.555 * top_ and v.normal.y < -0.25]
links = [[] for _ in me.vertices]
for e in me.edges:
    links[e.vertices[0]].append(e.vertices[1])
    links[e.vertices[1]].append(e.vertices[0])
for _ in range(150):
    new = {i: sum((me.vertices[j].co for j in links[i]), Vector()) / len(links[i]) for i in groin}
    for i, p in new.items():
        me.vertices[i].co = me.vertices[i].co.lerp(p, 0.7)
def ss_(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# The chest is rounded for the clothes' sake: this base mesh's bust is a cone whose point (with the nipple
# on it, 3.5 mm proud at a 1.2 cm scale) faces out to the side, and every top showed it. Smoothing a
# patch with a hard edge left a crease round the patch, and smoothing that fades out only rounds the
# very tip. The skin under clothes is hidden in the game.
for side in (1, -1):
    band = [v for v in me.vertices if 0.66 * top_ < v.co.z < 0.78 * top_ and v.normal.y < -0.3 and 0.02 < v.co.x * side < 0.16]
    kd = KDTree(len(band))
    for v in band:
        kd.insert(v.co, v.index)
    kd.balance()
    def proud(v):
        ns = kd.find_range(v.co, 0.012)
        return (v.co - sum((c for c, _, _ in ns), Vector()) / len(ns)).dot(v.normal)
    tip = max(band, key=proud).co.copy()
    # Round the point to a ball: the ball that passes through the skin 3 cm from the point, its center
    # on the line in from the point along the skin's normal there. Inside 2.4 cm the skin is moved in
    # onto the ball, fading out to nothing at 3.4 cm.
    n = sum((me.vertices[i].normal for _, i, _ in kd.find_range(tip, 0.015)), Vector()).normalized()
    ring = [v.co.copy() for v in me.vertices if 0.028 < (v.co - tip).length < 0.034]
    R = 0.045
    lo, hi = 0.0, 0.2
    for _ in range(40):  # how far in the center sits, so the ball meets that ring
        d = (lo + hi) / 2
        c = tip - n * d
        if sum((q - c).length for q in ring) / len(ring) > R:
            hi = d
        else:
            lo = d
    c = tip - n * (lo + hi) / 2
    for v in me.vertices:
        r = (v.co - tip).length
        if r < 0.034 and (v.co - c).length > R:
            on = c + (v.co - c).normalized() * R
            v.co = v.co.lerp(on, ss_(0.034, 0.024, r))
me.update()
co = [v.co.copy() for v in me.vertices]
nrm = [v.normal.copy() for v in me.vertices]
H = max(c.z for c in co)
gnames = [g.name for g in body.vertex_groups]
wt = [{gnames[g.group]: g.weight for g in v.groups} for v in me.vertices]
main = [max(w, key=w.get) if w else "Hips" for w in wt]
joint = {b.name: b.head_local.copy() for b in arm_data.bones}
faces_all = [list(p.vertices) for p in me.polygons]


def arm_part(i):
    """How far down the arm, 0 at the shoulder to 1 at the wrist; None off the arm."""
    b = main[i]
    if not b.startswith(("UpperArm", "LowerArm", "Hand")):
        return None
    # Heat weighting gives parts of the chest to the upper arm; anything inboard of the shoulder is torso.
    if b.startswith("UpperArm") and abs(co[i].x) < abs(joint[b].x) - 0.015:
        return None
    s = b[-1]
    a, e, w = joint[f"UpperArm_{s}"], joint[f"LowerArm_{s}"], joint[f"Hand_{s}"]
    upper, lower = (e - a).length, (w - e).length
    if b.startswith("UpperArm"):
        return max(0, (co[i] - a).dot((e - a).normalized())) / (upper + lower)
    return (upper + (co[i] - e).dot((w - e).normalized())) / (upper + lower)


ARM = [arm_part(i) for i in range(len(co))]


def ss(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def neckline(kind, x, front):
    """The highest point (fraction of height) a neckline reaches at side offset x. Continuous in x, so
    the cut edge is a smooth curve."""
    a = abs(x)
    if kind == "crew":
        return 0.828 + 0.012 * ss(0.045, 0.095, a)
    if kind == "boat":
        return 0.815 + 0.015 * ss(0.075, 0.135, a)
    if kind == "scoop":
        low = 0.765 if front else 0.80
        return low + (0.832 - low) * ss(0.0, 0.1, a) - 0.03 * ss(0.12, 0.16, a)
    if kind == "vee":
        return min(0.74 + a * 1.35, 0.838) if front else 0.828 + 0.01 * ss(0.045, 0.095, a)
    if kind == "strap":
        return 0.782 if front else 0.772
    return 0.83


SHOULDER_X = abs(joint["UpperArm_L"].x)


def margin(part, i):
    """How far inside the garment vertex i is (meters, negative outside). Its zero line is the edge, so
    every boundary here must be a continuous function of position."""
    z, x, front = co[i].z, co[i].x, nrm[i].y < 0
    a, b = abs(x), main[i]
    if part["kind"] == "pants":
        if ARM[i] is not None or b in ("Head", "Neck"):
            return -0.1
        return min(z - 0.055 * H, 0.61 * H - z)
    if part["kind"] == "skirt" or b == "Head":
        return -0.1
    sleeve = part["sleeve"]
    if ARM[i] is not None and sleeve > 0:
        return (sleeve - ARM[i]) * 0.55
    if ARM[i] is not None and (ARM[i] > 0.14 or sleeve <= 0):
        return -0.03  # sleeveless: none of the arm, or the inside of the arm at the armpit hangs off it as a flap
    kind = part.get("neck", "crew")
    body_ = min(z - part.get("hem", 0.56) * H, neckline(kind, x, front) * H - z)
    if sleeve <= 0:  # a clean armhole: an ellipse round the shoulder joint
        hole = math.hypot((a - SHOULDER_X - 0.012) / 0.035, (z - 0.792 * H) / 0.072) - 1
        body_ = min(body_, hole * 0.035, SHOULDER_X + 0.012 - a)
    if kind == "strap":
        body_ = max(body_, min(0.021 - abs(a - 0.082), 0.842 * H - z, z - 0.74 * H))
    return body_


def cut(part):
    """The body surface clipped to the garment: new vertices lie exactly on the boundary, carrying
    the skin's position, normal and weights there, so the edge is a clean line that bends with it."""
    m = [margin(part, i) for i in range(len(co))]
    verts, index, faces = [], {}, []

    def old(i):
        if i not in index:
            index[i] = len(verts)
            verts.append((co[i], nrm[i], wt[i]))
        return index[i]

    def mid(i, j):
        key = (min(i, j), max(i, j))
        if key not in index:
            t = m[i] / (m[i] - m[j])
            w = {k: wt[i].get(k, 0) * (1 - t) + wt[j].get(k, 0) * t for k in set(wt[i]) | set(wt[j])}
            index[key] = len(verts)
            verts.append((co[i].lerp(co[j], t), nrm[i].lerp(nrm[j], t).normalized(), w))
        return index[key]

    for f in faces_all:
        for k in range(1, len(f) - 1):
            tri = (f[0], f[k], f[k + 1])
            if max(m[v] for v in tri) <= 0:
                continue
            poly = []
            for a, b in zip(tri, tri[1:] + tri[:1]):
                if m[a] > 0:
                    poly.append(old(a))
                if (m[a] > 0) != (m[b] > 0):
                    poly.append(mid(a, b))
            if len(poly) >= 3:
                faces.append(poly)
    return verts, faces, m


def sheet_material(name, path, rough):
    m = mat(name, path, rough=rough)
    return m


def finish(name, verts, faces, weights, material):
    """A skinned mesh with front-and-back planar UVs."""
    g = bpy.data.meshes.new(name)
    g.from_pydata(verts, [], faces)
    g.update()
    layer = g.uv_layers.new()
    for poly in g.polygons:
        back = poly.normal.y > 0
        poly.use_smooth = True
        for li in poly.loop_indices:
            p = g.vertices[g.loops[li].vertex_index].co
            u = min(0.999, max(0.001, p.x + 0.5))
            layer.data[li].uv = (0.5 + (1 - u) * 0.5 if back else u * 0.5, p.z / H)
    g.materials.append(material)
    ob = bpy.data.objects.new(name, g)
    scene.collection.objects.link(ob)
    groups = {}
    for i, w in enumerate(weights):
        total = sum(w.values()) or 1
        for bone, x in w.items():
            if bone not in groups:  # not setdefault, which would make a new group on every call
                groups[bone] = ob.vertex_groups.new(name=bone)
            groups[bone].add([i], x / total, "REPLACE")
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig
    return ob


def shell(name, part, material):
    ease = part.get("ease", 0.007 if part["kind"] == "pants" else 0.012)
    verts, faces, _ = cut(part)
    src = [v[0] for v in verts]
    pos = [c + n * ease for c, n, _ in verts]
    near = [set() for _ in verts]
    edge_use = {}
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            near[a].add(b)
            near[b].add(a)
            edge_use[tuple(sorted((a, b)))] = edge_use.get(tuple(sorted((a, b))), 0) + 1
    rim = {v for e, n in edge_use.items() if n == 1 for v in e}

    ring_ = [set() for _ in verts]
    for (a, b), n in edge_use.items():
        if n == 1:
            ring_[a].add(b)
            ring_[b].add(a)
    for _ in range(12):  # even out the cut edge along itself
        new = list(pos)
        for i in rim:
            if len(ring_[i]) == 2:
                new[i] = pos[i].lerp(sum((pos[j] for j in ring_[i]), Vector()) / 2, 0.5)
        pos[:] = new

    def smooth_all(times):
        for _ in range(times):
            new = list(pos)
            for i, ns in enumerate(near):
                if i not in rim and ns:
                    new[i] = pos[i].lerp(sum((pos[j] for j in ns), Vector()) / len(ns), 0.6)
            pos[:] = new

    def outside():
        """No vertex closer to the skin than its ease: find the nearest skin and push out from it."""
        for i, p in enumerate(pos):
            hit, n, _, _ = skin_tree.find_nearest(p, 0.08)
            if hit is not None:
                d = (p - hit).dot(n)
                if d < ease:
                    pos[i] = p + n * (ease - d)

    smooth_all(4)
    outside()
    smooth_all(1)
    outside()
    if part["kind"] == "top" and not name.startswith("base"):
        # Cloth hangs across the front instead of following every curve (see hung_front).
        # The grid says where front-facing cloth goes; the move is then spread over the mesh, so cloth at
        # the sides follows part of the way and bridges to the body instead of folding.
        x0, z0, step, depth = hung_front()
        want, sure = [0.0] * len(pos), [0.0] * len(pos)
        before = [p.y for p in pos]
        # An edge (neckline, armhole) lies on the skin; the drape comes in over the 3 cm inside it, or the
        # skin shows in the gap under the edge.
        hops = {i: 0 for i in rim}
        ring = list(rim)
        for k in range(1, 6):
            ring = [j for i in ring for j in near[i] if j not in hops]
            for j in ring:
                hops[j] = k
        for i, (c, n, _) in enumerate(verts):
            p = pos[i]
            w = (ss(0.62, 0.66, p.z / H) * ss(0.81, 0.775, p.z / H) * ss(0.165, 0.135, abs(p.x))
                 * ss(-0.05, 0.25, -n.y))
            fx, fz = (p.x - x0) / step, (p.z - z0) / step
            ix, iz = int(fx), int(fz)
            if w <= 0 or not (0 <= ix < depth.shape[1] - 1 and 0 <= iz < depth.shape[0] - 1):
                continue
            tx, tz = fx - ix, fz - iz
            d = ((depth[iz, ix] * (1 - tx) + depth[iz, ix + 1] * tx) * (1 - tz)
                 + (depth[iz + 1, ix] * (1 - tx) + depth[iz + 1, ix + 1] * tx) * tz)
            want[i], sure[i] = -(d + ease) - p.y, w * ss(0, 5, hops.get(i, 5))
        move = [w * m for w, m in zip(sure, want)]
        for _ in range(80):
            move = [0 if i in rim else sure[i] * want[i] + (1 - sure[i]) * (sum(move[j] for j in near[i]) / len(near[i]) if near[i] else 0)
                    for i in range(len(pos))]
        # Across the same area take x and z from the skin itself: pushing out along the normal by the ease
        # folds the cloth over itself in the crease under and beside the bust, and the skin has no folds.
        pull = list(sure)
        for _ in range(30):
            pull = [0 if i in rim else max(sure[i], sum(pull[j] for j in near[i]) / len(near[i]) if near[i] else 0) for i in range(len(pos))]
        for i, m in enumerate(move):
            if m or pull[i]:
                p, c = pos[i], src[i]
                pos[i] = Vector((p.x + (c.x - p.x) * pull[i], p.y + m, p.z + (c.z - p.z) * pull[i]))
        moved = [i for i, m in enumerate(move) if (abs(m) > 0.0005 or pull[i] > 0.05) and i not in rim and near[i]]
        for k in range(40):  # even out what is left, with Taubin's alternating step so the bust keeps its size
            f = 0.5 if k % 2 == 0 else -0.53
            new = {i: pos[i].lerp(sum((pos[j] for j in near[i]), Vector()) / len(near[i]), f) for i in moved}
            for i, p in new.items():
                pos[i] = p
        for i in moved:  # only over the bust may cloth sit nearer the skin than before (over the point)
            z = pos[i].z / H
            back = pos[i].y - before[i]
            if back > 0:
                pos[i] = Vector((pos[i].x, before[i] + back * ss(0.66, 0.69, z) * ss(0.79, 0.76, z), pos[i].z))
        # No push back out to the skin here: along the skin's normal it folded the cloth at the steep outer
        # side of the bust, and straight back it rebuilt the point. Skin under clothes is hidden in the game.
    # Pushing out along the normal by the ease folds the cloth over itself wherever the skin curves in
    # tighter than the ease (creases, the side of the bust). Find triangles turned inside out against the skin
    # triangle they came from and even out their corners until none is left.
    def folded():
        bad = set()
        for f in faces:
            a, b, c = (pos[v] for v in f[:3])
            sa, sb, sc = (src[v] for v in f[:3])
            n1, n0 = (b - a).cross(c - a), (sb - sa).cross(sc - sa)
            if n1.length > 1e-12 and n0.length > 1e-12 and n1.normalized().dot(n0.normalized()) < -0.1:
                bad.update(f)
        return bad
    for _ in range(10):  # (under the arm, where arm and side press together, some stay: unseen)
        bad = folded()
        if not bad:
            break
        grow = set(bad)
        for i in bad:
            grow.update(near[i])
        for _ in range(3):
            new = {i: pos[i].lerp(sum((pos[j] for j in near[i]), Vector()) / len(near[i]), 0.5)
                   for i in grow if near[i] and i not in rim}
            for i, p in new.items():
                pos[i] = p
    return finish(name, pos, faces, [v[2] for v in verts], material)


skin_tree = BVHTree.FromPolygons(co, faces_all)


_HUNG = []


def hung_front():
    """How far forward cloth stands over the front of the torso, as a grid over (x, z). Taken from the
    skin seen from the front (rounded at the bust, above), then: a 5 cm ball rolled over it, so cloth
    spans hollows instead of sinking into them; below the bust it falls no faster than 0.4 per unit drop, as a shirt hangs from the bust; a 12 mm blur, so
    the cone those two leave at the front of the bust is rounded as cloth rounds it."""
    if _HUNG:
        return _HUNG[0]
    import numpy as np
    step = 0.003
    xs = np.arange(-0.17, 0.1701, step)
    zs = np.arange(0.55 * H, 0.83 * H, step)
    b = np.full((len(zs), len(xs)), np.nan)
    for r, z in enumerate(zs):
        for c, x in enumerate(xs):
            hit = skin_tree.ray_cast(Vector((x, -0.6, z)), Vector((0, 1, 0)), 1.0)[0]
            if hit is not None:
                b[r, c] = -hit.y
    b = np.where(np.isnan(b), np.nanmin(b), b)

    def ball(radius):
        k = int(radius / step)
        return [(dz, dx, math.sqrt(max(0, radius ** 2 - (dx * step) ** 2 - (dz * step) ** 2)))
                for dz in range(-k, k + 1) for dx in range(-k, k + 1) if (dx * dx + dz * dz) * step * step <= radius ** 2]

    def shifted(a, dz, dx, k):
        p = np.pad(a, k, mode="edge")
        return p[k + dz:k + dz + a.shape[0], k + dx:k + dx + a.shape[1]]

    def erode(a, offs, k):
        return np.min([shifted(a, dz, dx, k) - h for dz, dx, h in offs], axis=0)

    def dilate(a, offs, k):
        return np.max([shifted(a, dz, dx, k) + h for dz, dx, h in offs], axis=0)

    big = ball(0.05)
    kb = int(0.05 / step)
    f = erode(dilate(b, big, kb), big, kb)      # closing: spans hollows
    for r in range(len(zs) - 2, -1, -1):        # rows run upward; hang each from the one above
        f[r] = np.maximum(f[r], f[r + 1] - 0.4 * step)
    g = np.exp(-0.5 * (np.arange(-12, 13) / 4.0) ** 2)
    g /= g.sum()
    def blur(a):
        for axis in (0, 1):
            a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 12, mode="edge"), g, mode="valid"), axis, a)
        return a
    f = blur(f)
    # The blur lowers the top of the bust below the skin. Lift the cloth there by a smooth bump as wide as
    # the shortfall (spread 2 cm, then blurred), not by pushing single points out, which made a point.
    flat = [(dz, dx, 0.0) for dz, dx, _ in ball(0.02)]
    for _ in range(3):
        short = np.maximum(0, b - 0.005 - f)
        f = f + blur(dilate(short, flat, int(0.02 / step)))
    _HUNG.append((float(xs[0]), float(zs[0]), step, f))
    return _HUNG[0]


tree = BVHTree.FromPolygons(co, [f for f in faces_all if all(ARM[v] is None for v in f)])
SEG = 64


def ring(z, ease):
    """The body's outline at height z, walking around the vertical axis."""
    c = Vector((0, joint["Hips"].y, z))
    out = []
    for k in range(SEG):
        a = k / SEG * 2 * math.pi
        d = Vector((math.sin(a), -math.cos(a), 0))
        hit = tree.ray_cast(c + d * 0.6, -d, 0.6)
        r = (hit[0] - c).length if hit[0] else 0.1
        out.append((d, r + ease, c))
    return out


def skirt(name, part, material):
    top, hem = 0.615 * H, part["hem"] * H
    hips = [ring(top - (top - 0.49 * H) * t, 0.014) for t in (0, 0.25, 0.5, 0.75, 1)]
    ROWS = 22
    verts, weights, faces = [], [], []
    base = hips[-1]
    for j in range(ROWS + 1):
        z = top + (hem - top) * j / ROWS
        if z >= 0.49 * H:
            t = (top - z) / (top - 0.49 * H) * 4
            a, b = hips[int(t)], hips[min(4, int(t) + 1)]
            rs = [(p[0], p[1] + (q[1] - p[1]) * (t - int(t))) for p, q in zip(a, b)]
            below = 0
        else:
            below = (0.49 * H - z) / max(1e-6, 0.49 * H - hem)
            rs = [(p[0], p[1] + part["flare"] * below) for p in base]
        for k, (d, r) in enumerate(rs):
            fold = math.sin(k / SEG * 2 * math.pi * part.get("pleats", 0)) * 0.018 * below if part.get("pleats") else 0
            p = Vector((0, joint["Hips"].y, z)) + d * (r + fold)
            verts.append(p)
            leg = min(0.85, below * 1.1)  # the lower it hangs, the more it follows the thigh on its side
            left = min(1, max(0, 0.5 + p.x / 0.16))
            weights.append({"Hips": 1 - leg, "Thigh_L": leg * left, "Thigh_R": leg * (1 - left)})
    for j in range(ROWS):
        for k in range(SEG):
            q, r = j * SEG + k, j * SEG + (k + 1) % SEG
            faces.append((q, q + SEG, r + SEG, r))
    return finish(name, verts, faces, weights, material)


def hood(name, part, material):
    c = joint["Neck"] + Vector((0, 0.085, -0.045))
    verts, faces = [], []
    N, M = 20, 8
    for j in range(M + 1):
        t = j / M
        for i in range(N + 1):
            a = (i / N - 0.5) * math.pi * 1.5
            r = 0.095 * math.cos(t * math.pi / 2 * 0.85)
            verts.append(c + Vector((math.sin(a) * (r + 0.02), math.cos(a) * r * 0.75 - 0.03 * (1 - t), 0.06 - t * 0.17)))
    for j in range(M):
        for i in range(N):
            q = j * (N + 1) + i
            faces.append((q, q + 1, q + N + 2, q + N + 1))
    return finish(name, verts, faces, [{"Chest": 0.6, "Spine": 0.4}] * len(verts), material)


# A plain base layer the wearer always has on, under every outfit, so the model is never undressed.
base_layer = mat("MH_Underlayer", rough=0.9, color=(0.36, 0.2, 0.15, 1))
base_layer.use_backface_culling = False
under = [{"kind": "top", "sleeve": 0.0, "neck": "strap", "hem": 0.64, "ease": 0.003},
         {"kind": "pants", "ease": 0.003}]
for i, part in enumerate(under):
    ob = shell(f"base_{i}", part, base_layer)
    if part["kind"] == "pants":  # shorts: drop what is below mid thigh
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 0.41 * H], context="VERTS")
        bm.to_mesh(ob.data)
        bm.free()

for outfit, o in SPEC.items():
    for i, part in enumerate(o["parts"]):
        m = sheet_material(f"G_{outfit}_{i}", os.path.join(TEXTURES, f"{outfit}_{i}.jpg"), 0.85)
        m.use_backface_culling = False
        name = f"G_{outfit}_{i}"
        (skirt if part["kind"] == "skirt" else shell)(name, part, m)
        if part.get("hood"):
            hood(f"G_{outfit}_hood", part, m)

# Which outfits hide each point of the skin and the base layer: bit k for outfit k, kept in a second UV
# map that the game reads to leave those triangles out. A margin keeps skin under every garment edge.
def covered_bits(p, i_arm, i_main, inside=0.018):
    bits = 0
    for k, o in enumerate(SPEC.values()):
        for part in o["parts"]:
            if part["kind"] == "skirt":  # skin well inside a skirt is not drawn either
                if i_arm is None and (part["hem"] + 0.035) * H < co[p].z < 0.6 * H:
                    bits |= 1 << k
            elif margin(part, p) > inside:
                bits |= 1 << k
    return bits


bits = [covered_bits(i, ARM[i], main[i]) for i in range(len(co))]
# The base layer goes from under an outfit right to its edges and a little past them: left in, it showed
# as a brown patch beside an armhole whose edge sits a few millimeters in from the base layer's. (Not at
# the middle, where it is what shows at the bottom of a V neck.)
under_bits = [covered_bits(i, ARM[i], main[i], -0.012 if abs(co[i].x) > 0.1 else 0.018) for i in range(len(co))]
kd = KDTree(len(co))
for i, c in enumerate(co):
    kd.insert(c, i)
kd.balance()
for ob in [body] + [o for o in scene.collection.objects if o.name.startswith("base_")]:
    layer = ob.data.uv_layers.new(name="hide")
    for loop in ob.data.loops:
        i = loop.vertex_index
        layer.data[loop.index].uv = (bits[i] if ob is body else under_bits[kd.find(ob.data.vertices[i].co)[1]], 0)
