# Photoreal skinned person from the CC0 MakeHuman base mesh, skins, clothes and hair.
#   blender -b -P tools/blender/patient_mh.py -- --src <dir with base.obj and pack/> --sex m|f [--preview out.png]
# Writes public/models/patient_<sex>.glb. Bone names are the joint names person.js drives; every bone
# points straight up so its rest rotation is identity, like the rigid person_a|b.glb nodes.
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:]
opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
SRC, SEX, PREVIEW = opt("--src"), opt("--sex", "m"), opt("--preview")
PACK = os.path.join(SRC, "pack")
PLAYER = "--player" in argv  # the player's model: every wardrobe garment, painted sheets in --textures
TEXTURES = opt("--textures")
NAME = "player" if PLAYER else "patient"
LOOK = {
    "m": dict(height=1.76, skin="young_caucasian_male", clothes=["male_casualsuit04", "shoes01"], hair="short02", brow="eyebrow001"),
    "f": dict(height=1.65, skin="young_caucasian_female", clothes=["female_casualsuit01", "shoes01"], hair="bob01", brow="eyebrow001"),
}[SEX]
if PLAYER:
    LOOK["clothes"] = ["shoes01"]
    LOOK["hair"] = None  # hair_shapes.py builds the wardrobe's styles

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def read_obj(path):
    """verts (Blender frame, decimeters), uvs, faces [(vi, ti), ...] with their group."""
    V, T, F, group = [], [], [], None
    for line in open(path):
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            x, y, z = map(float, p[1:4])
            V.append(Vector((x, -z, y)))
        elif p[0] == "vt":
            T.append((float(p[1]), float(p[2])))
        elif p[0] == "g":
            group = p[1]
        elif p[0] == "f":
            F.append(([tuple(int(i) - 1 for i in c.split("/")[:2]) for c in p[1:]], group))
    return V, T, F


BV, BT, BF = read_obj(os.path.join(SRC, "base.obj"))


# CC0 MakeHuman shape targets (caucasian young adult male or female) give the neutral base its sex.
for line in open(os.path.join(SRC, "targets", f"caucasian-{'male' if SEX == 'm' else 'female'}-young.target")):
    p = line.split()
    if len(p) == 4 and p[0].isdigit():
        x, y, z = map(float, p[1:])
        BV[int(p[0])] += Vector((x, -z, y))


# The player's face is moved toward the 2D base figure with more CC0 shape files: larger eyes, a small
# nose and mouth, a narrow jaw and pointed chin.
if PLAYER and SEX == "f":
    for shape, k in (("l-eye-scale-incr", 0.75), ("r-eye-scale-incr", 0.75), ("l-eye-height2-incr", 0.35), ("r-eye-height2-incr", 0.35),
                     ("nose-scale-horiz-decr", 0.55), ("nose-scale-vert-decr", 0.45), ("nose-volume-decr", 0.5), ("nose-point-up", 0.35),
                     ("mouth-scale-horiz-decr", 0.3), ("mouth-upperlip-volume-incr", 0.35), ("mouth-lowerlip-volume-incr", 0.3),
                     ("chin-width-decr", 0.6), ("chin-height-decr", 0.35), ("head-invertedtriangular", 0.45), ("head-oval", 0.35)):
        for line in open(os.path.join(SRC, "face", f"{shape}.target")):
            p = line.split()
            if len(p) == 4 and p[0].isdigit():
                x, y, z = map(float, p[1:])
                BV[int(p[0])] += Vector((x, -z, y)) * k
    # The young female bust is a cone pointing out to the side, which every top showed as a point.
    for shape, k in (("breast-point-decr", 1.0), ("breast-dist-decr", 0.6)):
        for line in open(os.path.join(SRC, "breast", f"{shape}.target")):
            p = line.split()
            if len(p) == 4 and p[0].isdigit():
                x, y, z = map(float, p[1:])
                BV[int(p[0])] += Vector((x, -z, y)) * k


def read_mhclo(path):
    """Fitting of a proxy mesh onto the base: per vertex [(base index, weight)], offset; and hidden base verts."""
    fit, scales, hidden, mode, obj = [], {}, set(), None, None
    for line in open(path):
        p = line.split()
        if not p or p[0].startswith("#"):
            continue
        if p[0] in ("x_scale", "y_scale", "z_scale"):
            a, b, d = int(p[1]), int(p[2]), float(p[3])
            i = "xyz".index(p[0][0])
            scales[i] = abs([BV[a].x, BV[a].z, -BV[a].y][i] - [BV[b].x, BV[b].z, -BV[b].y][i]) / d
        elif p[0] == "obj_file":
            obj = p[1]
        elif p[0] == "verts":
            mode = "verts"
        elif p[0] == "delete_verts":
            mode = "delete"
        elif mode == "verts" and p[0].lstrip("-").isdigit():
            if len(p) == 1:
                fit.append(([(int(p[0]), 1.0)], Vector((0, 0, 0))))
            else:
                ws = [(int(p[i]), float(p[i + 3])) for i in range(3)]
                ox, oy, oz = (float(p[6 + i]) * scales.get(i, 1.0) for i in range(3))
                fit.append((ws, Vector((ox, -oz, oy))))
        elif mode == "delete" and (p[0].isdigit() or p[0] == "-"):
            i = 0
            while i < len(p):
                if i + 2 < len(p) and p[i + 1] == "-":
                    hidden.update(range(int(p[i]), int(p[i + 2]) + 1))
                    i += 3
                else:
                    if p[i] != "-":
                        hidden.add(int(p[i]))
                    i += 1
        elif mode and p[0] != "material":  # some files name it inside the vertex list
            mode = None
    return fit, hidden, obj


def image(path, size=1024):
    im = bpy.data.images.load(path)
    if im.size[0] > size:
        im.scale(size, int(size * im.size[1] / im.size[0]))
        im.pack()
    return im


def mat(name, diffuse=None, normal=None, alpha=False, rough=0.6, color=(0.8, 0.8, 0.8, 1), size=1024, soft=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Base Color"].default_value = color
    if diffuse:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image(diffuse, size)
        if soft:
            px = list(t.image.pixels)
            px[3::4] = [min(1.0, a * 1.8) for a in px[3::4]]
            t.image.pixels = px
            t.image.pack()
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
        if soft:  # fine strands (brows) fade instead of breaking into jagged dots
            nt.links.new(t.outputs["Alpha"], bsdf.inputs["Alpha"])
        elif alpha:
            r = nt.nodes.new("ShaderNodeMath")
            r.operation = "ROUND"
            nt.links.new(t.outputs["Alpha"], r.inputs[0])
            nt.links.new(r.outputs[0], bsdf.inputs["Alpha"])
    if normal and os.path.exists(normal):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = image(normal, size)
        t.image.colorspace_settings.name = "Non-Color"
        n = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], n.inputs["Color"])
        nt.links.new(n.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def build(name, V, T, F, material):
    used = sorted({v for f in F for v, _ in f})
    remap = {v: i for i, v in enumerate(used)}
    me = bpy.data.meshes.new(name)
    me.from_pydata([V[v] for v in used], [], [[remap[v] for v, _ in f] for f in F])
    uv = me.uv_layers.new()
    i = 0
    for f in F:
        for _, t in f:
            uv.data[i].uv = T[t]
            i += 1
    me.materials.append(material)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob["src"] = used
    return ob


# --- skeleton from the base mesh's joint helper cubes ---
joint_verts = {}
for f, g in BF:
    if g and g.startswith("joint-"):
        joint_verts.setdefault(g[6:], set()).update(v for v, _ in f)
J = {k: sum((BV[i] for i in s), Vector()) / len(s) for k, s in joint_verts.items()}
body_faces = [f for f, g in BF if g == "body"]
body_ids = {v for f in body_faces for v, _ in f}
top = max(BV[i].z for i in body_ids)
up = Vector((0, 0, 1))
BONES = [("Hips", None, J["pelvis"], J["spine-3"]), ("Spine", "Hips", J["spine-3"], J["neck"]),
         ("Neck", "Spine", J["neck"], J["head"]), ("Head", "Neck", J["head"], Vector((0, J["head"].y, top)))]
for s, S in (("l", "L"), ("r", "R")):
    hand = J[f"{s}-hand"]
    BONES += [(f"UpperArm_{S}", "Spine", J[f"{s}-shoulder"], J[f"{s}-elbow"]),
              (f"LowerArm_{S}", f"UpperArm_{S}", J[f"{s}-elbow"], hand),
              (f"Hand_{S}", f"LowerArm_{S}", hand, hand + (hand - J[f"{s}-elbow"]) * 0.55),
              (f"Thigh_{S}", "Hips", J[f"{s}-upper-leg"], J[f"{s}-knee"]),
              (f"Shin_{S}", f"Thigh_{S}", J[f"{s}-knee"], J[f"{s}-ankle"]),
              (f"Foot_{S}", f"Shin_{S}", J[f"{s}-ankle"], J[f"{s}-ankle"] + Vector((0, -1.4, -0.5)))]

BONES.append(("Chest", "Spine", J["spine-2"], J["neck"]))
arm_data = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Rig", arm_data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for name, parent, head, tail in BONES:
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = head, tail
    if parent:
        b.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

# --- weights: heat weighting on the bare body, proxies inherit through their fitting ---
full = build("body_full", BV, BT, body_faces, mat("MH_tmp"))
bpy.ops.object.select_all(action="DESELECT")
full.select_set(True)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
names = [g.name for g in full.vertex_groups]
W = {}
for v, src in zip(full.data.vertices, full["src"]):
    W[src] = {names[g.group]: g.weight for g in v.groups}
assert sum(1 for w in W.values() if w) > 0.99 * len(W), "heat weighting failed"
bpy.data.objects.remove(full)


low, high = J["spine-3"].z, J["spine-2"].z
for i, w in [(i, W[i]) for i in body_ids]:  # the rib cage's share of the spine weight breathes on its own bone
    if "Spine" in w:
        t = min(1, max(0, (BV[i].z - low) / (high - low)))
        w["Chest"] = w["Spine"] * t
        w["Spine"] *= 1 - t

# Clothes are fitted partly to helper geometry, which takes the weights of the nearest skin.
tree = KDTree(len(body_ids))
for i in body_ids:
    tree.insert(BV[i], i)
tree.balance()
for i in range(len(BV)):
    if i not in W:
        W[i] = W[tree.find(BV[i])[1]]


# Heat weighting hands parts of the chest to the upper arm, which tears the torso as the arm moves.
for i in range(len(BV)):
    for S, sx in (("L", 1), ("R", -1)):
        w = W[i].get(f"UpperArm_{S}")
        if w:
            inboard = min(1, max(0, (abs(J[f"{S.lower()}-shoulder"].x) - BV[i].x * sx) / 0.45))
            if inboard > 0:
                W[i] = dict(W[i])
                W[i][f"UpperArm_{S}"] = w * (1 - inboard)
                W[i]["Chest"] = W[i].get("Chest", 0) + w * inboard


def skin(ob, weights):
    groups = {n: ob.vertex_groups.new(name=n) for n, *_ in BONES}
    for i, w in enumerate(weights):
        total = sum(w.values()) or 1
        for n, x in w.items():
            groups[n].add([i], x / total, "REPLACE")
    ob.parent = rig
    ob.modifiers.new("Armature", "ARMATURE").object = rig


def proxy(folder, name, label, alpha=False, rough=0.8, diffuse=None, size=1024):
    d = os.path.join(PACK, folder, name)
    fit, hidden, obj = read_mhclo(os.path.join(d, f"{name}.mhclo"))
    _, T, F = read_obj(os.path.join(d, obj or f"{name}.obj"))
    F = [f for f, _ in F]
    V = [sum((BV[i] * w for i, w in ws), Vector()) + off for ws, off in fit]
    if diffuse is None:
        pngs = [f for f in os.listdir(d) if f.endswith(".png") and "normal" not in f and "_ao" not in f]
        diffuse = os.path.join(d, sorted(pngs, key=lambda f: "diffuse" not in f)[0])
    normal = next((os.path.join(d, f) for f in os.listdir(d) if f.endswith("normal.png")), None)
    ob = build(label, V, T, F, mat(f"MH_{label}", diffuse, normal, alpha, rough, size=size, soft=label == "brows"))
    weights = []
    for src in ob["src"]:
        w = {}
        for i, x in fit[src][0]:
            for n, y in W.get(i, {}).items():
                w[n] = w.get(n, 0) + x * y
        weights.append({n: v for n, v in w.items() if v > 0})
    skin(ob, weights)
    return ob, hidden


hidden = set()
for c in LOOK["clothes"]:
    _, h = proxy("clothes", c, c, alpha=True)
    hidden |= h
eyes_dir = os.path.join(PACK, "eyes", "materials")
iris = next(os.path.join(eyes_dir, f) for f in sorted(os.listdir(eyes_dir)) if f.startswith("green" if PLAYER and SEX == "f" else "brownlight") and f.endswith(".png"))
proxy("eyes", "low-poly", "eyes", alpha=True, rough=0.15, diffuse=iris, size=512)
proxy("eyebrows", LOOK["brow"], "brows", alpha=True, size=512)
bpy.data.objects["brows"].data.transform(Matrix.Translation((0, -0.012, 0)))
if LOOK["hair"]:
    proxy("hair", LOOK["hair"], "hair", alpha=True, rough=0.55)

sd = os.path.join(PACK, "skins", LOOK["skin"])
skin_png = os.path.join(sd, next(f for f in os.listdir(sd) if f.endswith(".png")))
_im = bpy.data.images.load(skin_png)
_im.scale(1536, 1536)
_im.filepath_raw = os.path.join(SRC, f"skin_{SEX}.jpg")
_im.file_format = "JPEG"
_im.save()
skin_png = _im.filepath_raw
bpy.data.images.remove(_im)
faces = [f for f in body_faces if not any(v in hidden for v, _ in f)]
body = build("body", BV, BT, faces, mat("MH_skin", skin_png, rough=0.55, size=2048))
skin(body, [W[s] for s in body["src"]])

# --- arms to the sides, then bake that as the rest shape ---
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="POSE")
for S, sx in (("L", 1), ("R", -1)):
    for bone, want in ((f"UpperArm_{S}", Vector((sx * 0.24, 0, -1))), (f"LowerArm_{S}", Vector((sx * 0.14, -0.02, -1))),
                       (f"Hand_{S}", Vector((0, -0.02, -1))),
                       (f"Thigh_{S}", Vector((sx * 0.03, 0, -1))), (f"Shin_{S}", Vector((0, 0.02, -1)))):
        pb = rig.pose.bones[bone]
        bpy.context.view_layer.update()
        turn = (pb.tail - pb.head).rotation_difference(want.normalized()).to_matrix().to_4x4()
        pb.matrix = Matrix.Translation(pb.head) @ turn @ Matrix.Translation(-pb.head) @ pb.matrix
bpy.context.view_layer.update()
heads = {pb.name: pb.head.copy() for pb in rig.pose.bones}
bpy.ops.object.mode_set(mode="OBJECT")
meshes = [o for o in scene.collection.objects if o.type == "MESH"]
for o in meshes:
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="Armature")

# Scale to height with the feet on the floor.
zs = [v.co.z for o in meshes for v in o.data.vertices if o.name != "hair"]
floor = min(zs)
k = LOOK["height"] / (max(v.co.z for v in bpy.data.objects["body"].data.vertices) - floor)
fix = Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -floor))
for o in meshes:
    o.data.transform(fix)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for b in arm_data.edit_bones:
    b.use_connect = False
for b in arm_data.edit_bones:
    head = fix @ heads[b.name]
    b.head, b.tail, b.roll = head, head + up * 0.08, 0
bpy.ops.object.mode_set(mode="OBJECT")
for o in meshes:
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix()
    o.modifiers.new("Armature", "ARMATURE").object = rig
    print("mesh", o.name, len(o.data.vertices))
for b in arm_data.bones:
    print("bone", b.name, [round(c, 3) for c in b.head_local])

# One subdivision rounds the face and hands and gives the lids enough points to curve.
bpy.context.view_layer.objects.active = bpy.data.objects["body"]
sm = bpy.data.objects["body"].modifiers.new("Subdivide", "SUBSURF")
sm.levels = 1
bpy.ops.object.modifier_move_to_index(modifier="Subdivide", index=0)
bpy.ops.object.modifier_apply(modifier="Subdivide")

# Lids: a shell lying on each eyeball, shown by the game only when the eyes are closed. It takes its
# color from the skin just above the eye. (Dragging the low-poly lid vertices down folded the socket.)
eyes = bpy.data.objects["eyes"].data.vertices
body = bpy.data.objects["body"]
uvs = {}
for poly in body.data.polygons:
    for li in poly.loop_indices:
        uvs[body.data.loops[li].vertex_index] = body.data.uv_layers[0].data[li].uv.copy()
skin_at = KDTree(len(uvs))
for i in uvs:
    skin_at.insert(body.data.vertices[i].co, i)
skin_at.balance()
lid_skin = body.data.materials[0].copy()
lid_skin.name = "MH_Lid"
lash = bpy.data.materials.new("MH_LidLine")
lash.use_nodes = True
lash.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.025, 0.018, 1)
black = bpy.data.materials.new("MH_Pupil")
black.use_nodes = True
black.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.004, 0.004, 0.004, 1)
black.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.1
disc_v, disc_f = [], []
lid_v, lid_f, lid_uv, lid_m = [], [], [], []
for sx in (1, -1):
    pts = [v.co for v in eyes if v.co.x * sx > 0]
    c = sum(pts, Vector()) / len(pts)
    half_w = (max(p.x for p in pts) - min(p.x for p in pts)) / 2
    front = min(p.y for p in pts)
    COLS, ROWS = 16, 12
    r = half_w * 1.3
    ball_y = front + half_w * 1.3 - 0.0022  # the eyeball's own center, the shell just proud of the cornea
    base = len(lid_v)
    for j in range(ROWS + 1):
        for i in range(COLS + 1):
            u, t = i / COLS * 2 - 1, j / ROWS
            span = math.sqrt(max(0, 1 - u * u))  # almond outline
            lo, hi = c.z - half_w * 0.75 * span, c.z + half_w * 0.7 * span
            x, z = c.x + u * half_w * 1.3, lo + (hi - lo) * t
            y = ball_y - math.sqrt(max(0, r * r - (x - c.x) ** 2 - (z - c.z) ** 2))
            lid_v.append(Vector((x, y, z)))
            lid_uv.append(uvs[skin_at.find(Vector((x, front, c.z + 0.011 + 0.003 * t)))[1]])
    for j in range(ROWS):
        for i in range(COLS):
            q = base + j * (COLS + 1) + i
            lid_f.append((q, q + 1, q + COLS + 2, q + COLS + 1))
            lid_m.append(1 if j == 0 else 0)  # the lowest strip is the lash line
    n = len(disc_v)
    center = Vector((c.x, front - 0.0006, c.z))
    disc_v.append(center)
    for i in range(16):
        a = i / 16 * 2 * math.pi
        disc_v.append(center + Vector((math.cos(a) * 0.00175, 0, math.sin(a) * 0.00175)))
    disc_f += [(n, n + 1 + i, n + 1 + (i + 1) % 16) for i in range(16)]
me = bpy.data.meshes.new("pupils")
me.from_pydata(disc_v, [], disc_f)
me.materials.append(black)
pupils = bpy.data.objects.new("pupils", me)
scene.collection.objects.link(pupils)
g = pupils.vertex_groups.new(name="Head")
g.add(list(range(len(disc_v))), 1, "REPLACE")
pupils.parent = rig
pupils.modifiers.new("Armature", "ARMATURE").object = rig

me = bpy.data.meshes.new("lids")
me.from_pydata(lid_v, [], lid_f)
layer = me.uv_layers.new()
me.materials.append(lid_skin)
me.materials.append(lash)
for poly, m in zip(me.polygons, lid_m):
    poly.material_index, poly.use_smooth = m, True
    for li in poly.loop_indices:
        layer.data[li].uv = lid_uv[me.loops[li].vertex_index]
lids = bpy.data.objects.new("lids", me)
scene.collection.objects.link(lids)
lids.vertex_groups.new(name="Head").add(list(range(len(lid_v))), 1, "REPLACE")
lids.parent = rig
lids.modifiers.new("Armature", "ARMATURE").object = rig

if PLAYER:
    exec(open(os.path.join(ROOT, "tools", "blender", "garments.py")).read())
    if os.environ.get("HAIR_DEV"):  # tools/blender/hair_dev.py: the dressed body, saved before any hair
        bpy.ops.wm.save_as_mainfile(filepath=os.environ["HAIR_DEV"])
        sys.exit(0)
    exec(open(os.path.join(ROOT, "tools", "blender", "hair_shapes.py")).read())
# The finishing pass (pant hems and base layer on the player; brows and eyes on everyone);
# tools/blender/repolish.py runs it on an exported model.
exec(open(os.path.join(ROOT, "tools", "blender", "polish.py")).read())

# Face points relative to the head bone, in the game's frame (y up, +z out of the face), for hands-on work.
hb = arm_data.bones["Head"].head_local
front = lambda lo, hi: min((v.co for v in body.data.vertices if abs(v.co.x) < 0.006 and lo < v.co.z < hi), key=lambda c: c.y)
ez = sum(v.co.z for v in eyes) / len(eyes)
nose = front(ez - 0.055, ez - 0.01)
for n, c in (("nose", nose), ("mouth", front(nose.z - 0.05, nose.z - 0.018)), ("eyes", Vector((0.031, min(v.co.y for v in eyes), ez)))):
    print("site", n, [round(c.x - hb.x, 4), round(c.z - hb.z, 4), round(hb.y - c.y, 4)])

# Each hair style goes to its own file, loaded only when chosen (all of them together would be over a
# million vertices): unskinned, in the head joint's frame, for the game to hang on the Head node.
hb_ = arm_data.bones["Head"].head_local.copy()
for ob in [o for o in scene.collection.objects if o.name.startswith("H_")]:
    me_ = ob.data.copy()
    for v in me_.vertices:
        v.co -= hb_
    name_ = ob.name
    bpy.data.objects.remove(ob)
    solo = bpy.data.objects.new(name_, me_)
    scene.collection.objects.link(solo)
    for o in scene.objects:
        o.select_set(o == solo)
    hout = os.path.join(ROOT, "public", "models", f"{NAME}_{SEX}_hair_{solo.name[2:]}.glb")
    bpy.ops.export_scene.gltf(filepath=hout, export_format="GLB", export_yup=True, export_image_format="AUTO", use_selection=True,
                              export_animations=False, export_skins=False, export_morph=False)
    print("wrote", hout, os.path.getsize(hout))
    bpy.data.objects.remove(solo)
out = os.path.join(ROOT, "public", "models", f"{NAME}_{SEX}.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_image_format="AUTO",
                          export_animations=False, export_morph_normal=False)
print("wrote", out, os.path.getsize(out))

if PREVIEW:
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.lens = 70
    scene.camera = cam
    for e, rot in ((3.0, (0.8, 0, -0.5)), (1.2, (1.1, 0, 0.9))):
        L = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        L.data.energy, L.rotation_euler = e, rot
        scene.collection.objects.link(L)
    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.25, 0.27, 0.3, 1)
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [
        i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
    for tag, pos, at, res in (("", (-1.1, -3.6, 1.3), (0, 0, 0.92), (700, 1000)),
                              ("_face", (-0.25, -0.85, 1.68), (0, 0, LOOK["height"] - 0.13), (800, 800))):
        cam.location = pos
        cam.rotation_euler = (Vector(at) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        scene.render.resolution_x, scene.render.resolution_y = res
        scene.render.filepath = PREVIEW.replace(".png", f"{tag}.png")
        bpy.ops.render.render(write_still=True)
    cam.location = (0, -0.6, LOOK["height"] - 0.11)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    cam.data.lens = 110
    for v in (0, 1):
        lids.hide_render = not v
        pupils.hide_render = bool(v)
        scene.render.filepath = PREVIEW.replace(".png", f"_lids{v}.png")
        bpy.ops.render.render(write_still=True)
