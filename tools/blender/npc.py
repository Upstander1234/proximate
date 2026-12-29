# The 3D people other than the player and the patient: partner, crews, bystanders, hospital staff and
# passers-by. Each is cut from the models already in public/models (CC0 MakeHuman body, skin, eyes, brows and
# hair; this project's own garments), so no source folder is needed: the player's body dressed in one outfit,
# the skin that outfit covers left out, a face and a build of its own, and lighter meshes.
#   python tools/blender/npc.py [--only f1,m_ems] [--hair-only | --no-hair] [--out public/models]
# Writes npc_<name>.glb (bone names as the player's, so person.js poses them) and npc_hair_<sex>_<style>.glb
# (in the head joint's frame, as player_<body>_hair_<style>.glb is).
import base64
import json
import math
import os
import random
import sys

import bpy  # first: it provides bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lashes

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS = os.path.join(ROOT, "public", "models")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
OUT = opt("--out", MODELS)
ONLY = opt("--only")

BASE_OUTFITS = [k for k in json.load(open(os.path.join(ROOT, "tools", "blender", "outfits.json"))) if not k.startswith("_")]
MORE = [k for k in json.load(open(os.path.join(ROOT, "tools", "blender", "outfits_more.json"))) if not k.startswith("_")]

# What undoes the slimming toward the old 2D base figure that the player's body carries
# (hair_shapes.py BASE_SHAPE), as shape key values.
NATURAL = {"m": {"build": 0.25}, "f": {"build": 0.6, "waist": 0.9, "hips": -0.15, "chest": -0.2, "shoulders": 0.45}}

# name: (body, outfit, shape on top of NATURAL, face)
# face: nose width, nose length, jaw width, chin length, head width, mouth width, brow depth (each -1..1)
PEOPLE = {
    "m1": ("m", "tshirtjeans", {}, (0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)),
    "m2": ("m", "hoodie", {"build": 0.7, "waist": 0.6}, (0.8, 0.2, 0.9, -0.3, 0.6, 0.3, 0.3)),
    "m3": ("m", "flannel", {"build": 0.2, "shoulders": 0.5}, (-0.3, 0.7, 0.3, 0.7, -0.2, -0.4, 0.8)),
    "m4": ("m", "sweater", {"build": -0.6, "waist": -0.4}, (-0.7, -0.2, -0.8, 0.3, -0.6, -0.2, -0.4)),
    "m5": ("m", "breton", {"waist": 0.9, "hips": 0.3}, (0.5, -0.6, 0.4, -0.7, 0.4, 0.7, -0.6)),
    "m_ems": ("m", "emsuniform", {"shoulders": 0.3}, (0.1, 0.2, 0.5, 0.2, 0.0, 0.0, 0.3)),
    "m_scrubs": ("m", "scrubsteal", {"build": -0.2}, (-0.4, 0.3, -0.3, 0.5, -0.3, 0.2, -0.2)),
    "m_doctor": ("m", "doctor", {"waist": 0.3}, (0.3, 0.5, -0.1, -0.2, 0.2, -0.3, 0.5)),
    "m6": ("m", "parka", {"build": 0.3}, (-0.5, -0.5, 0.2, 0.4, 0.5, -0.6, 0.6)),
    "m_police": ("m", "patrolq", {"shoulders": 0.4, "build": 0.2}, (0.3, -0.2, 0.7, 0.1, 0.2, 0.1, 0.2)),
    "m_office": ("m", "blazer", {}, (-0.2, 0.4, -0.4, -0.3, -0.4, 0.4, -0.3)),
    "f1": ("f", "tshirtjeans", {}, (0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)),
    "f2": ("f", "sweater", {"build": 0.6, "hips": 0.6}, (0.7, -0.4, 0.8, -0.4, 0.7, 0.5, -0.3)),
    "f3": ("f", "hoodie", {"build": -0.4}, (-0.6, 0.6, -0.5, 0.6, -0.4, -0.3, 0.4)),
    "f4": ("f", "pinkdress", {"hips": 0.4, "chest": 0.3}, (0.3, 0.3, 0.3, 0.2, -0.2, 0.6, -0.5)),
    "f5": ("f", "bizcasual", {"waist": 0.4, "shoulders": -0.2}, (-0.2, -0.6, -0.7, -0.2, 0.2, -0.5, 0.2)),
    "f6": ("f", "raincoat", {"waist": 0.3}, (0.4, 0.5, -0.3, 0.5, 0.4, -0.2, 0.6)),
    "f_police": ("f", "patrolq", {"shoulders": 0.4, "build": 0.3}, (-0.1, 0.2, 0.5, 0.0, 0.1, 0.0, 0.2)),
    "f_office": ("f", "blazerskirt", {}, (-0.4, -0.3, -0.5, 0.3, -0.5, 0.4, -0.4)),
    "f_ems": ("f", "emsuniform", {"shoulders": 0.3}, (0.2, 0.1, 0.3, 0.1, 0.0, 0.1, 0.1)),
    "f_scrubs": ("f", "scrubsteal", {"build": 0.3}, (0.5, 0.2, 0.2, -0.3, 0.3, -0.1, -0.2)),
    "f_doctor": ("f", "doctor", {"build": -0.2}, (-0.5, 0.4, -0.2, 0.4, -0.3, 0.1, 0.4)),
}

# The four styles person.js shows, grown on the head by grow_hair below (this project's own geometry):
# thickness at the hairline and crown (m), where the hanging part ends below the eyes (m, None for cropped),
# and whether a tail is tied at the back.
HAIR = {
    "m": {"Hair_Short": (0.004, 0.009, None, False), "Hair_Bob": (0.007, 0.022, None, False),
          "Hair_Pony": (0.003, 0.006, None, False), "Hair_Long": (0.008, 0.018, 0.075, False)},
    "f": {"Hair_Short": (0.006, 0.018, None, False), "Hair_Bob": (0.009, 0.020, 0.105, False),
          "Hair_Pony": (0.005, 0.012, None, True), "Hair_Long": (0.009, 0.019, 0.27, False)},
}

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(name):
    """Import a model; returns its new objects, without the importer's bone display shape."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, f"{name}.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    for o in list(new):
        if o.type == "MESH" and not o.data.materials and o.parent is None:
            new.remove(o)
            bpy.data.objects.remove(o)
    return new


def base_name(o):
    return o.name.split(".")[0]


def apply_shape(ob, shape):
    """Bake the shape keys at these values into the mesh and drop them."""
    keys = ob.data.shape_keys
    if not keys:
        return
    base = [k.co.copy() for k in keys.key_blocks[0].data]
    moved = list(base)
    for name, val in shape.items():
        if name in keys.key_blocks:
            moved = [c + (k.co - b) * val for c, k, b in zip(moved, keys.key_blocks[name].data, base)]
    ob.shape_key_clear()
    for v, c in zip(ob.data.vertices, moved):
        v.co = c


def delete_faces(ob, hidden):
    """Remove the faces whose every corner is hidden(loop) (bmesh loop)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    gone = [f for f in bm.faces if all(hidden(bm, lp) for lp in f.loops)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()


def glb_points(path, node_name):
    """A node's vertex positions in the file's own order, in Blender's frame, and its extras' cover mask."""
    raw = open(path, "rb").read()
    n = int.from_bytes(raw[12:16], "little")
    doc, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    for node in doc["nodes"]:
        if node.get("name") == node_name and "mesh" in node:
            acc = doc["accessors"][doc["meshes"][node["mesh"]]["primitives"][0]["attributes"]["POSITION"]]
            view = doc["bufferViews"][acc["bufferView"]]
            off, step = view.get("byteOffset", 0) + acc.get("byteOffset", 0), view.get("byteStride", 12)
            import struct
            return [Vector((x, -z, y)) for x, y, z in (struct.unpack_from("<3f", blob, off + i * step) for i in range(acc["count"]))]
    raise KeyError(node_name)


def file_cover(sex, outfit, node_name):
    raw = open(os.path.join(MODELS, f"player_{sex}_outfit_{outfit}.glb"), "rb").read()
    n = int.from_bytes(raw[12:16], "little")
    for node in json.loads(raw[20:20 + n])["nodes"]:
        cover = node.get("extras", {}).get("cover")
        if cover:
            return base64.b64decode(cover[node_name]) if node_name in cover else None
    return None


def cover_skin(skins, sex, outfit):
    """Take off the skin (and base layer) the outfit covers, by the game's own masks."""
    for ob in skins:
        name = base_name(ob)
        layers = ob.data.uv_layers
        if outfit in BASE_OUTFITS:
            k = BASE_OUTFITS.index(outfit)
            uv = layers[1].name
            delete_faces(ob, lambda bm, lp: (int(round(lp[bm.loops.layers.uv[uv]].uv.x)) >> k) & 1)
            continue
        bits = file_cover(sex, outfit, name)
        if bits is not None:  # one bit a vertex, in the player file's vertex order: find each by place
            pts = glb_points(os.path.join(MODELS, f"player_{sex}.glb"), name)
            tree = KDTree(len(pts))
            for i, p in enumerate(pts):
                tree.insert(p, i)
            tree.balance()
            near = [tree.find(v.co)[1] for v in ob.data.vertices]
            delete_faces(ob, lambda bm, lp: (bits[near[lp.vert.index] >> 3] >> (near[lp.vert.index] & 7)) & 1)
        else:
            j = next(i for i, o in enumerate(MORE) if o == outfit)
            uv = layers[2].name  # glTF's v is 1 - Blender's
            def hidden(bm, lp):
                p = lp[bm.loops.layers.uv[uv]].uv
                return (int(round(p.x)) >> j) & 1 if j < 24 else (int(round(1 - p.y)) >> (j - 24)) & 1
            delete_faces(ob, hidden)


def natural_face(body, rig, sex):
    """The female player's head was drawn toward the 2D figure (large eyes, pointed chin). Give the body the
    patient's unaltered MakeHuman head, matched point for point by texture coordinate, and its eyes and brows."""
    patient = load(f"patient_{sex}")
    theirs = next(o for o in patient if base_name(o) == "body")
    at = {}
    for poly in theirs.data.polygons:
        for li in poly.loop_indices:
            u = theirs.data.uv_layers[0].data[li].uv
            at[(round(u.x, 4), round(u.y, 4))] = theirs.matrix_world @ theirs.data.vertices[theirs.data.loops[li].vertex_index].co
    neck = rig.data.bones["Neck"].head_local.z
    head = rig.data.bones["Head"].head_local.z
    want = {}
    for poly in body.data.polygons:
        for li in poly.loop_indices:
            u = body.data.uv_layers[0].data[li].uv
            vi = body.data.loops[li].vertex_index
            p = at.get((round(u.x, 4), round(u.y, 4)))
            if p is not None and vi not in want:
                t = min(1.0, max(0.0, (body.data.vertices[vi].co.z - neck) / (head - neck)))
                if t > 0 and (p - body.data.vertices[vi].co).length < 0.06:
                    want[vi] = body.data.vertices[vi].co.lerp(p, t * t * (3 - 2 * t))
    for vi, p in want.items():
        body.data.vertices[vi].co = p
    print("  natural face:", len(want), "points")
    return patient


def face_field(face, eye_z, front):
    """A displacement for one person's features, smooth, so eyes, brows, skin and hair move together."""
    nose_w, nose_l, jaw_w, chin_l, head_w, mouth_w, brow_d = (1.5 * v for v in face)
    nose = Vector((0, front, eye_z - 0.035))
    mouth_z = eye_z - 0.068

    def g(d, r):
        return math.exp(-(d / r) ** 2)

    def move(p, neck_z):
        k = min(1.0, max(0.0, (p.z - neck_z) / 0.05))
        if not k:
            return p
        q = p.copy()
        q.x *= 1 + 0.035 * head_w * k
        n = g((p - nose).length, 0.022)
        q.x += p.x * 0.28 * nose_w * n
        q.y -= 0.0035 * nose_l * n
        q.z -= 0.0025 * nose_l * n
        low = g(p.z - (eye_z - 0.085), 0.03)
        q.x += p.x * 0.10 * jaw_w * low * k
        q.z -= 0.006 * chin_l * g((p - Vector((0, front + 0.012, eye_z - 0.105))).length, 0.032) * k
        q.x += p.x * 0.16 * mouth_w * g((p - Vector((0, front + 0.008, mouth_z))).length, 0.026)
        q.y -= 0.003 * brow_d * g(p.z - (eye_z + 0.02), 0.012) * g(p.y - front, 0.04)
        return q

    return move


def shrink_images(limit):
    for im in bpy.data.images:
        if not im.size[0]:
            continue
        cap = limit(im.name)
        if im.size[0] > cap:
            im.scale(cap, int(cap * im.size[1] / im.size[0]))
            im.pack()


def decimate(ob, ratio):
    bpy.context.view_layer.objects.active = ob
    arm = next((m for m in ob.modifiers if m.type == "ARMATURE"), None)
    d = ob.modifiers.new("d", "DECIMATE")
    d.ratio = ratio
    if arm:
        bpy.ops.object.modifier_move_to_index(modifier="d", index=0)
    bpy.ops.object.modifier_apply(modifier="d")


def export(path, objs, **kw):
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_image_format="JPEG" if kw.pop("jpeg", False) else "AUTO",
                              export_animations=False, export_morph=False, use_selection=True, export_image_quality=82, **kw)
    print("  wrote", os.path.basename(path), os.path.getsize(path) // 1024, "KB,",
          sum(len(p.vertices) - 2 for o in objs if o.type == "MESH" for p in o.data.polygons), "triangles")


def grey_texture(mat):
    """A dark brow texture as light grey strands, so the game's hair color tints it."""
    import numpy as np
    for nd in mat.node_tree.nodes:
        if nd.type == "TEX_IMAGE" and nd.image and nd.image.colorspace_settings.name != "Non-Color":
            im = nd.image
            px = np.empty(len(im.pixels), dtype=np.float32)
            im.pixels.foreach_get(px)
            px = px.reshape(-1, 4)
            lum = px[:, :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
            solid = px[:, 3] > 0.5
            mean = lum[solid].mean() if solid.any() else lum.mean()
            px[:, :3] = np.clip(lum * (0.75 / max(mean, 0.02)), 0, 1)[:, None]
            im.pixels.foreach_set(px.ravel())
            im.pack()


def person(name):
    sex, outfit, extra, face = PEOPLE[name]
    print(name, sex, outfit)
    fresh()
    parts = load(f"player_{sex}")
    rig = next(o for o in parts if o.type == "ARMATURE")
    body = next(o for o in parts if base_name(o) == "body")
    shape = dict(NATURAL[sex])
    for k, v in extra.items():
        shape[k] = shape.get(k, 0) + v

    built_in = outfit in BASE_OUTFITS
    keep = [body] + [o for o in parts if base_name(o) in ("eyes", "brows", "pupils", "shoes01", "base_0", "base_1")]
    if built_in:
        keep += [o for o in parts if base_name(o).startswith(f"G_{outfit}_")]
    else:
        more = load(f"player_{sex}_outfit_{outfit}")
        for o in more:
            if o.type == "MESH":
                for m in o.modifiers:
                    if m.type == "ARMATURE":
                        m.object = rig
                world = o.matrix_world.copy()
                o.parent = rig
                o.matrix_world = world
                keep.append(o)

    skins = [o for o in keep if base_name(o) in ("body", "base_0", "base_1")]
    for o in keep:
        apply_shape(o, shape)
    cover_skin(skins, sex, outfit)

    if sex == "f":
        patient = natural_face(body, rig, sex)
        for o in list(keep):
            if base_name(o) in ("eyes", "brows", "pupils"):
                keep.remove(o)
        for o in patient:
            if o.type == "MESH" and base_name(o) in ("eyes", "brows", "pupils"):
                world = o.matrix_world.copy()
                for m in o.modifiers:
                    if m.type == "ARMATURE":
                        m.object = rig
                o.parent = rig
                o.matrix_world = world
                keep.append(o)

    eyes = next(o for o in keep if base_name(o) == "eyes")
    pts = [eyes.matrix_world @ v.co for v in eyes.data.vertices]
    eye_z, front = sum(p.z for p in pts) / len(pts), min(p.y for p in pts) - 0.004
    neck = rig.data.bones["Neck"].head_local.z
    move = face_field(face, eye_z, front)
    for o in keep:
        for v in o.data.vertices:
            v.co = move(v.co, neck)

    for o in keep:
        kind = base_name(o)
        if kind == "body":
            decimate(o, 0.24)
        elif kind.startswith("G_"):
            decimate(o, 0.5)
        elif kind == "shoes01":
            decimate(o, 0.5)
        elif kind == "eyes":
            decimate(o, 0.5)
    for o in list(keep):
        if o.type == "MESH" and not o.data.polygons:
            keep.remove(o)
    for m in bpy.data.materials:  # light grey, so the game can color brows with the hair and pick shoe colors
        if m.name.startswith(("MH_brows", "MH_shoes")):
            grey_texture(m)
    shrink_images(lambda n: 1024 if n.startswith("skin") or "skin" in n.lower() else 256 if "eye" in n else 512)
    for m in bpy.data.materials:  # no normal maps on people seen from a step away or farther
        if m.use_nodes:
            for nd in [n for n in m.node_tree.nodes if n.type == "NORMAL_MAP"]:
                m.node_tree.nodes.remove(nd)
    export(os.path.join(OUT, f"npc_{name}.glb"), [rig] + keep, jpeg=True)
    lashes.patch(os.path.join(OUT, f"npc_{name}.glb"))


def strand_texture(seed=3, size=512):
    """Light grey strands running down the sheet, ending raggedly at the bottom (v = 0 in Blender)."""
    import numpy as np
    rng = np.random.default_rng(seed)

    def streaks(cells):
        v = rng.random(cells + 1)
        x = np.linspace(0, cells, size, endpoint=False)
        i = x.astype(int)
        t = x - i
        v[-1] = v[0]
        return v[i] * (1 - t) + v[i + 1] * t

    lum = 0.55 + 0.22 * streaks(48) + 0.22 * streaks(160) + 0.14 * (streaks(384) - 0.5)
    row = np.linspace(0, 1, size)  # 0 is the sheet's bottom: the hairline and the tips
    wave = 0.04 * np.sin(row[:, None] * 17 + np.linspace(0, 40, size)[None, :])
    lum = np.clip(lum[None, :] + wave, 0, 1)
    end = 0.02 + 0.13 * (0.6 * streaks(256) + 0.4 * streaks(64))
    alpha = np.clip((row[:, None] - end[None, :]) / 0.035, 0, 1)
    px = np.ones((size, size, 4), dtype=np.float32)
    px[:, :, :3] = lum[:, :, None]
    px[:, :, 3] = alpha
    im = bpy.data.images.new("npc_strands", size, size, alpha=True)
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


def hair_material():
    m = bpy.data.materials.new("MH_Hair")
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.55
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = strand_texture()
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    cut = nt.nodes.new("ShaderNodeMath")
    cut.operation = "ROUND"  # exported as an alpha mask at 0.5
    nt.links.new(t.outputs["Alpha"], cut.inputs[0])
    nt.links.new(cut.outputs[0], bsdf.inputs["Alpha"])
    m.use_backface_culling = False
    return m


# The hairline: height above the eyes (m) by the angle round the head from the face (degrees).
HAIRLINE = [(0, 0.068), (25, 0.070), (48, 0.055), (62, 0.022), (74, -0.008), (82, 0.028), (98, 0.032),
            (112, -0.004), (135, -0.040), (180, -0.052)]


def hairline(deg):
    for (a, za), (b, zb) in zip(HAIRLINE, HAIRLINE[1:]):
        if deg <= b:
            return za + (zb - za) * (deg - a) / (b - a)
    return HAIRLINE[-1][1]


def grow_hair(body, eye_z, front, spec):
    """A hair shell on the scalp, with its hanging part and tail. Strands run from the crown down."""
    from mathutils.bvhtree import BVHTree
    thin, thick, drop, tail = spec
    bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    scalp = [v.co for v in body.data.vertices if v.co.z > eye_z + 0.03]
    back = max(p.y for p in scalp)
    center = Vector((0, (front + back) / 2 + 0.004, eye_z + 0.012))

    def surface(theta, phi):
        d = Vector((math.sin(phi) * math.sin(theta), -math.sin(phi) * math.cos(theta), math.cos(phi)))
        hit = bvh.ray_cast(center + d * 0.4, -d, 0.4)[0]  # from outside in: the outermost skin, not the mouth's
        return (hit if hit is not None else center + d * 0.095), d

    cols, rows, hang = 72, 18, 14 if drop else 0
    verts, uvs, faces = [], [], []
    for c in range(cols + 1):
        theta = c / cols * 2 * math.pi
        deg = abs((math.degrees(theta) + 180) % 360 - 180)
        line = eye_z + hairline(deg)
        long_here = bool(drop) and deg > 66
        stop = eye_z + 0.02 if long_here else line
        lo, hi = 0.0, math.radians(150)
        for _ in range(24):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if surface(theta, mid)[0].z > stop else (lo, mid)
        end_phi = lo
        clump = 0.0025 * math.sin(theta * 23) + 0.0015 * math.sin(theta * 41 + 1.3)
        last = None
        for r in range(rows + 1):
            t = r / rows
            p, d = surface(theta, end_phi * t)
            # Full over the crown, lying down to the skin at the hairline (not where it goes on to hang).
            edge = 1.0 if long_here else 1 - t ** 4
            off = 0.0012 + (thin + (thick - thin) * (1 - t * t)) * (0.25 + 0.75 * edge) + clump * edge * min(1, t * 3)
            last = p + d * off
            verts.append(last)
            share = 0.55 if long_here else 1.0
            uvs.append((c / cols * 5, 0.99 - share * t * 0.975))
        out = Vector((math.sin(theta), -math.cos(theta), 0))
        for h in range(1, hang + 1):
            t = h / hang
            if long_here:
                fall = last.z - (eye_z - drop)
                behind = max(0.0, -math.cos(theta))
                p = last + Vector((0, 0, -fall * t)) + out * (0.009 * math.sin(math.pi / 2 * t) - 0.012 * t ** 6 + clump * 1.5 * t)
                if drop > 0.15:  # long hair lies on the shoulders and the back
                    p += Vector((0, 0.045 * behind * t, 0))
                    p.x *= 1 + 0.25 * t * t
                verts.append(p)
                uvs.append((c / cols * 5, max(0.0, 0.45 * (1 - t))))
            else:
                verts.append(last)
                uvs.append((c / cols * 5, 0.015))
    n = rows + 1 + hang
    for c in range(cols):
        for r in range(n - 1):
            a, b = c * n + r, (c + 1) * n + r
            if r >= rows:  # the hanging rows only where the hair is long on both sides
                both = all(abs((c2 / cols * 360 + 180) % 360 - 180) > 66 for c2 in (c, c + 1))
                if not (both and drop):
                    continue
            faces.append((a, a + 1, b + 1, b))
    if tail:
        p, d = surface(math.pi, math.radians(78))
        root = p + d * 0.02
        path = [root + Vector(o) for o in ((0, -0.012, 0.004), (0, 0.035, -0.002), (0, 0.052, -0.06), (0, 0.048, -0.13),
                                           (0, 0.036, -0.20), (0, 0.030, -0.245))]
        radius = (0.016, 0.029, 0.034, 0.030, 0.019, 0.006)
        def spline(a, i, t):
            p0, p1, p2, p3 = (a[min(max(i + k, 0), len(a) - 1)] for k in (-1, 0, 1, 2))
            return (p1 * 2 + (p2 - p0) * t + (p0 * 2 - p1 * 5 + p2 * 4 - p3) * t * t + (p1 * 3 - p0 - p2 * 3 + p3) * t ** 3) * 0.5

        spans = [(i, k / 4) for i in range(len(path) - 1) for k in range(4)] + [(len(path) - 2, 1.0)]
        radius = [spline([Vector((r, 0, 0)) for r in radius], i, t).x for i, t in spans]
        path = [spline(path, i, t) for i, t in spans]
        seg, base = 14, len(verts)
        for i, (p, r) in enumerate(zip(path, radius)):
            along = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            side = Vector((1, 0, 0))
            up = along.cross(side).normalized()
            for k in range(seg + 1):
                a = k / seg * 2 * math.pi
                verts.append(p + side * math.cos(a) * r * 1.15 + up * math.sin(a) * r * 0.75)
                uvs.append((k / seg * 2, 1 - i / (len(path) - 1) * 0.985))
        for i in range(len(path) - 1):
            for k in range(seg):
                a = base + i * (seg + 1) + k
                faces.append((a, a + 1, a + seg + 2, a + seg + 1))
    me = bpy.data.meshes.new("hair")
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new()
    for poly in me.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            layer.data[li].uv = uvs[me.loops[li].vertex_index]
    me.materials.append(hair_material())
    ob = bpy.data.objects.new("hair", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def hair(sex):
    fresh()
    parts = load(f"player_{sex}")
    rig = next(o for o in parts if o.type == "ARMATURE")
    body = next(o for o in parts if base_name(o) == "body")
    apply_shape(body, NATURAL[sex])
    if sex == "f":
        natural_face(body, rig, sex)
    eyes = next(o for o in parts if base_name(o) == "eyes")
    pts = [eyes.matrix_world @ v.co for v in eyes.data.vertices]
    eye_z, front = sum(p.z for p in pts) / len(pts), min(p.y for p in pts) - 0.004
    head = rig.data.bones["Head"].head_local.copy()
    for m in body.modifiers:
        m.show_viewport = False
    for style, spec in HAIR[sex].items():
        print("hair", sex, style)
        ob = grow_hair(body, eye_z, front, spec)
        ob.data.transform(Matrix.Translation(-head))
        ob.name = ob.data.name = f"H_{style}"
        export(os.path.join(OUT, f"npc_hair_{sex}_{style[5:].lower()}.glb"), [ob])
        bpy.data.objects.remove(ob)


if "--hair-only" not in argv:
    for n in (ONLY.split(",") if ONLY else PEOPLE):
        if n in PEOPLE:
            person(n)
if "--no-hair" not in argv and not ONLY:
    for sex in HAIR:
        hair(sex)
