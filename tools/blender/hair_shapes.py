# Run inside patient_mh.py for --player, after garments.py: the 2D wardrobe's hair styles (long wispy
# bangs and face-framing locks, then a back that names the style), body proportions taken from the 2D
# base figure, and the shape keys the customization screen drives.
import random

random.seed(3)
EY = sum(v.co.z for v in eyes) / len(eyes)
FY = min(v.co.y for v in body.data.vertices if abs(v.co.z - EY - 0.04) < 0.01)
head_pts = [v.co for v in body.data.vertices if EY + 0.02 < v.co.z < EY + 0.06]
HW = max(abs(v.co.x) for v in body.data.vertices if abs(v.co.z - EY - 0.072) < 0.006)
BY = max(p.y for p in head_pts)
TOP = max(v.co.z for v in body.data.vertices)
CY = (FY + BY) / 2
RY = (BY - FY) / 2

def strand_material(name, mask):
    """Strand texture times the hair color (the game sets the color); cut out where strands end."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = False
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.62
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(ROOT, "tools", "blender", "hair_cards.png"), check_existing=True)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    mix.inputs[7].default_value = (0.018, 0.012, 0.01, 1)
    nt.links.new(tex.outputs["Color"], mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    rt = nt.nodes.new("ShaderNodeTexImage")  # per-strand roughness (G), for the exporter's metallic-roughness map
    rt.image = bpy.data.images.load(os.path.join(ROOT, "tools", "blender", "hair_cards_mr.png"), check_existing=True)
    rt.image.colorspace_settings.name = "Non-Color"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(rt.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    if mask:
        cut_ = nt.nodes.new("ShaderNodeMath")
        cut_.operation = "ROUND"  # the exporter reads this as an alpha mask at 0.5
        nt.links.new(tex.outputs["Alpha"], cut_.inputs[0])
        nt.links.new(cut_.outputs[0], bsdf.inputs["Alpha"])
    return m


hair_mat = strand_material("MH_Hair", True)
under_mat = strand_material("MH_HairUnder", False)
tie_mat = bpy.data.materials.new("MH_Tie")  # an elastic: not "MH_Hair...", so the hair color leaves it alone
tie_mat.use_nodes = True
tie_mat.use_backface_culling = False
tie_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.012, 0.012, 0.014, 1)
tie_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.45


def bez(p, t):
    q = [Vector(x) for x in p]
    while len(q) > 1:
        q = [a.lerp(b, t) for a, b in zip(q, q[1:])]
    return q[0]


class Strands:
    def __init__(self):
        self.v, self.f, self.uv, self.solid = [], [], [], []  # faces, per-face corner uvs, material (0 strands, 1 opaque, 2 tie)

    def quad(self, ids, uvs, solid=False):
        self.f.append(ids)
        self.uv.append(uvs)
        self.solid.append(solid)

    def card(self, pts, w, seg, u0, du, tip):
        """One curved ribbon of strands, arched across so it catches light and reads as volume."""
        base = len(self.v)
        N = 3
        for i in range(seg + 1):
            t = i / seg
            p = bez(pts, t)
            d = (bez(pts, min(1, t + 0.02)) - bez(pts, max(0, t - 0.02))).normalized()
            out = p - Vector((0, CY, min(p.z, EY + 0.02)))
            out = (out - d * out.dot(d)).normalized()
            side = d.cross(out).normalized()
            k = (1 - (1 - tip) * t ** 2.2) * (0.5 + 0.5 * min(1, t * 5))
            for n in range(N + 1):
                a = n / N - 0.5
                self.v.append(p + side * a * 2 * w * k + out * (0.25 - a * a) * w * 0.9 * k)
        for i in range(seg):
            for n in range(N):
                a = base + i * (N + 1) + n
                u = lambda nn: u0 + du * nn / N
                v0, v1 = 1 - i / seg, 1 - (i + 1) / seg
                self.quad((a, a + 1, a + N + 2, a + N + 1), [(u(n), v0), (u(n + 1), v0), (u(n + 1), v1), (u(n), v1)])

    def lock(self, pts, w, th=None, seg=8, tip=0.25):
        """A lock is a few ribbons at slightly different lengths, curves and depths."""
        pts = [Vector(p) for p in pts]
        for c in range(3):
            j = [Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))) * w * 0.55 for _ in pts]
            j[0] *= 0.2
            q = [p + o for p, o in zip(pts, j)]
            q[-1] = pts[-2].lerp(q[-1], random.uniform(0.82, 1.08))
            u0 = random.uniform(0, 0.55)
            self.card(q, w * random.uniform(0.65, 1.05), seg, u0, random.uniform(0.3, 0.45), tip)

    def knot(self, c, axis, half, r):
        """A solid spindle along axis: one strand bundle of a plait."""
        base = len(self.v)
        side = axis.orthogonal().normalized()
        other = axis.cross(side)
        M, N = 6, 10
        for j in range(M + 1):
            a = j / M * math.pi
            for n in range(N):
                b = n / N * 2 * math.pi
                self.v.append(c + axis * math.cos(a) * half + (side * math.cos(b) + other * math.sin(b)) * math.sin(a) * r)
        for j in range(M):
            for n in range(N):
                a, b = base + j * N + n, base + j * N + (n + 1) % N
                u, v0, v1 = n / N * 0.9, 0.9 - j / M * 0.4, 0.9 - (j + 1) / M * 0.4
                self.quad((a, a + N, b + N, b), [(u, v0), (u, v1), (u + 0.09, v1), (u + 0.09, v0)], True)

    def band(self, c, axis, R, r):
        """An elastic: a ring of radius R and thickness 2r round axis."""
        base = len(self.v)
        side = axis.orthogonal().normalized()
        other = axis.cross(side)
        M, N = 16, 6
        for j in range(M):
            a = j / M * 2 * math.pi
            out = side * math.cos(a) + other * math.sin(a)
            for n in range(N):
                b = n / N * 2 * math.pi
                self.v.append(c + out * (R + r * math.cos(b)) + axis * r * math.sin(b))
        for j in range(M):
            for n in range(N):
                a0, a1 = base + j * N + n, base + (j + 1) % M * N + n
                b0, b1 = base + j * N + (n + 1) % N, base + (j + 1) % M * N + (n + 1) % N
                self.quad((a0, a1, b1, b0), [(0, 0), (1, 0), (1, 1), (0, 1)], 2)

    def ball(self, c, r, squash=1.0):
        base = len(self.v)
        M, N = 8, 12
        for j in range(M + 1):
            a = j / M * math.pi
            for n in range(N):
                b = n / N * 2 * math.pi
                self.v.append(Vector(c) + Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a) * squash)) * r)
        for j in range(M):
            for n in range(N):
                a, b = base + j * N + n, base + j * N + (n + 1) % N
                u, v0, v1 = n / N, 1 - j / M * 0.7, 1 - (j + 1) / M * 0.7
                self.quad((a, a + N, b + N, b), [(u, v0), (u, v1), (u + 1 / N, v1), (u + 1 / N, v0)], True)


def on_head(a, z, lift=0.012):
    """A point just outside the skull, `a` radians round from the face, at height z."""
    k = math.sqrt(max(0.05, 1 - (max(0, z - EY) / (TOP - EY + 0.004)) ** 2))
    return Vector((math.sin(a) * (HW + lift) * k, CY - math.cos(a) * (RY + lift) * k, z))


CROWN = Vector((0.005, CY, TOP + 0.014))
BACK = max(v.co.y for v in body.data.vertices if EY - 0.45 < v.co.z < EY - 0.14 and abs(v.co.x) < 0.11)


HAIRLINE = ((0.0, 0.068), (0.6, 0.062), (1.0, 0.042), (1.35, 0.03), (1.65, 0.022), (1.95, -0.02), (2.3, -0.048), (3.1416, -0.056))


def hairline(p):
    """Height above (positive) or below the hairline, by the angle round the head from the face."""
    a = math.atan2(abs(p.x), -(p.y - CY))
    for (a0, z0), (a1, z1) in zip(HAIRLINE, HAIRLINE[1:]):
        if a <= a1:
            return p.z - (EY + z0 + (z1 - z0) * (a - a0) / (a1 - a0))
    return p.z - (EY + HAIRLINE[-1][1])


def cap(s):
    """The skull's own surface, lifted a little and cut along the hairline, so no scalp shows."""
    me_ = body.data
    nrm_ = [v.normal for v in me_.vertices]
    head = [abs(v.co.x) < HW + 0.03 and v.co.z > EY - 0.08 for v in me_.vertices]
    m = [hairline(v.co) if h else -1 for v, h in zip(me_.vertices, head)]
    index = {}

    def point(key, p):
        if key not in index:
            index[key] = len(s.v)
            s.v.append(p)
        return index[key]

    def uv(i):
        p = s.v[i]
        return (math.atan2(p.x, -(p.y - CY)) / math.pi * 1.2 % 1.0, min(0.98, 0.55 + 0.4 * (p.z - EY) / (TOP - EY)))

    for f in me_.polygons:
        vs = list(f.vertices)
        if max(m[i] for i in vs) <= 0:
            continue
        poly = []
        for a, b in zip(vs, vs[1:] + vs[:1]):
            if m[a] > 0:
                poly.append(point(a, me_.vertices[a].co + nrm_[a] * 0.005))
            if (m[a] > 0) != (m[b] > 0):
                t = m[a] / (m[a] - m[b])
                n = nrm_[a].lerp(nrm_[b], t).normalized()
                poly.append(point((min(a, b), max(a, b)), me_.vertices[a].co.lerp(me_.vertices[b].co, t) + n * 0.004))
        if len(poly) >= 3:
            s.quad(tuple(poly), [uv(i) for i in poly], True)


def common(s, face=(-0.17, -0.11), flip=0.0, wave=0.0, sweep=0.0):
    """Skull cover, bangs and the locks beside the face. face: how far below the eyes those locks end
    (none for a cropped cut); flip: their ends turn out (+) or under (-); sweep: bangs lean aside."""
    cap(s)
    for i in range(30):
        a = i / 30 * 2 * math.pi
        front = math.cos(a) > 0.45
        end = EY + (0.078 if front else 0.0 if math.cos(a) > -0.2 else -0.045)
        s.lock([CROWN, on_head(a, TOP - 0.012, 0.022), on_head(a, (TOP + end) / 2, 0.018), on_head(a, end, 0.008)], 0.026, 0.006)
    # a side part, the front combed across above the forehead to each temple: no bangs
    for side in (-1, 1):
        for k in range(5):
            s.lock([on_head(0.35, TOP - 0.01 - 0.006 * k, 0.016), on_head(side * 0.3, EY + 0.1 + 0.005 * k, 0.014),
                    on_head(side * 1.0, EY + 0.078 - 0.006 * k, 0.014), on_head(side * 1.55, EY + 0.045 - 0.012 * k, 0.008)],
                   0.022, 0.006)
    for side in (-1, 1):
        for n, low in enumerate(face):
            off, w = (0.0, 0.015) if n == 0 else (0.012, 0.011)
            s.lock([(side * HW * 0.7, CY - RY * 0.6, TOP - 0.02), (side * (HW + 0.02), FY + 0.02, EY + 0.02),
                    (side * (HW - 0.004 + off + wave * (1 if n else -1)), FY + 0.012, EY + max(low + 0.05, low * 0.4)),
                    (side * (HW - 0.02 + off + flip - wave * (1 if n else -1)), FY + 0.022, EY + low)], w, 0.005, seg=12 if wave else 8)


def back(s, low, flare=0.0, wave=0.0, n=17, w=0.024, flip=0.0):
    for i in range(n):
        a = math.pi * (0.5 + i / (n - 1))  # ear to ear round the back
        z = EY + low + random.uniform(-0.015, 0.02)
        end = on_head(a, EY - 0.03, 0.02 + flare)
        x = end.x * (0.9 if low < -0.2 else 0.85) + random.uniform(-1, 1) * wave
        y = max(end.y, BACK + 0.028) if low < -0.15 else end.y
        if flip:  # the ends turn out or under
            k = 1 + flip / max(0.03, math.hypot(x, y - CY))
            x, y = x * k, CY + (y - CY) * k
        s.lock([CROWN, on_head(a, EY + 0.075, 0.028), on_head(a, EY - 0.005, 0.03 + flare),
                (x + wave * math.sin(i * 2), y + wave, (EY - 0.03 + z) / 2 if low > -0.15 else EY - 0.13), (x, y - (0.02 if low > -0.15 else 0), z)], w, 0.008, seg=8 if low > -0.2 else 11)


def tail(s, root, to, spread, n=9, w=0.016):
    for i in range(n):
        j = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-0.5, 0.5))) * spread
        r, t = Vector(root), Vector(to)
        mid = r.lerp(t, 0.35) + Vector((r.x * 0.25, 0.07, 0.035))
        s.lock([r, mid + j, r.lerp(t, 0.75) + j * 1.5, t + j * 1.2], w, 0.007, seg=11)


def gather(s, at, to, r):
    """Where a tail is tied: the hair drawn into a short bundle with an elastic round it (it was a ball)."""
    at, to = Vector(at), Vector(to)
    d = (at.lerp(to, 0.35) + Vector((at.x * 0.25, 0.07, 0.035)) - at).normalized()  # as tail() leaves
    s.knot(at + d * r * 0.2, d, r * 1.0, r * 0.72)
    s.band(at + d * r * 0.75, d, r * 0.6, r * 0.17)


def bun(s, c, r, squash=1.0):
    """Hair wound round on itself over a solid core (it was a plain ball)."""
    c = Vector(c)
    s.ball(c, r * 0.86, squash)
    for k in range(7):
        a0, tilt = k / 7 * 2 * math.pi, random.uniform(-0.45, 0.45)
        pts = []
        for i in range(6):
            t = i / 5
            a, z = a0 + t * 2.6, math.sin(tilt + (t - 0.5) * 1.3) * 0.8
            q = math.sqrt(max(0.0, 1 - z * z))
            pts.append(c + Vector((math.cos(a) * q, math.sin(a) * q, z * squash)) * r * 1.07)
        s.card(pts, r * 0.5, 12, random.uniform(0, 0.55), 0.4, 0.55)


def braid(s, pts, w):
    N = 22
    for i in range(N):
        t = i / (N - 1)
        p, q = bez(pts, t), bez(pts, min(1, t + 0.05))
        d = (q - bez(pts, max(0, t - 0.05))).normalized()
        across = d.cross(Vector((0, -1, 0))).normalized()
        k = w * (1 - 0.45 * t)
        side = 1 if i % 2 else -1
        axis = (d * 0.75 + across * side * 0.66).normalized()
        s.knot(p + across * side * k * 0.24, axis, k * 1.1, k * 0.44)
    end = bez(pts, 1)
    s.band(end, (end - bez(pts, 0.95)).normalized(), w * 0.3, w * 0.08)
    for dx in (-0.012, 0, 0.012):
        s.lock([end, end + Vector((dx, -0.004, -0.045)), end + Vector((dx * 2.4, -0.006, -0.09))], w * 0.3, 0.004, seg=5)


nape = on_head(math.pi, EY - 0.04, 0.012)
sides = {sx: on_head(sx * 1.9, EY + 0.05, 0.012) for sx in (-1, 1)}
LONG, CHIN, NONE = (-0.17, -0.11), (-0.085, -0.06), (-0.015,)


def twin_tail(s, sx):
    tie = on_head(sx * 1.55, EY + 0.085, 0.022)
    gather(s, tie, (sx * (HW + 0.11), CY + 0.02, EY - 0.33), 0.024)
    tail(s, tie, (sx * (HW + 0.11), CY + 0.02, EY - 0.33), 0.028, 14, 0.017)


STYLES = {
    "bob": lambda s: (common(s, CHIN, flip=-0.02), back(s, -0.11, 0.018, n=21, flip=-0.018)),
    "pixie": lambda s: (common(s, NONE, sweep=0.03), back(s, -0.03, 0.0, w=0.022)),
    "shaggy": lambda s: (common(s, CHIN, flip=0.028), back(s, -0.09, 0.022, wave=0.014, n=21, w=0.016, flip=0.028)),
    "longstraight": lambda s: (common(s, (-0.34, -0.27)), back(s, -0.45, n=23)),
    "longwavy": lambda s: (common(s, (-0.27, -0.2), wave=0.022), back(s, -0.4, 0.022, wave=0.032, n=23)),
    "halfup": lambda s: (common(s, (-0.24, -0.13)), back(s, -0.36), gather(s, on_head(math.pi, EY + 0.07, 0.04), (0, BY + 0.05, EY - 0.16), 0.02),
                         tail(s, on_head(math.pi, EY + 0.07, 0.04), (0, BY + 0.05, EY - 0.16), 0.012, 6)),
    "ponytail": lambda s: (common(s, LONG), back(s, -0.03), gather(s, on_head(math.pi, EY + 0.075, 0.03), (0.04, BACK + 0.05, EY - 0.34), 0.028),
                           tail(s, on_head(math.pi, EY + 0.075, 0.03), (0.04, BACK + 0.05, EY - 0.34), 0.026, 14, 0.018)),
    "highpony": lambda s: (common(s, (-0.11,)), back(s, -0.025), gather(s, Vector((0, CY + 0.05, TOP + 0.035)), (0.07, BACK + 0.06, EY - 0.3), 0.03),
                           tail(s, Vector((0, CY + 0.05, TOP + 0.035)), (0.07, BACK + 0.06, EY - 0.3), 0.034, 18, 0.019)),
    "braid": lambda s: (common(s, LONG), back(s, -0.04),
                        braid(s, [nape, (HW + 0.06, CY + 0.02, EY - 0.1), (0.11, FY - 0.0, EY - 0.22), (0.09, FY - 0.04, EY - 0.38)], 0.042)),
    "twinbraids": lambda s: (common(s, (-0.09,)), back(s, -0.04),
                             [braid(s, [on_head(sx * 2.2, EY - 0.035), (sx * (HW + 0.055), CY - 0.01, EY - 0.13), (sx * 0.1, FY - 0.035, EY - 0.34)], 0.033) for sx in (-1, 1)]),
    "twintails": lambda s: (common(s, (-0.11,)), back(s, -0.03), [twin_tail(s, sx) for sx in (-1, 1)]),
    "spacebuns": lambda s: (common(s, (-0.22, -0.13)), back(s, -0.34),
                            [(bun(s, (sx * HW * 0.76, CY + 0.01, TOP + 0.028), 0.05, 0.9),
                              braid(s, [(sx * HW * 0.4, CY - 0.035, TOP + 0.028), (sx * HW * 0.76, CY - 0.055, TOP + 0.05), (sx * HW * 1.15, CY - 0.02, TOP + 0.02)], 0.018)) for sx in (-1, 1)]),
    "messybun": lambda s: (common(s, (-0.12, -0.05), flip=0.02), back(s, -0.035), bun(s, on_head(math.pi, EY + 0.09, 0.05), 0.058),
                           tail(s, on_head(math.pi, EY + 0.09, 0.07), (0.05, BY + 0.08, EY + 0.02), 0.048, 12, 0.009)),
}
exec(open(os.path.join(ROOT, "tools", "blender", "hair_groom.py")).read())
ONLY_HAIR = [x for x in os.environ.get("HAIR_ONLY", "").split(",") if x]
for style, make in STYLES.items():
    if ONLY_HAIR and style not in ONLY_HAIR:
        continue
    random.seed(sum(map(ord, style)))
    if style in GSTYLES:
        s = groom(style, GSTYLES[style])
    else:
        s = Strands()
        make(s)
    # Nothing hangs over the face: a card in front of it, between the hairline and the chin, is drawn aside,
    # all of it to the side its root is on, so none is stretched across.
    card = list(range(len(s.v)))

    def of(i):
        while card[i] != i:
            card[i] = card[card[i]]
            i = card[i]
        return i

    for f in s.f:
        for i in f[1:]:
            card[of(i)] = of(f[0])
    root = {}
    for i, p in enumerate(s.v):
        if of(i) not in root or p[2] > s.v[root[of(i)]][2]:
            root[of(i)] = i
    for i, p in enumerate(s.v):
        down = min(1.0, max(0.0, (EY + 0.075 - p[2]) / 0.035)) * min(1.0, max(0.0, (p[2] - (EY - 0.19)) / 0.05))
        half = (HW * 0.98) * down
        side = 1.0 if s.v[root[of(i)]][0] >= 0.012 else -1.0  # the side of the part it grows from
        if down > 0 and p[1] < CY - RY * 0.25 and p[0] * side < half:
            x = side * (half + abs(p[0]) * 0.12)
            s.v[i] = Vector((p[0] + (x - p[0]) * min(1.0, down * 2), p[1] + 0.012 * down, p[2]))
    g = bpy.data.meshes.new(f"H_{style}")
    g.from_pydata(s.v, [], s.f)
    layer = g.uv_layers.new()
    g.materials.append(hair_mat)
    g.materials.append(under_mat)
    g.materials.append(tie_mat)
    for poly, uvs, solid in zip(g.polygons, s.uv, s.solid):
        poly.use_smooth = True
        poly.material_index = int(solid)
        for li, uv in zip(poly.loop_indices, uvs):
            layer.data[li].uv = uv
    if getattr(s, "hang", None):  # second uv: (how free to swing, 0); the game's hair spring reads it
        sw = g.uv_layers.new(name="hang")
        for poly in g.polygons:
            for li in poly.loop_indices:
                sw.data[li].uv = (s.hang[g.loops[li].vertex_index], 0.0)
        g.uv_layers.active_index = 0
    if getattr(s, "nrm", None):  # cards shade as the hair's outer surface, not as flat ribbons
        g.normals_split_custom_set_from_vertices([tuple(n) for n in s.nrm])
    ob = bpy.data.objects.new(f"H_{style}", g)
    scene.collection.objects.link(ob)
    ob.vertex_groups.new(name="Head").add(list(range(len(s.v))), 1, "REPLACE")
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig
print("hair styles", len(STYLES))

# --- proportions and shape keys: one displacement field applied to skin and cloth alike, so cloth
# keeps covering whatever the body does ---
seg = {}
chain = {"Thigh": "Shin", "Shin": "Foot", "UpperArm": "LowerArm", "LowerArm": "Hand"}
for limb, nxt in chain.items():
    for S in "LR":
        seg[f"{limb}_{S}"] = (arm_data.bones[f"{limb}_{S}"].head_local.copy(), arm_data.bones[f"{nxt}_{S}"].head_local.copy())
WAISTY = joint["Hips"].y
NECK = joint["Head"].copy()


def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def field(p, w, key):
    """How far key at strength 1 moves a point with bone weights w."""
    d = Vector()
    torso = w.get("Hips", 0) + w.get("Spine", 0) + w.get("Chest", 0)
    legs = w.get("Thigh_L", 0) + w.get("Thigh_R", 0)
    arms = sum(v for k, v in w.items() if k.startswith(("UpperArm", "LowerArm", "Hand")))
    z = p.z / H
    radial = Vector((p.x, p.y - WAISTY, 0))
    if key == "waist":
        d += radial * 0.13 * math.exp(-((z - 0.63) / 0.055) ** 2) * min(1, torso)
    elif key == "hips":
        d += radial * 0.12 * math.exp(-((z - 0.50) / 0.065) ** 2) * min(1, torso + legs)
    elif key == "chest":
        front = smooth(0.0, 0.05, WAISTY - p.y)
        d += Vector((p.x * 0.05, -0.018, 0)) * math.exp(-((z - 0.72) / 0.032) ** 2) * front * min(1, torso)
    elif key == "shoulders":
        d.x += math.copysign(0.018, p.x) * smooth(0.70, 0.79, z) * smooth(0.02, 0.13, abs(p.x)) * min(1, torso + arms)
    elif key == "build":
        d += radial * 0.11 * min(1, torso) * smooth(0.45, 0.5, z) * (1 - smooth(0.78, 0.83, z))
        for bone, k in w.items():
            if bone in seg:
                a, b = seg[bone]
                t = min(1, max(0, (p - a).dot(b - a) / (b - a).length_squared))
                d += (p - a.lerp(b, t)) * k * 0.15
    elif key == "head":
        d += (p - NECK) * w.get("Head", 0)
    return d


# The 2D base figure: slimmer limbs, narrower waist and shoulders, a little more head than life.
BASE_SHAPE = {"m": {"build": -0.25, "head": 0.04}, "f": {"build": -0.6, "waist": -0.9, "hips": 0.15, "chest": 0.2, "shoulders": -0.45}}[SEX]
KEYS = ("build", "waist", "hips", "chest", "shoulders")


if SEX == "f":
    brows = bpy.data.objects["brows"].data.vertices
    mid_z = sum(v.co.z for v in brows) / len(brows)
    for v in brows:
        v.co.z = mid_z + 0.003 + (v.co.z - mid_z) * 0.55
# Skirts hang free of the legs, but must grow and shrink with the body under them: they borrow the
# shape weights of the nearest skin.
skirts = {f"G_{n}_{i}" for n, o in SPEC.items() for i, part in enumerate(o["parts"]) if part["kind"] == "skirt"}
legs_ = [i for i in range(len(co)) if ARM[i] is None]  # never the hands that hang beside a skirt
hips_kd = KDTree(len(legs_))
for i in legs_:
    hips_kd.insert(co[i], i)
hips_kd.balance()
for ob in [o for o in scene.collection.objects if o.type == "MESH"]:
    names_ = [g.name for g in ob.vertex_groups]
    weights = [{names_[g.group]: g.weight for g in v.groups} for v in ob.data.vertices]
    if ob.name in skirts:
        weights = [wt[hips_kd.find(v.co)[1]] for v in ob.data.vertices]
    for v, w in zip(ob.data.vertices, weights):
        p = v.co.copy()
        v.co = p + sum((field(p, w, k) * s for k, s in BASE_SHAPE.items()), Vector())
    if not any(field(v.co, w, k).length > 1e-4 for v, w in zip(ob.data.vertices, weights) for k in KEYS):
        continue
    ob.shape_key_add(name="Basis", from_mix=False)
    for k in KEYS:
        sk = ob.shape_key_add(name=k, from_mix=False)
        sk.value = 0
        for v, w in zip(ob.data.vertices, weights):
            sk.data[v.index].co = v.co + field(v.co, w, k)
print("shape keys on", len([o for o in scene.collection.objects if o.type == "MESH"]))
