# Run inside patient_mh.py for --player: cuts every garment in outfits.json from the posed body (so it
# bends exactly as the skin does), pushes it out by its ease, and lays its painted sheet on it.
import json

from mathutils.bvhtree import BVHTree

SPEC = json.load(open(os.path.join(ROOT, "tools", "blender", "outfits.json")))
me = body.data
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


def neckline(kind, x, front):
    """The highest point (fraction of height) a neckline covers at side offset x."""
    a = abs(x)
    if kind == "crew":
        return 0.838 if a > 0.075 else 0.828
    if kind == "boat":
        return 0.828 if a > 0.11 else 0.815
    if kind == "scoop":
        if a > 0.135:
            return 0.80
        return 0.83 if a > 0.085 else (0.765 + 6 * a * a if front else 0.80)
    if kind == "vee":
        return 0.838 if a > 0.07 else (0.74 + a * 1.35 if front else 0.828)
    if kind == "strap":
        if 0.065 < a < 0.11:
            return 0.835
        return 0.782 if front else 0.77
    return 0.83


def covered(part, i):
    z, x, front = co[i].z / H, co[i].x, nrm[i].y < 0
    b = main[i]
    if part["kind"] == "pants":
        return b.startswith(("Thigh", "Shin", "Hips", "Spine", "Chest", "Foot")) and 0.055 < z < 0.61 and ARM[i] is None
    if part["kind"] == "skirt":
        return False
    if ARM[i] is not None:
        return part["sleeve"] > 0 and ARM[i] < part["sleeve"] and b.startswith(("UpperArm", "LowerArm"))
    if b in ("Head",):
        return False
    b = "Chest" if b.startswith("UpperArm") else b
    return part.get("hem", 0.56) < z < neckline(part.get("neck", "crew"), x, front)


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
    ease = part.get("ease", 0.007 if part["kind"] == "pants" else 0.011)
    inside = [covered(part, i) for i in range(len(co))]
    faces = [f for f in faces_all if all(inside[v] for v in f)]
    used = sorted({v for f in faces for v in f})
    remap = {v: n for n, v in enumerate(used)}
    faces = [[remap[v] for v in f] for f in faces]
    pos = [co[v] + nrm[v] * ease for v in used]
    # Smooth away navels and knuckles of the body underneath, never sinking back into it.
    near = [set() for _ in used]
    edge_use = {}
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            near[a].add(b)
            near[b].add(a)
            edge_use[tuple(sorted((a, b)))] = edge_use.get(tuple(sorted((a, b))), 0) + 1
    rim = {v for e, n in edge_use.items() if n == 1 for v in e}
    for _ in range(3):
        new = list(pos)
        for i, ns in enumerate(near):
            if i in rim or not ns:
                continue
            p = pos[i].lerp(sum((pos[j] for j in ns), Vector()) / len(ns), 0.6)
            v = used[i]
            out = (p - co[v]).dot(nrm[v])
            new[i] = p + nrm[v] * max(0, ease - out)
        pos = new
    if part["kind"] == "top" and not name.startswith("base"):
        # Cloth hangs across the chest instead of following it: hollows fill forward, then tips round off.
        chest = [i for i, v in enumerate(used) if 0.62 < co[v].z / H < 0.775 and abs(co[v].x) < 0.12 and ARM[v] is None and co[v].y < joint["Chest"].y and i not in rim]
        for k in range(60):
            new = list(pos)
            for i in chest:
                mean = sum((pos[j] for j in near[i]), Vector()) / len(near[i])
                y = min(pos[i].y, mean.y) if k < 40 else mean.y - 0.0004
                new[i] = Vector((pos[i].x, y, pos[i].z))
            pos = new
        for i in chest:
            v = used[i]
            pos[i].y = min(pos[i].y, co[v].y - ease)
    if part["kind"] == "top":
        for i in rim:
            v = used[i]
            if ARM[v] is not None:
                continue
            z, hem = pos[i].z / H, part.get("hem", 0.56)
            top = neckline(part.get("neck", "crew"), co[v].x, nrm[v].y < 0)
            if abs(z - hem) < 0.02:
                pos[i].z = hem * H
            elif abs(z - top) < 0.022 and abs(co[v].x) < 0.06:  # front of the neck only; on a slope this sinks cloth into skin
                pos[i].z = top * H
    bare = [f for f in faces_all if all(0.67 < co[v].z / H < 0.775 and abs(co[v].x) < 0.12 and nrm[v].y < 0 and co[v].y < joint["Chest"].y for v in f)
            and not all(inside[v] for v in f)]
    if name == "base_0":
        assert not bare, f"base layer leaves {len(bare)} chest faces uncovered"
        print("base layer covers the chest")
    return finish(name, pos, faces, [wt[v] for v in used], material)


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
    print("outfit", outfit, [len(x.data.polygons) for x in scene.collection.objects if x.name.startswith(f"G_{outfit}_")])
