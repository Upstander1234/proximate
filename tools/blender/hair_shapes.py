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
    bsdf.inputs["Roughness"].default_value = 0.48
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(ROOT, "tools", "blender", "hair_strands.png"), check_existing=True)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    mix.inputs[7].default_value = (0.018, 0.012, 0.01, 1)
    nt.links.new(tex.outputs["Color"], mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    if mask:
        cut_ = nt.nodes.new("ShaderNodeMath")
        cut_.operation = "GREATER_THAN"
        cut_.inputs[1].default_value = 0.35
        nt.links.new(tex.outputs["Alpha"], cut_.inputs[0])
        nt.links.new(cut_.outputs[0], bsdf.inputs["Alpha"])
    return m


hair_mat = strand_material("MH_Hair", True)
under_mat = strand_material("MH_HairUnder", False)


def bez(p, t):
    q = [Vector(x) for x in p]
    while len(q) > 1:
        q = [a.lerp(b, t) for a, b in zip(q, q[1:])]
    return q[0]


class Strands:
    def __init__(self):
        self.v, self.f, self.uv, self.solid = [], [], [], []  # faces, per-face corner uvs, opaque flag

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


def cap(s):
    """The skull's own surface, lifted a little, so no scalp shows between the locks."""
    me_ = body.data
    nrm_ = [v.normal for v in me_.vertices]
    def scalp(i):
        p = me_.vertices[i].co
        if p.z < EY - 0.045 or abs(p.x) > HW + 0.004 and p.z < EY + 0.03:  # not the ears
            return False
        if p.y > CY + 0.02:
            return True
        if abs(p.x) > HW * 0.72 and p.y > FY + 0.035:  # temples
            return p.z > EY + 0.02
        return p.z > (EY + 0.062 + 0.01 * (p.x / HW) ** 2 if p.y < CY - 0.045 else EY + 0.035)
    faces = [list(f.vertices) for f in me_.polygons if all(scalp(i) for i in f.vertices)]
    base = {}
    for f in faces:
        for i in f:
            if i not in base:
                base[i] = len(s.v)
                s.v.append(me_.vertices[i].co + nrm_[i] * 0.005)
    for f in faces:
        uvs = []
        for i in f:
            p = me_.vertices[i].co
            uvs.append((math.atan2(p.x, -(p.y - CY)) / math.pi * 1.2 + 0.5, 0.45 + 0.5 * (p.z - EY) / (TOP - EY)))
        s.quad(tuple(base[i] for i in f), uvs, True)


def common(s):
    cap(s)
    # the covering of the skull: overlapping locks from the crown, short at the face
    for i in range(30):
        a = i / 30 * 2 * math.pi
        front = math.cos(a) > 0.45
        end = EY + (0.075 if front else 0.0 if math.cos(a) > -0.2 else -0.045)
        s.lock([CROWN, on_head(a, TOP - 0.012, 0.022), on_head(a, (TOP + end) / 2, 0.018), on_head(a, end, 0.008)], 0.026, 0.006)
    # bangs: wispy, to the brows, longest between the eyes
    for x, drop, w in ((-0.9, 0.012, 0.012), (-0.62, 0.046, 0.009), (-0.36, 0.05, 0.01), (-0.12, 0.032, 0.006), (0.06, 0.022, 0.005),
                       (0.24, 0.048, 0.009), (0.5, 0.052, 0.01), (0.74, 0.04, 0.009), (0.93, 0.015, 0.011)):
        tipx = x * HW * 0.82 + random.uniform(-0.008, 0.008)
        for dx, lift, k in ((0, 0.0, 1.0), (0.014, 0.016, 0.8)):  # a second, shorter layer fills between
            s.lock([(x * HW * 0.25 + dx, CY - RY * 0.55, TOP + 0.012), (x * HW * 0.8 + dx, FY - 0.024, EY + 0.1),
                    (tipx + dx, FY - 0.016 + abs(x) * 0.012, EY + drop + lift)], w * k * 1.35, 0.004)
    # locks framing the face, to the collarbone
    for side in (-1, 1):
        for off, low, w in ((0.0, -0.17, 0.014), (0.012, -0.11, 0.01)):
            s.lock([(side * HW * 0.7, CY - RY * 0.6, TOP - 0.02), (side * (HW + 0.02), FY + 0.02, EY + 0.02),
                    (side * (HW - 0.004 + off), FY + 0.012, EY - 0.06), (side * (HW - 0.02 + off), FY + 0.022, EY + low)], w, 0.005)


def back(s, low, flare=0.0, wave=0.0, n=17, w=0.024):
    for i in range(n):
        a = math.pi * (0.5 + i / (n - 1))  # ear to ear round the back
        z = EY + low + random.uniform(-0.015, 0.02)
        end = on_head(a, EY - 0.03, 0.02 + flare)
        x = end.x * (0.9 if low < -0.2 else 0.85) + random.uniform(-1, 1) * wave
        y = max(end.y, CY + 0.03) if low < -0.15 else end.y
        s.lock([CROWN, on_head(a, EY + 0.075, 0.028), on_head(a, EY - 0.005, 0.03 + flare),
                (x + wave * math.sin(i * 2), y + wave, (EY - 0.03 + z) / 2), (x, y - (0.02 if low > -0.15 else 0), z)], w, 0.008)


def tail(s, root, to, spread, n=9, w=0.016):
    for i in range(n):
        j = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-0.5, 0.5))) * spread
        r, t = Vector(root), Vector(to)
        mid = r.lerp(t, 0.35) + Vector((r.x * 0.25, 0.07, 0.035))
        s.lock([r, mid + j, r.lerp(t, 0.75) + j * 1.5, t + j * 1.2], w, 0.007, seg=11)


def braid(s, pts, w):
    N = 13
    for i in range(N):
        t = i / (N - 1)
        p, q = bez(pts, t), bez(pts, min(1, t + 0.09))
        k = 1 - 0.45 * t
        for side in (-1, 1):
            off = Vector((side * w * 0.55 * k, 0, 0))
            s.lock([p + off, p.lerp(q, 0.5) - off * 0.2, q - off * 0.6], w * 0.62 * k, w * 0.5 * k, seg=5, tip=0.3)
    end = bez(pts, 1)
    for dx in (-0.01, 0, 0.01):
        s.lock([end, end + Vector((dx, -0.005, -0.045)), end + Vector((dx * 2.2, -0.008, -0.085))], w * 0.4, 0.004, seg=5)


nape = on_head(math.pi, EY - 0.04, 0.012)
sides = {sx: on_head(sx * 1.9, EY + 0.05, 0.012) for sx in (-1, 1)}
STYLES = {
    "bob": lambda s: back(s, -0.115, 0.012),
    "pixie": lambda s: back(s, -0.035, 0.004, w=0.022),
    "shaggy": lambda s: back(s, -0.1, 0.026, wave=0.016, w=0.018),
    "longstraight": lambda s: back(s, -0.42),
    "longwavy": lambda s: back(s, -0.38, 0.015, wave=0.028),
    "halfup": lambda s: (back(s, -0.36), s.ball(on_head(math.pi, EY + 0.07, 0.03), 0.032, 0.8)),
    "ponytail": lambda s: (back(s, -0.03), s.ball(on_head(math.pi, EY + 0.075, 0.02), 0.028),
                           tail(s, on_head(math.pi, EY + 0.075, 0.03), (0.02, BY + 0.05, EY - 0.3), 0.022)),
    "highpony": lambda s: (back(s, -0.03), s.ball(on_head(math.pi, TOP - 0.02, 0.02), 0.03),
                           tail(s, on_head(math.pi, TOP - 0.02, 0.035), (0.05, BY + 0.08, EY - 0.34), 0.028, 12)),
    "braid": lambda s: (back(s, -0.04), braid(s, [nape, (HW + 0.05, CY + 0.02, EY - 0.1), (0.1, FY - 0.0, EY - 0.22), (0.085, FY - 0.035, EY - 0.34)], 0.032)),
    "twinbraids": lambda s: (back(s, -0.04), [braid(s, [on_head(sx * 2.2, EY - 0.035), (sx * (HW + 0.045), CY - 0.01, EY - 0.13), (sx * 0.095, FY - 0.03, EY - 0.3)], 0.025) for sx in (-1, 1)]),
    "twintails": lambda s: (back(s, -0.03), [(s.ball(sides[sx], 0.024), tail(s, sides[sx], (sx * (HW + 0.085), CY + 0.04, EY - 0.27), 0.018, 8)) for sx in (-1, 1)]),
    "spacebuns": lambda s: (back(s, -0.34), [(s.ball((sx * HW * 0.72, CY + 0.01, TOP + 0.022), 0.04, 0.9)) for sx in (-1, 1)]),
    "messybun": lambda s: (back(s, -0.035), s.ball(on_head(math.pi, EY + 0.09, 0.04), 0.048),
                           tail(s, on_head(math.pi, EY + 0.09, 0.06), (0.04, BY + 0.06, EY + 0.0), 0.04, 6, 0.008)),
}
for style, make in STYLES.items():
    random.seed(sum(map(ord, style)))
    s = Strands()
    common(s)
    make(s)
    g = bpy.data.meshes.new(f"H_{style}")
    g.from_pydata(s.v, [], s.f)
    layer = g.uv_layers.new()
    g.materials.append(hair_mat)
    g.materials.append(under_mat)
    for poly, uvs, solid in zip(g.polygons, s.uv, s.solid):
        poly.use_smooth = True
        poly.material_index = 1 if solid else 0
        for li, uv in zip(poly.loop_indices, uvs):
            layer.data[li].uv = uv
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
BASE_SHAPE = {"m": {"build": -0.25, "head": 0.04}, "f": {"build": -0.6, "waist": -0.9, "hips": 0.15, "chest": 0.2, "shoulders": -0.45, "head": 0.08}}[SEX]
KEYS = ("build", "waist", "hips", "chest", "shoulders")


def soften(p, w):
    """A narrower jaw and smaller chin, and finer brows, for the female face."""
    k = w.get("Head", 0)
    low = smooth(EY + 0.005, EY - 0.075, p.z) if k else 0
    return Vector((-p.x * 0.11 * low * k, 0.004 * low * k, 0.007 * smooth(EY - 0.06, EY - 0.11, p.z) * k))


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
        if SEX == "f":
            v.co += soften(p, w)
    ob.shape_key_add(name="Basis", from_mix=False)
    for k in KEYS:
        sk = ob.shape_key_add(name=k, from_mix=False)
        sk.value = 0
        for v, w in zip(ob.data.vertices, weights):
            sk.data[v.index].co = v.co + field(v.co, w, k)
print("shape keys on", len([o for o in scene.collection.objects if o.type == "MESH"]))
