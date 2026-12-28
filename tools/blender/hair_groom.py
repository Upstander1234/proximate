# Run by hair_shapes.py (inside patient_mh.py --player): the hair styles grown as strands and laid
# down as textured cards. Thousands of strands are rooted over the scalp, combed from the part and the
# crown, hung under gravity against the head and body (clear of the clothes), gathered where a style
# ties them (ponytails, braids, buns), clumped, and each clump becomes one card textured from
# tools/blender/hair_cards.png (tools/blender/hair_texture.py). A dark cap under it all keeps the
# scalp from showing. Mesh names, materials and the "Head" weight are as before: H_<style>.
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

COLS = 8
_me = body.data
_bvh = BVHTree.FromPolygons([v.co.copy() for v in _me.vertices], [tuple(p.vertices) for p in _me.polygons])
NECK_Z = EY - 0.13          # where the neck meets the shoulders, about
DS = 0.007                  # strand step, m
CENTER = Vector((0, CY, EY + 0.02))


def smooth_(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


EARS = [Vector((sx * HW, CY + 0.005, EY - 0.012)) for sx in (-1, 1)]


def clearance(p, layer):
    """How far a strand keeps off the skin: a little on the scalp (hair has volume, deeper layers
    lie closer), more on the shoulders and back, where the clothes are, and over the ears, which
    hair drapes over rather than following every fold of."""
    head = 0.0025 + 0.013 * layer
    head += 0.014 * max(math.exp(-((p - e).length / 0.04) ** 2) for e in EARS)
    return head + (0.02 + 0.01 * layer - head) * smooth_(NECK_Z + 0.03, NECK_Z - 0.05, p.z)


def push(p, off):
    loc, n, _, _ = _bvh.find_nearest(p, 0.3)
    if loc is None:
        return p
    if (p - loc).dot(n) < off:
        return loc + n * off
    return p


def outward(p):
    loc, n, _, _ = _bvh.find_nearest(p, 0.3)
    return n if loc is not None else (p - CENTER).normalized()


def tangent(d, n):
    t = d - n * d.dot(n)
    return t.normalized() if t.length > 1e-6 else Vector((0, 0, -1))


# ---- roots ---------------------------------------------------------------------------------------

def scalp_roots(count, seed, band=None):
    """Points spread evenly over the scalp above the hairline, with their skin normals; with band
    (lo, hi), only that close to the hairline."""
    ok = (lambda h: h > 0.002) if band is None else (lambda h: band[0] < h < band[1])
    rng = random.Random(seed)
    faces, areas = [], []
    for f in _me.polygons:
        c = f.center
        if abs(c.x) < HW + 0.03 and c.z > EY - 0.09 and (hairline(c) > 0.002 if band is None else band[0] - 0.01 < hairline(c) < band[1] + 0.01) and f.normal.length > 0.5:
            faces.append(f)
            areas.append(f.area)
    total = sum(areas)
    acc, cum = 0.0, []
    for a in areas:
        acc += a
        cum.append(acc)
    import bisect
    pts = []
    kd = None
    tries = 0
    minsep = math.sqrt(total / count) * 0.62
    while len(pts) < count and tries < count * 6:
        tries += 1
        f = faces[min(len(faces) - 1, bisect.bisect(cum, rng.random() * total))]
        vs = [_me.vertices[i].co for i in f.vertices]
        u, v = rng.random(), rng.random()
        if u + v > 1:
            u, v = 1 - u, 1 - v
        p = vs[0] + (vs[1] - vs[0]) * u + (vs[2] - vs[0]) * v
        if not ok(hairline(p)):
            continue
        if kd is not None and kd.find(p)[2] < minsep:
            continue
        pts.append((p, f.normal.copy()))
        if len(pts) % 64 == 0 or kd is None:
            kd = KDTree(len(pts))
            for i, (q, _) in enumerate(pts):
                kd.insert(q, i)
            kd.balance()
    return pts


# ---- one strand ----------------------------------------------------------------------------------

class Strand:
    __slots__ = ("fine", "root", "n", "pts", "layer", "phase", "free", "clump", "kind", "seed", "tkey", "tie", "face", "bang")


def comb(p, n, st):
    """Which way a root's hair is combed: forward for bangs, away from the part on top, away from
    the crown at the back."""
    if st.get("bangs") and is_bang(p, st):
        lean = st.get("sweep", 0.0) * 6 + 0.18 * math.sin(p.x * 190 + 0.7)  # pieces lean slightly apart
        return tangent(Vector((lean, -1, -0.35)), n)
    crown = Vector((0, CY + RY * 0.3, TOP - 0.012))
    part = st.get("part", 0.012)  # a part a little off center
    if p.y < crown.y and p.z > EY + 0.05:
        side = 1 if p.x >= part else -1
        d = Vector((side * 1.0, 0.25, -0.4))
        if st.get("back"):  # combed straight back (pulled into a tie)
            d = Vector((0, 1, -0.2))
        return tangent(d, n)
    return tangent(p - crown + Vector((0, 0, -0.04)), n)


def is_bang(p, st):
    b = st["bangs"]
    return abs(p.x) < b["half"] and p.y < CY - RY * 0.25 and p.z > EY + 0.06


def grow(s, st, rng):
    """Grow a strand from its root: combed direction, stiff at the root, then hanging, kept off the
    head and body. A tie pulls it tight over the scalp to the tie; what is left continues as a tail,
    braid or bun."""
    p0, n = s.root, s.n
    length = st["length"](p0, rng)
    if st.get("bangs") and is_bang(p0, st):
        # Bangs fall in pieces a couple of centimeters wide, each its own length.
        # Pieces vary more than a blunt cut would, strands within a piece vary too, and the fringe is
        # longer toward the temples, so its lower edge is an arch of points rather than a straight line.
        piece = math.sin(p0.x * 260 + 1.3) * 0.5 + math.sin(p0.x * 610 + 4.1) * 0.35
        arch = 1 + 0.22 * min(1.0, abs(p0.x) / st["bangs"]["half"]) ** 2
        length = st["bangs"]["len"] * arch * (0.97 + 0.26 * piece) * rng.uniform(0.84, 1.12)
    elif st.get("ties") and FACE(p0):
        length = st.get("face_len", 0.17) * rng.uniform(0.85, 1.1)
    tie = None
    s.tkey, s.tie, s.face = None, None, {}
    s.bang = bool(st.get("bangs")) and is_bang(p0, st)
    for t in (() if (st.get("bangs") and is_bang(p0, st)) or getattr(s, "fine", False) else st.get("ties", ())):
        if t["take"](p0):
            tie = t
            break
    d = comb(p0, n, st)
    if getattr(s, "fine", False) and st.get("toward") is not None:  # short hairs swept up into the tie
        d = tangent((st["toward"] - p0).normalized(), n)
    p = p0 + n * 0.0015
    pts, phase = [p.copy()], []
    used = 0.0
    stiff = st.get("stiff", 0.8)
    lift = st.get("lift", 0.12)
    # A strand rises a little off the scalp before lying down: the root angle.
    d = (d + n * lift).normalized()
    cut = st.get("cut")
    while used < length:
        if tie is not None:
            to = tie["at"] - p
            if to.length < tie["r"] * 1.1:
                break
            # Over the scalp the hair is drawn along the head; near the tie it leaves the head for it.
            near = to.length < 0.045
            want = to.normalized() if near else tangent(to.normalized(), outward(p))
            d = (d * 0.35 + want * 0.65).normalized()
            off = 0.0018 + 0.004 * s.layer if not near else 0.001
        else:
            k = min(1.0, used / 0.05)
            g = Vector((0, 0, -1))
            bias = st.get("bias")
            if bias is not None and p.z > NECK_Z - 0.08:  # only to get past the shoulders, then it hangs
                g = (g + bias(p, p0) * k * smooth_(NECK_Z - 0.08, NECK_Z + 0.02, p.z)).normalized()
            d = (d * stiff + g * (1 - stiff)).normalized()
            off = clearance(p, s.layer)
            # On the skull the hair lies along it (combed and held by the hair around it) until it
            # passes the widest part and drops away under its own weight.
            o = outward(p)
            loc = _bvh.find_nearest(p, 0.3)[0]
            if loc is not None and (p - loc).length < off + 0.006 and (o.z > -0.15 or p.z > EY - 0.02):
                d = tangent(d, o)
        q = push(p + d * DS, off)
        step = q - p
        if step.length < DS * 0.35:  # pinned against the body: it rests there, it does not pile up
            break
        d = step.normalized()
        p = q
        pts.append(p.copy())
        phase.append("scalp" if tie else "free")
        used += step.length
        if cut is not None and tie is None and cut(p, p0, s):
            break
    s.pts, s.phase = pts, ["scalp"] + phase
    s.free = 1.0
    if tie is not None:
        s.tie = id(tie)
        rest = max(0.02, length - used) * tie.get("keep", 1.0)
        tie["then"](s, tie, rest, rng)


def tail_from(s, tie, rest, rng):
    """Hair through a tie: starts in the bundle and hangs on its own from there."""
    at, d0 = tie["at"], tie["dir"].normalized()
    a, b = d0.orthogonal().normalized(), None
    b = d0.cross(a)
    r = tie["r"] * math.sqrt(rng.random())
    th = rng.random() * 6.283
    p = at + (a * math.cos(th) + b * math.sin(th)) * r
    d = (d0 + (a * math.cos(th) + b * math.sin(th)) * tie.get("splay", 0.25) * r / tie["r"]).normalized()
    s.tkey = Vector((math.cos(th) * r, math.sin(th) * r, s.layer * 0.01))
    used = 0.0
    while used < rest:
        k = min(1.0, used / 0.08)
        d = (d * (0.93 - 0.05 * k) + Vector((0, 0, -1)) * (0.07 + 0.05 * k)).normalized()
        q = push(p + d * DS, clearance(p, s.layer) + 0.004)
        step = q - p
        if step.length < 1e-6:
            break
        d, p = step.normalized(), q
        s.pts.append(p.copy())
        s.phase.append("tail")
        used += step.length


def braid_line(tie):
    """The braid's center, sampled finely, kept clear of the body by more than its half width, and
    smoothed so that clearing the body leaves no kinks."""
    if "line" not in tie:
        path, W = tie["path"], tie["w"]
        pts = [bez(path, i / 200) for i in range(201)]
        for _ in range(6):
            pts = [push(p, W * 0.55 + 0.012) for p in pts]
            for _ in range(8):
                pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
        tie["line"] = pts
    return tie["line"]


def along(line, t):
    f = min(1.0, max(0.0, t)) * (len(line) - 1)
    i = min(len(line) - 2, int(f))
    return line[i].lerp(line[i + 1], f - i)


def braid_from(s, tie, rest, rng):
    """Three bundles plaited along the braid's path: each crosses over the middle in turn."""
    path, W = tie["path"], tie["w"]
    line = braid_line(tie)
    bez = lambda _p, t: along(line, t)
    total = sum((Vector(b) - Vector(a)).length for a, b in zip(path, path[1:])) * 1.15
    blen = min(total, rest)
    bundle = int(rng.random() * 3)
    r_, a_ = math.sqrt(rng.random()), rng.random() * 6.283
    ou, ov = r_ * math.cos(a_), r_ * math.sin(a_)
    s.tkey = Vector((bundle * 0.2, ou * 0.012, ov * 0.012))
    period = W * 2.3
    s_ = 0.0
    prev = s.pts[-1]
    while s_ < blen:
        t = s_ / total
        c = bez(path, t)
        dpath = (bez(path, min(1, t + 0.01)) - bez(path, max(0, t - 0.01))).normalized()
        nrm = outward(c)
        across = dpath.cross(nrm).normalized()
        nrm = across.cross(dpath).normalized()
        taper = 1 - 0.4 * t
        ph = 6.283 * s_ / period + bundle * 6.283 / 3
        rb = W * 0.27 * taper
        x = math.sin(ph) * W * 0.36 * taper
        z = math.sin(2 * ph) * W * 0.24 * taper
        p = c + across * (x + ou * rb) + nrm * (z + ov * rb * 0.7)
        rad = across * (x + ou * rb) + nrm * (z + ov * rb * 0.7)
        s.face[len(s.pts)] = (rad.normalized() if rad.length > 1e-5 else nrm).lerp(nrm, 0.35).normalized()
        s.pts.append(p)
        s.phase.append("braid")
        s_ += DS
        prev = p
    # The loose end below the elastic.
    end = bez(path, min(1, blen / total))
    d = (bez(path, min(1, blen / total)) - bez(path, max(0, blen / total - 0.02))).normalized()
    p = prev
    spread = Vector((rng.gauss(0, 1), rng.gauss(0, 0.6), 0)) * 0.006
    for i in range(int(min(rest - blen + 0.03, 0.06) / DS)):
        p = p + (d + spread * 8 * (i / 8)).normalized() * DS
        s.pts.append(p.copy())
        s.phase.append("tail")
    tie["end"] = end


def bun_from(s, tie, rest, rng):
    """A bun is the tail twisted into a rope and wound round its own base in about two turns, each turn
    smaller and further out, the end tucked under: every strand runs along the rope, round its twist."""
    c, R, base = tie["center"], tie["R"], tie["at"]
    axis = (c - CENTER).normalized()
    e1 = axis.orthogonal().normalized()
    e2 = axis.cross(e1)
    turns = 2.1
    def path(u):
        a = u * turns * 6.283
        rho = R * (0.78 - 0.42 * u)
        h = R * (-0.15 + 0.75 * u)
        return base + axis * (R * 0.35 + h) + (e1 * math.cos(a) + e2 * math.sin(a)) * rho
    rope = R * 0.46
    total = sum((path((i + 1) / 80) - path(i / 80)).length for i in range(80))
    phi0 = rng.random() * 6.283
    rad = math.sqrt(rng.random())
    s.tkey = Vector((math.cos(phi0) * rad * 0.02, math.sin(phi0) * rad * 0.02, 0))
    umax = min(1.0, rest / total)
    n = max(2, int(umax * total / DS))
    for i in range(n):
        u = umax * i / (n - 1)
        q = path(u)
        t = (path(min(1, u + 0.005)) - path(max(0, u - 0.005))).normalized()
        nn = (q - (base + axis * axis.dot(q - base))).normalized()  # out from the bun's axis
        bb = t.cross(nn).normalized()
        nn = bb.cross(t).normalized()
        phi = phi0 + u * total / (R * 2.2) * 6.283  # the rope's twist: one turn every couple of bun radii
        r = rope * (1 - 0.45 * u) * rad * (1 - 0.6 * max(0.0, (u - umax + 0.06) / 0.06))  # tip tucked in
        off = nn * math.cos(phi) + bb * math.sin(phi)
        p = q + off * r
        s.face[len(s.pts)] = off.lerp(nn, 0.4).normalized()
        s.pts.append(p)
        s.phase.append("bun")


# ---- clumps to cards -----------------------------------------------------------------------------

def relax(s, it=2):
    """Smooth the free part of a strand a little: no single kinked step."""
    for _ in range(it):
        q = [p.copy() for p in s.pts]
        for i in range(1, len(q) - 1):
            if s.phase[i] in ("free", "tail"):
                q[i] = s.pts[i] * 0.5 + (s.pts[i - 1] + s.pts[i + 1]) * 0.25
        s.pts = q


def clumps(strands, size, rng, key=None):
    """Group strands whose roots (and depth in the hair) are close, the way hair falls in locks."""
    key = key or (lambda s: s.root + s.n * s.layer * 0.06)
    kd = KDTree(len(strands))
    for i, s in enumerate(strands):
        kd.insert(key(s), i)
    kd.balance()
    order = list(range(len(strands)))
    rng.shuffle(order)
    seeds = []
    taken = [False] * len(strands)
    for i in order:
        if taken[i]:
            continue
        seeds.append(i)
        for _, j, _ in kd.find_range(key(strands[i]), size):
            taken[j] = True
    kd2 = KDTree(len(seeds))
    for k, i in enumerate(seeds):
        kd2.insert(key(strands[i]), k)
    kd2.balance()
    groups = [[] for _ in seeds]
    for i, s in enumerate(strands):
        groups[kd2.find(key(s))[1]].append(i)
    return [g for g in groups if g]


def split(strands, group, limit=0.022):
    """A lock whose strands went separate ways (round both sides of a shoulder, say) is two locks."""
    if len(group) < 2:
        return [group]
    worst = 0.0
    for f in (0.35, 0.65, 1.0):
        ps = [strands[i].pts[min(len(strands[i].pts) - 1, int(len(strands[i].pts) * f))] for i in group]
        c = sum(ps, Vector()) / len(ps)
        worst = max(worst, max((p - c).length for p in ps))
    if worst < limit:
        return [group]
    # two-means on the strands' whole paths, sampled at three points
    feat = lambda i: [strands[i].pts[min(len(strands[i].pts) - 1, int(len(strands[i].pts) * f))] for f in (0.35, 0.65, 1.0)]
    fs = {i: feat(i) for i in group}
    dist = lambda a, b: sum((x - y).length for x, y in zip(a, b))
    a = group[0]
    a = max(group, key=lambda i: dist(fs[i], fs[a]))
    b = max(group, key=lambda i: dist(fs[i], fs[a]))
    ca, cb = fs[a], fs[b]
    for _ in range(4):
        A = [i for i in group if dist(fs[i], ca) <= dist(fs[i], cb)]
        B = [i for i in group if dist(fs[i], ca) > dist(fs[i], cb)]
        if not A or not B:
            return [group]
        ca = [sum((fs[i][k] for i in A), Vector()) / len(A) for k in range(3)]
        cb = [sum((fs[i][k] for i in B), Vector()) / len(B) for k in range(3)]
    return split(strands, A, limit) + split(strands, B, limit)


def pull(strands, group, amount, rng):
    """Strands of a lock drift together toward their tips."""
    guide = max(group, key=lambda i: len(strands[i].pts))
    g = strands[guide].pts
    for i in group:
        s = strands[i]
        for j in range(1, len(s.pts)):
            if s.phase[j] not in ("free", "tail") or j >= len(g):
                continue
            k = amount * min(1.0, (j * DS) / 0.12) ** 0.8
            s.pts[j] = s.pts[j].lerp(g[j], k)


def card_from(group, strands, mesh, col, rng, wmin=0.004, wmax=0.02, swing=(0.07, 0.45)):
    if group and all(getattr(strands[i], "bang", False) for i in group):
        wmin, wmax = 0.008, 0.024   # fringe locks run wider, so the forehead is covered rather than striped
    """One card down the middle of a lock, as wide as the lock, lying flat on the hair surface."""
    ss = [strands[i] for i in group]
    n = sorted(len(s.pts) for s in ss)[int(len(ss) * 0.7)] if len(ss) > 1 else len(ss[0].pts)
    if n < 4:
        return
    curly = any(ph in ("braid", "bun") for s in ss for ph in s.phase)
    bang = all(getattr(s, "bang", False) for s in ss)
    step = 1 if curly else 2 if n < 40 else 3
    idx = list(range(0, n, step))
    if idx[-1] != n - 1:
        idx.append(n - 1)
    rings = []
    for j in idx:
        pts = [s.pts[min(j, len(s.pts) - 1)] for s in ss]
        c = sum(pts, Vector()) / len(pts)
        fs = [s.face[j] for s in ss if getattr(s, "face", None) and j in s.face]
        rings.append((c, pts, (sum(fs, Vector()) / len(fs)).normalized() if fs else None))
    verts = []
    for k, (c, pts, face) in enumerate(rings):
        a = rings[max(0, k - 1)][0]
        b = rings[min(len(rings) - 1, k + 1)][0]
        d = (b - a).normalized() if (b - a).length > 1e-7 else Vector((0, 0, -1))
        o = face if face is not None else outward(c)
        across = d.cross(o)
        if across.length < 1e-6:
            across = d.orthogonal()
        across.normalize()
        spread = math.sqrt(sum(((p - c).dot(across)) ** 2 for p in pts) / len(pts)) * 2.6
        w = min(wmax, max(wmin, spread)) * (1 if k else 0.8)
        if bang:  # a fringe piece narrows to its ends instead of stopping square across
            w *= 1 - 0.2 * (k / max(1, len(rings) - 1)) ** 3
        lift = o * w * 0.08  # a lock is a little rounded across
        verts.append((c - across * w * 0.5, c + lift, c + across * w * 0.5, o, across))
    u0 = col / COLS + 0.004
    u1 = (col + 1) / COLS - 0.004
    pad = rng.uniform(0, 0.25)  # where along the texture the card starts: not every card the same tips
    total = len(verts) - 1
    base = len(mesh.v)
    # Each lock shades as a rounded bundle turned its own way: the edges' normals lean out sideways and
    # the whole lock is tipped a little, so neighboring locks catch the light differently.
    # A fringe lock is tipped far less: wide cards each tipped their own way catch the light as pale blocks.
    tip_ = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) * (0.04 if bang else 0.18)
    for k, (l, m_, r, o, ac) in enumerate(verts):
        mesh.v.extend((l, m_, r))
        mesh.nrm.extend(((o - ac * 0.2 + tip_).normalized(), (o + tip_).normalized(), (o + ac * 0.2 + tip_).normalized()))
        # How free this part of the card is to swing: 0 where it is held (scalp, tie, bun), 1 far down.
        h = 0.0 if swing is None else min(1.0, max(0.0, (idx[k] * DS - swing[0]) / swing[1]))
        mesh.hang.extend((h, h, h))
    for k in range(total):
        a = base + k * 3
        v0 = 1 - pad * 0.0 - k / total * (1 - pad * 0.0)
        v1 = 1 - (k + 1) / total
        um = (u0 + u1) / 2
        mesh.quad((a, a + 1, a + 4, a + 3), [(u0, v0), (um, v0), (um, v1), (u0, v1)])
        mesh.quad((a + 1, a + 2, a + 5, a + 4), [(um, v0), (u1, v0), (u1, v1), (um, v1)])


class CardMesh(Strands):
    def __init__(self):
        super().__init__()
        self.nrm, self.hang = [], []

    def quad(self, ids, uvs, solid=False):
        super().quad(ids, uvs, solid)
        if len(self.nrm) < len(self.v):  # cap and tie geometry: normals from the head center
            for p in self.v[len(self.nrm):]:
                self.nrm.append((Vector(p) - CENTER).normalized())
        while len(self.hang) < len(self.v):
            self.hang.append(0.0)


def groom(style, st):
    rng = random.Random(sum(map(ord, style)))
    mesh = CardMesh()
    cap(mesh)
    for k in range(len(mesh.uv)):  # the cap uses the dense columns only
        mesh.uv[k] = [((u * 3 / COLS) % (3 / COLS), v) for u, v in mesh.uv[k]]
    roots = scalp_roots(st.get("count", 3600), sum(map(ord, style)))
    strands = []
    for p, n in roots:
        s = Strand()
        s.fine, s.root, s.n, s.layer = False, p, n, rng.random()
        grow(s, st, rng)
        relax(s, 4)
        strands.append(s)
    # Ends turned out (+) or under (-): the last few centimeters swing away from or toward the neck.
    if st.get("ends"):
        E = st["ends"]
        for s in strands:
            free = [j for j, ph in enumerate(s.phase) if ph == "free"]
            if len(free) < 6:
                continue
            last = free[-1]
            for j in free:
                f = 1 - (last - j) * DS / 0.045
                if f > 0:
                    r = Vector((s.pts[j].x, s.pts[j].y - CY, 0))
                    if r.length > 1e-5:
                        s.pts[j] = s.pts[j] + r.normalized() * E * f * f
    # Waves: a slow sideways swing, the same along a lock, growing from the root.
    if st.get("wave"):
        A = st["wave"]
        for s in strands:
            ph = (s.root.x * 18 + s.root.y * 11)
            for j in range(len(s.pts)):
                if s.phase[j] not in ("free", "tail"):
                    continue
                t = j * DS
                o = outward(s.pts[j])
                d = (s.pts[min(j + 1, len(s.pts) - 1)] - s.pts[max(0, j - 1)])
                if d.length < 1e-6:
                    continue
                across = d.normalized().cross(o).normalized()
                w = math.sin(t / 0.075 * 3.1416 + ph) * min(1, t / 0.1)
                s.pts[j] = s.pts[j] + across * A * w + o * A * 0.35 * abs(w)
    # What went through a tie becomes its own piece, grouped by where it sits in the bundle.
    heads, tails = [], []
    for s in strands:
        k = next((j for j, ph in enumerate(s.phase) if ph in ("tail", "braid", "bun")), None)
        if k is None:
            heads.append(s)
            continue
        a, b = Strand(), Strand()
        a.fine = b.fine = False
        a.tkey = a.tie = None
        a.root, a.n, a.layer, a.pts, a.phase = s.root, s.n, s.layer, s.pts[:k + 1], s.phase[:k + 1]
        b.root, b.n, b.layer, b.pts, b.phase = s.root, s.n, s.layer, s.pts[k:], s.phase[k:]
        b.tkey, b.tie = s.tkey, s.tie
        a.face, b.face = {}, {i - k: v for i, v in s.face.items() if i >= k}
        heads.append(a)
        tails.append(b)
    groups = [h for g in clumps(heads, st.get("clump_r", 0.012), rng) for h in split(heads, g)]
    for g in groups:
        pull(heads, g, st.get("clump", 0.55), rng)
    # Locks part from one another down their length: each drifts a little its own way, so the hair
    # separates into locks instead of lying as one sheet.
    for g in groups:
        drift = Vector((rng.gauss(0, 1), rng.gauss(0, 1), 0)) * st.get("separate", 0.0045)
        for i in g:
            s_ = heads[i]
            for j in range(len(s_.pts)):
                if s_.phase[j] == "free":
                    k = min(1.0, j * DS / 0.25)
                    s_.pts[j] = push(s_.pts[j] + drift * k, clearance(s_.pts[j], s_.layer) * 0.8)
    tgroups = []
    for tid in {t.tie for t in tails}:
        mine = [t for t in tails if t.tie == tid]
        # A ponytail is round: its cards wrap its own axis (the mean of its strands, step by step).
        hang = [t for t in mine if t.phase[-1] == "tail" and not any(ph == "braid" for ph in t.phase)]
        if hang:
            # A ponytail swells just under the elastic and tapers to its ends, bending a little.
            longest = max(len(t.pts) for t in hang)
            cs = []
            for j in range(longest):
                at = [t.pts[j] for t in hang if j < len(t.pts)]
                cs.append(sum(at, Vector()) / len(at))
            for t in hang:
                for j in range(len(t.pts)):
                    u = j / max(1, longest - 1)
                    k = (1 + 0.35 * math.sin(min(1.0, u / 0.25) * math.pi / 2)) * (1 - 0.55 * u ** 1.3)
                    t.pts[j] = cs[j] + (t.pts[j] - cs[j]) * k
            for j in range(max(len(t.pts) for t in hang)):
                at = [t.pts[j] for t in hang if j < len(t.pts)]
                c = sum(at, Vector()) / len(at)
                for t in hang:
                    if j < len(t.pts) and j not in t.face:
                        r = t.pts[j] - c
                        t.face[j] = (r.normalized() if r.length > 0.002 else outward(t.pts[j])).lerp(outward(t.pts[j]), 0.2).normalized()
        tgroups += [[mine[i] for i in g] for g in clumps(mine, 0.005 if mine[0].phase[-1] != "tail" or any(ph == "braid" for ph in mine[0].phase) else 0.0045, rng, key=lambda t: t.tkey)]
    strands = heads
    cards = 0
    for g in groups:
        depth = sum(strands[i].layer for i in g) / len(g)
        bang = all(getattr(strands[i], "bang", False) for i in g)
        # The fringe takes one dense and two wispier columns, whose strands end at staggered lengths.
        col = rng.choice((1, 1, 1, 3)) if bang else rng.choice((0, 1, 2)) if depth < 0.45 else rng.choice((2, 3, 4)) if depth < 0.8 else rng.choice((4, 5, 5))
        card_from(g, strands, mesh, col, rng)
        cards += 1
    for g in tgroups:
        braid = any(ph == "braid" for ph in g[0].phase)
        pull(g, list(range(len(g))), 0.3 if braid else 0.5, rng)
        depth = sum(t.layer for t in g) / len(g)
        col = rng.choice((0, 1, 2)) if depth < 0.75 else rng.choice((2, 3, 4))
        bun = any(ph == "bun" for ph in g[0].phase)
        card_from(list(range(len(g))), g, mesh, col, rng, 0.005 if braid else 0.013, 0.016 if braid else 0.024,
                  None if bun else (0.03, 0.4) if braid else (0.0, 0.3))
        cards += 1
    # The hairline: fine short hairs from just below to just above it, lying the way the hair is
    # combed, so hair thins out to skin instead of stopping at an edge.
    ts = [t for t in st.get("ties", ()) if t["take"](Vector((0, BY, EY - 0.05)))]
    fine_st = dict(st, length=lambda p, rng: rng.uniform(0.012, 0.04), cut=None, ties=(), bangs=None,
                   toward=ts[0]["at"] if ts else None)
    for p, n in scalp_roots(st.get("fine", 900), sum(map(ord, style)) + 1, (-0.005, 0.01)):
        f = Strand()
        f.fine, f.root, f.n, f.layer = True, p, n, rng.random() * 0.15
        grow(f, fine_st, rng)
        if len(f.pts) >= 4:
            card_from([0], [f], mesh, rng.choice((5, 6, 6)), rng, 0.004, 0.006, None)
    # Flyaways: single strands off the outside, wandering a little.
    for s in rng.sample(strands, int(len(strands) * st.get("fly", 0.02))):
        if len(s.pts) < 8:
            continue
        for j in range(len(s.pts) // 3, len(s.pts)):
            s.pts[j] = s.pts[j] + outward(s.pts[j]) * 0.006 * ((j - len(s.pts) // 3) / len(s.pts)) + \
                Vector((rng.gauss(0, 1), rng.gauss(0, 1), 0)) * 0.0004
        card_from([0], [s], mesh, 7, rng, 0.006, 0.008)
    for t in st.get("ties", ()):
        if t.get("band"):
            t["band"](mesh, t)
    print("hair", style, "strands", len(strands), "cards", cards, "verts", len(mesh.v))
    return mesh


# ---- the styles ----------------------------------------------------------------------------------

def ang(p):
    return math.atan2(abs(p.x), -(p.y - CY))  # 0 at the face, pi at the back


def flat(low_front, low_back):
    """Hair cut level: z of the cut by angle round the head, front to back."""
    def cut(p, p0, s):
        a = ang(p0) / math.pi
        z = EY + low_front + (low_back - low_front) * a + (s.layer - 0.5) * 0.012
        return p.z < z
    return cut


def lens(front, back, jitter=0.06):
    return lambda p, rng: (front + (back - front) * ang(p) / math.pi) * (1 + rng.uniform(-jitter, jitter))


def behind(k):
    """Long hair on the sides goes behind the shoulders, the face-framing front stays in front."""
    def b(p, p0):
        a = ang(p0)
        if a < 1.25:
            return Vector((0, -0.25 * k, 0))
        return Vector((0, 0.6 * k, 0))
    return b


def elastic(mesh, t):
    d = t["dir"].normalized()
    mesh.band(t["at"] + d * t["r"] * 0.3, d, t["r"] * 1.05, t["r"] * 0.22)


def braid_band(mesh, t):
    if "end" in t:
        e = t["end"]
        d = (bez(t["path"], 1) - bez(t["path"], 0.95)).normalized()
        mesh.band(e, d, t["w"] * 0.32, t["w"] * 0.09)


BANGS = {"half": 0.05, "len": 0.075}
nape = on_head(math.pi, EY - 0.04, 0.012)


def side(sx):
    return lambda p: (p.x * sx) > 0


def tie_back(at, dir_, r, then=tail_from, **kw):
    return dict(at=Vector(at), dir=Vector(dir_), r=r, then=then, take=kw.pop("take", lambda p: True), band=kw.pop("band", elastic), **kw)


FACE = lambda p: 0.75 < ang(p) < 1.55 and p.z < EY + 0.085   # the locks at the temples that frame the face
TOPSECT = lambda p: p.z > EY + 0.075 and not FACE(p)


def ponytail_tie(at, d, r=0.017, splay=0.25, take=lambda p: not FACE(p)):
    return dict(at=Vector(at), dir=Vector(d), r=r, then=tail_from, take=take, band=elastic, splay=splay)


def braid_tie(at, path, w, take):
    return dict(at=Vector(at), r=0.014, then=braid_from, take=take, band=braid_band, w=w, path=[Vector(x) for x in path])


def bun_tie(at, R, take, squash=1.0):
    at = Vector(at)
    return dict(at=at, r=R * 0.55, then=bun_from, take=take, band=None, center=at + (at - CENTER).normalized() * R * 0.7, R=R, squash=squash)


BACK_TIE = on_head(math.pi, EY + 0.075, 0.03)
GSTYLES = {
    "longstraight": dict(length=lens(0.42, 0.52), bangs=BANGS, bias=behind(1.0)),
    "longwavy": dict(length=lens(0.36, 0.45), bangs=BANGS, bias=behind(1.0), wave=0.011, clump=0.65),
    "bob": dict(length=lens(0.3, 0.3, 0.02), bangs=BANGS, cut=flat(-0.095, -0.115), ends=-0.012, bias=behind(0.4)),
    "pixie": dict(length=lens(0.055, 0.035, 0.25), bangs={"half": 0.06, "len": 0.065}, sweep=0.03, stiff=0.93, lift=0.25, clump=0.7, fly=0.04),
    "shaggy": dict(length=lens(0.16, 0.2, 0.35), bangs=BANGS, ends=0.018, wave=0.005, bias=behind(0.4), clump=0.7, fly=0.04),
    "halfup": dict(length=lens(0.34, 0.4), bangs=BANGS, bias=behind(1.0), ties=[
        ponytail_tie(on_head(math.pi, EY + 0.07, 0.04), (0, 0.5, -0.85), 0.014, take=TOPSECT)]),
    "ponytail": dict(length=lens(0.3, 0.42), bangs=BANGS, ties=[ponytail_tie(BACK_TIE, (0.03, 0.6, -0.8), 0.022)]),
    "highpony": dict(length=lens(0.32, 0.38), bangs=BANGS, ties=[ponytail_tie((0, CY + 0.05, TOP + 0.02), (0.04, 0.5, 0.25), 0.022, 0.2)]),
    "braid": dict(length=lens(0.42, 0.5), bangs=BANGS, ties=[braid_tie(nape + Vector((0.035, 0.01, -0.01)),
        [nape + Vector((0.035, 0.01, -0.01)), (HW + 0.05, CY + 0.02, EY - 0.1), (0.1, FY + 0.0, EY - 0.22), (0.085, FY - 0.03, EY - 0.38)], 0.042, lambda p: True)]),
    "twinbraids": dict(length=lens(0.4, 0.46), bangs=BANGS, ties=[braid_tie(on_head(sx * 2.2, EY - 0.035),
        [on_head(sx * 2.2, EY - 0.035), (sx * (HW + 0.055), CY - 0.01, EY - 0.13), (sx * 0.1, FY - 0.035, EY - 0.34)], 0.033, side(sx)) for sx in (-1, 1)]),
    "twintails": dict(length=lens(0.34, 0.4), bangs=BANGS, ties=[ponytail_tie(on_head(sx * 1.55, EY + 0.085, 0.022), (sx * 0.7, 0.2, -0.7), 0.016, 0.3,
        (lambda sx_: lambda p: p.x * sx_ > 0 and not FACE(p))(sx)) for sx in (-1, 1)]),
    "spacebuns": dict(length=lens(0.34, 0.4), bangs=BANGS, bias=behind(1.0), ties=[bun_tie((sx * HW * 0.72, CY + 0.0, TOP + 0.0), 0.042,
        (lambda sx_: lambda p: TOPSECT(p) and p.x * sx_ > 0)(sx), 0.9) for sx in (-1, 1)]),
    "messybun": dict(length=lens(0.3, 0.38), bangs=BANGS, fly=0.06, clump=0.7, ties=[bun_tie(on_head(math.pi, EY + 0.09, 0.03), 0.05, lambda p: not FACE(p))]),
}
