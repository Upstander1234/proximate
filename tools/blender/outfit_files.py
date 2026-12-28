# The outfits in outfits_more.json, each in its own file, cut from an exported player model. Every outfit in
# outfits.json is built into the player model itself (patient_mh.py --player, garments.py); that file is near
# the 25 MiB a file Cloudflare serves, and its cover masks hold one bit per outfit in one float (24 at most),
# so the rest of the wardrobe goes to public/models/player_<body>_outfit_<id>.glb, loaded when worn
# (src/sim3d/people/playerOutfit.js), and a second cover mask, "hide2", is added to the player model.
#
#   python -m venv v && v/bin/pip install bpy pillow numpy
#   python tools/blender/outfit_textures.py /tmp/tex tools/blender/outfits_more.json
#   v/bin/python tools/blender/outfit_files.py -- --body f --textures /tmp/tex [--only a,b] [--preview /tmp/out] [--no-body]
#
# The garments are cut by garments.py's own code (the same cut, ease, drape and fold fixes), read out of that file
# so it stays the one copy; margin() and neckline() are extended here for the cuts outfits_more.json adds:
#   pants: rise, length and brief (shorts, briefs); top: neck turtle, mandarin, halter, offshoulder, bib; sleeveFrom (an
#   arm left bare at the shoulder); open (a jacket's front left open this many meters either side of the middle).
# Body sliders: each garment gets the body's shape keys, from the skin it lies on.
import base64
import json
import math
import os
import struct
import sys

import bpy  # first: bmesh and mathutils come with it
import bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
SEX = opt("--body", "f")
TEXTURES = opt("--textures")
ONLY = set(filter(None, (opt("--only") or "").split(",")))
PREVIEW = opt("--preview")
SRC = os.path.join(ROOT, "public", "models", f"player_{SEX}.glb")
MORE = {k: v for k, v in json.load(open(os.path.join(ROOT, "tools", "blender", "outfits_more.json"))).items() if not k.startswith("_")}
NAMES = list(MORE)
# Bit order of the hide2 mask: index j is bit j of u (j < 24) or bit j - 24 of v. It holds 48 outfits, so an
# outfit marked "cover": "file" carries its cover mask in its own file instead (the player model is not
# re-exported for it; build it with --no-body). New outfits should be marked so.
MASKED = [n for n in NAMES if MORE[n].get("cover") != "file"]
assert len(MASKED) <= 48, "hide2 holds 48 outfits; mark the new one \"cover\": \"file\""
assert NAMES[:len(MASKED)] == MASKED, "outfits that carry their own cover come after the masked ones"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=SRC)
for o in list(bpy.data.objects):
    if o.type == "MESH" and not o.data.materials and o.parent is None:  # the importer's bone display shape
        bpy.data.objects.remove(o)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm_data = rig.data
real_body = bpy.data.objects["body"]
for o in (rig, real_body):
    assert o.matrix_world.is_identity or all(abs(a - b) < 1e-6 for r1, r2 in zip(o.matrix_world, rig.matrix_world) for a, b in zip(r1, r2)), o.name

# The exported body is split along its UV seams; garments.py wants one connected surface. Weld a copy.
body = real_body.copy()
body.data = real_body.data.copy()
body.name = "body_welded"
scene.collection.objects.link(body)
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(body.data)
bm.free()
body.data.update()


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
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    return m


# garments.py's code, from the body sampling through the skirt and hood builders: not its body edits (already
# in the exported model), not its base layer or its outfit loop (outfits.json lives in the player model).
src = open(os.path.join(ROOT, "tools", "blender", "garments.py")).read()
a, b = src.index("co = [v.co.copy() for v in me.vertices]"), src.index("# A plain base layer")
me = body.data
G = dict(globals())
# One change to that code, for these outfits only: the front drape leaves the arm alone. On the exported
# model it reached the inside of the upper arm (in front, within 16.5 cm of the middle) and bridged it to the
# chest, which hung a flap of cloth across each armpit, worst on the broader body.
DRAPE = "            w = (ss(0.62, 0.66, p.z / H) * ss(0.81, 0.775, p.z / H) * ss(0.165, 0.135, abs(p.x))\n"
assert src.count(DRAPE) == 1, "garments.py's drape weight moved: update outfit_files.py"
ARMISH = "            w *= 1 - min(1.0, sum(x for k, x in verts[i][2].items() if k.startswith(('UpperArm', 'LowerArm', 'Hand'))) * 2)\n"
body_src = src[a:b].replace(DRAPE + "                 * ss(-0.05, 0.25, -n.y))\n", DRAPE + "                 * ss(-0.05, 0.25, -n.y))\n" + ARMISH)
assert body_src != src[a:b], "drape patch did not apply"
exec(compile("from mathutils.bvhtree import BVHTree\n" + body_src, "garments.py", "exec"), G)
ss, joint, ARM, co, nrm, main, H, SHOULDER_X = (G[k] for k in ("ss", "joint", "ARM", "co", "nrm", "main", "H", "SHOULDER_X"))
base_neckline = G["neckline"]


def neckline(kind, x, front):
    a = abs(x)
    if kind == "turtle":
        return 0.872
    if kind == "mandarin":
        return 0.858 - 0.004 * ss(0.03, 0.06, a)
    if kind == "halter":   # high round the neck, cut away to the armhole
        return (0.858 - 0.12 * ss(0.04, 0.095, a)) if front else 0.70
    if kind == "offshoulder":
        return 0.772
    if kind == "bib":      # a square bib at the front, low at the sides and back (straps are added in margin)
        return 0.64 + 0.115 * ss(0.098, 0.085, a) if front else 0.64
    return base_neckline(kind, x, front)


def margin(part, i):
    z, x, front = co[i].z, co[i].x, nrm[i].y < 0
    a, bone = abs(x), main[i]
    if part["kind"] == "pants":
        if ARM[i] is not None or bone in ("Head", "Neck"):
            return -0.1
        low = part.get("length", 0.055) * H
        if part.get("brief"):  # a brief's leg opening rises toward the hip
            low += 0.5 * max(0.0, a - 0.03)
        return min(z - low, part.get("rise", 0.61) * H - z)
    if part["kind"] == "skirt" or bone == "Head":
        return -0.1
    sleeve, frm = part["sleeve"], part.get("sleeveFrom", 0)
    if ARM[i] is not None and sleeve > 0:
        return (min(sleeve - ARM[i], ARM[i] - frm) if frm > 0 else sleeve - ARM[i]) * 0.55
    if ARM[i] is not None and (ARM[i] > 0.14 or sleeve <= 0):
        return -0.03
    kind = part.get("neck", "crew")
    body_ = min(z - part.get("hem", 0.56) * H, neckline(kind, x, front) * H - z)
    if sleeve <= 0:
        hole = math.hypot((a - SHOULDER_X - 0.012) / 0.035, (z - 0.792 * H) / 0.072) - 1
        body_ = min(body_, hole * 0.035, SHOULDER_X + 0.012 - a)
    if kind in ("strap", "bib"):
        body_ = max(body_, min(0.021 - abs(a - 0.082), 0.842 * H - z, z - 0.6 * H))
    if part.get("open") and front:
        body_ = min(body_, a - part["open"])
    if kind == "offshoulder" and sleeve > 0:  # the arm is bare where the sleeve has not started
        body_ = min(body_, SHOULDER_X - 0.01 - a)
    return body_


G["neckline"], G["margin"] = neckline, margin
G["rig"], G["scene"] = rig, scene

# Shape keys: each garment vertex moves as the skin nearest it does.
keys = [k.name for k in real_body.data.shape_keys.key_blocks[1:]]
wk = body.data.shape_keys.key_blocks
deltas = {k: [wk[k].data[i].co - wk[0].data[i].co for i in range(len(co))] for k in keys}
kd = KDTree(len(co))
for i, c in enumerate(co):
    kd.insert(c, i)
kd.balance()


def shape(ob):
    ob.shape_key_add(name="Basis")
    near = []
    for v in ob.data.vertices:
        hits = kd.find_n(v.co, 4)
        w = [1 / max(1e-4, d) for _, _, d in hits]
        near.append([(i, x / sum(w)) for (_, i, _), x in zip(hits, w)])
    for k in keys:
        sk = ob.shape_key_add(name=k)
        sk.value = 0  # (newer Blender starts a key at 1, which is written to the file as the default shape)
        for v, ns in zip(ob.data.vertices, near):
            sk.data[v.index].co = v.co + sum((deltas[k][i] * x for i, x in ns), Vector())


ARM_BONES = ("UpperArm", "LowerArm", "Hand")

# polish.py's pant-leg pass, the one the built-in outfits had: legs stopped 2 cm under the sock top and
# left the sock showing; it carries each leg down over the sock to rest on the shoe, with weights and shape
# keys from the sock. Read out of polish.py (up to the line that runs it) so it stays the one copy.
_pol = open(os.path.join(ROOT, "tools", "blender", "polish.py")).read()
_pol = _pol[:_pol.index("\np_pants()\n")]
PG = {}
exec(compile(_pol, "polish.py", "exec"), PG)


def to_shoes(obs, parts):
    """Full-length pant legs (not shorts or briefs) down to the shoe."""
    PG["P_"] = {o.name: o for o in bpy.data.objects}
    PG["P_PANTS"] = [ob for ob, part in zip(obs, parts) if part["kind"] == "pants" and part.get("length", 0.055) < 0.2]
    if PG["P_PANTS"]:
        PG["p_pants"]()


def fit_shoulders(ob, part):
    """Sleeves and shoulders sit close to the skin. At the full ease (up to 2.2 cm) the cloth stood off the
    shoulder cap and the upper arm all round, which read as padded shoulders on the broader body. There the
    gap is brought down to 8 mm plus a third of the rest of the ease, so a jacket still sits outside the
    top under it (their order is kept: a larger ease still stands further out)."""
    if part["kind"] != "top" or part["sleeve"] <= 0:
        return
    ease = part.get("ease", 0.012)
    lim = 0.008 + 0.3 * max(0.0, ease - 0.008)
    names = [g.name for g in ob.vertex_groups]
    tree = G["skin_tree"]
    for v in ob.data.vertices:
        arm = sum(g.weight for g in v.groups if names[g.group].startswith(ARM_BONES))
        shoulder = ss(0.72, 0.76, v.co.z / H) * ss(0.10, 0.13, abs(v.co.x))
        k = max(min(1.0, arm * 2), shoulder)
        if k <= 0:
            continue
        hit, _, _, _ = tree.find_nearest(v.co, 0.12)
        if hit is None:
            continue
        off = v.co - hit
        d = off.length
        if d > lim:
            v.co = hit + off.normalized() * (d - (d - lim) * k)
    ob.data.update()


def open_skirt(ob, half):
    """A coat's skirt: its front left open this many meters either side of the middle, with a straight edge."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    mid = joint["Hips"].y
    inside = lambda v: v.co.y < mid and abs(v.co.x) < half
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(inside(v) for v in f.verts)], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    for v in bm.verts:
        if inside(v):
            v.co.x = math.copysign(half, v.co.x)
    bm.to_mesh(ob.data)
    bm.free()


ring0 = G["ring"]


def build(outfit):
    obs, kinds = [], []
    # Under an open jacket nothing is draped: a draped inner top bridges the
    # bust and pokes through where the jacket's open front stays close.
    plain = any(p.get("open") for p in MORE[outfit]["parts"])
    for i, part in enumerate(MORE[outfit]["parts"]):
        m = mat(f"G_{outfit}_{i}", os.path.join(TEXTURES, f"{outfit}_{i}.jpg"), rough=0.85)
        m.use_backface_culling = False
        name = f"G_{outfit}_{i}"
        own = MORE[outfit].get("cover") == "file"  # (only these: an older skirt's "ease" was never read)
        more = part.get("ease", 0.014) - 0.014 if own and part["kind"] == "skirt" else 0
        G["ring"] = lambda z, ease, more=more: ring0(z, ease + more)
        # So is a shirt worn under another top: draped, it came through the one over it at the sides.
        under = own and part["kind"] == "top" and any(p["kind"] == "top" for p in MORE[outfit]["parts"][i + 1:])
        ob = (G["skirt"] if part["kind"] == "skirt" else G["shell"])(("base" + name) if plain or under else name, part, m)
        if part["kind"] == "skirt" and part.get("open"):
            open_skirt(ob, part["open"])
        ob.name = ob.data.name = name
        fit_shoulders(ob, part)
        obs.append(ob)
        kinds.append(part)
        if part.get("hood"):
            obs.append(G["hood"](f"G_{outfit}_hood", part, m))
            kinds.append({"kind": "hood"})
    for ob in obs:
        shape(ob)
    to_shoes(obs, kinds)
    return obs


def export(objs, path, **kw):
    for o in scene.objects:
        o.select_set(o in objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_image_format="AUTO",
                              use_selection=True, export_animations=False, export_morph_normal=False, **kw)
    print("wrote", path, os.path.getsize(path))


# What an outfit that carries its own cover mask hides: one bit per vertex of the player model's body and base
# layer, in the order the file holds them (read from the .glb itself, which is what the game loads).
def player_points():
    raw = open(SRC, "rb").read()
    n = int.from_bytes(raw[12:16], "little")
    doc, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    out = {}
    for node in doc["nodes"]:
        if node.get("name") in ("body", "base_0", "base_1") and "mesh" in node:
            acc = doc["accessors"][doc["meshes"][node["mesh"]]["primitives"][0]["attributes"]["POSITION"]]
            view = doc["bufferViews"][acc["bufferView"]]
            off, step = view.get("byteOffset", 0) + acc.get("byteOffset", 0), view.get("byteStride", 12)
            pts = [struct.unpack_from("<3f", blob, off + i * step) for i in range(acc["count"])]
            out[node["name"]] = [kd.find(Vector((x, -z, y)))[1] for x, y, z in pts]  # glTF y up to Blender z up
    return out


def own_cover(outfit):
    masks = {}
    for name, near in PLAYER.items():
        bits = bytearray((len(near) + 7) // 8)
        for i, p in enumerate(near):
            inside = 0.018 if name == "body" or abs(co[p].x) <= 0.1 else -0.012  # as for hide2 below
            if any(covered(p, part, inside) for part in MORE[outfit]["parts"]):
                bits[i >> 3] |= 1 << (i & 7)
        masks[name] = base64.b64encode(bytes(bits)).decode("ascii")
    return masks


def covered(p, part, inside):
    if part["kind"] == "skirt":
        if part.get("open"):  # an open coat: what it hangs over is dressed already, or shows
            return False
        return ARM[p] is None and (part["hem"] + 0.035) * H < co[p].z < 0.6 * H
    return margin(part, p) > inside


def render(objs, path):
    """A front view, Cycles on the CPU: the garments, the body and its hidden skin."""
    if scene.camera:  # set up once: lights added on every call would brighten each render more
        return shoot(objs, path)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.data.lens = 80
    scene.camera = cam
    cam.location = (0.45, -3.9, 0.92)
    cam.rotation_euler = (Vector((0, 0, 0.88)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    for e, rot in ((3.0, (0.8, 0, -0.5)), (1.4, (1.1, 0, 0.9))):
        L = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        L.data.energy, L.rotation_euler = e, rot
        scene.collection.objects.link(L)
    if not scene.world:
        scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.3, 0.32, 0.35, 1)
    scene.render.engine = "CYCLES"
    scene.cycles.device, scene.cycles.samples = "CPU", 12
    scene.render.resolution_x, scene.render.resolution_y = 420, 900
    shoot(objs, path)


def shoot(objs, path):
    for o in scene.objects:
        if o.type == "MESH":
            o.hide_render = not (o in objs or o is real_body or o.name in ("brows", "eyes", "shoes01"))
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


PLAYER = player_points()
# Every garment for the cover masks; the files only for the outfits asked for.
made = {}
for outfit in NAMES:
    if ONLY and outfit not in ONLY:
        continue
    obs = build(outfit)
    made[outfit] = obs
    out = os.path.join(ROOT, "public", "models", f"player_{SEX}_outfit_{outfit}.glb")
    extras = MORE[outfit].get("cover") == "file"
    if extras:
        obs[0]["cover"] = own_cover(outfit)
    export([rig] + obs, out, export_skins=True, export_morph=True, **({"export_extras": True} if extras else {}))
    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        render(obs, os.path.join(PREVIEW, f"{SEX}_{outfit}.png"))
    for ob in obs:
        ob.hide_set(True)


if "--no-body" not in argv:
    # hide2 on the body and the base layer: bit j for outfits_more.json outfit j, as garments.py does for outfits.json.
    def bits(p, inside):
        u = v = 0
        for j, name in enumerate(MASKED):
            if any(covered(p, part, inside) for part in MORE[name]["parts"]):
                if j < 24:
                    u |= 1 << j
                else:
                    v |= 1 << (j - 24)
        return u, v
    on_body = [bits(i, 0.018) for i in range(len(co))]
    on_under = [bits(i, -0.012 if abs(co[i].x) > 0.1 else 0.018) for i in range(len(co))]
    for ob in [real_body] + [o for o in scene.objects if o.name.startswith("base_")]:
        layer = ob.data.uv_layers.new(name="hide2")
        table = on_body if ob is real_body else on_under
        for loop in ob.data.loops:
            p = kd.find(ob.data.vertices[loop.vertex_index].co)[1]
            u, v = table[p]
            layer.data[loop.index].uv = (u, 1 - v)  # the glTF exporter writes 1 - v: this stores v itself
    # Back to the player model as it was, plus the new mask (repolish.py's export settings).
    for ob in [body] + [o for obs in made.values() for o in obs]:
        bpy.data.objects.remove(ob)
    for o in scene.objects:
        o.hide_set(False)
        o.select_set(False)
    out = os.path.join(ROOT, "public", "models", f"player_{SEX}.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_image_format="AUTO",
                              export_animations=False, export_morph_normal=False)
    print("wrote", out, os.path.getsize(out))
