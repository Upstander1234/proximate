# Regrow hair styles on an exported player model, for working on the groom without the MakeHuman source
# folder that patient_mh.py needs. The body and eyes in public/models/player_<sex>.glb already carry the
# base-figure proportions (hair_shapes.py, after the hair is grown); they are taken back to the shape the
# hair is grown on, the styles are grown by the same code as a full build, the proportions are put on the
# hair as the build does, and each style is written as public/models/player_<sex>_hair_<style>.glb.
#   blender -b -P tools/blender/hair_glb.py -- <sex f|m> <style,style|all> [out dir] [--blend dev.blend]
# With --blend, the unshaped body is also saved for tools/blender/hair_dev.py.
import math  # noqa: F401  (hair_shapes.py, run below, uses these)
import os
import random  # noqa: F401
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
SEX, which = argv[0], argv[1]
OUT = argv[2] if len(argv) > 2 and not argv[2].startswith("--") else os.path.join(ROOT, "public", "models")
BLEND = argv[argv.index("--blend") + 1] if "--blend" in argv else None
NAME = "player"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", f"player_{SEX}.glb"))
scene = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type == "MESH" and (o.name.startswith(("G_", "base_", "shoes")) or o.name in ("lids", "pupils", "brows", "lashes")
                             or (not o.data.materials and o.parent is None)):
        bpy.data.objects.remove(o)
body = bpy.data.objects["body"]
rig = bpy.data.objects["Rig"]
arm_data = rig.data
eyes_ob = bpy.data.objects["eyes"]
# The female head is natural (natural_face.py), so hair grows straight on it; only the body takes the game's
# NATURAL shape (ui/customize.js), for long hair to rest on. The male keeps the build's proportions.
NATURAL = {"build": 0.6, "waist": 0.9, "hips": -0.15, "chest": -0.2, "shoulders": 0.45}
if SEX == "f" and body.data.shape_keys:
    keys = body.data.shape_keys.key_blocks
    shaped_co = [v.co.copy() for v in keys[0].data]
    for k, amount in NATURAL.items():
        if k in keys:
            shaped_co = [c + (keys[k].data[i].co - keys[0].data[i].co) * amount for i, c in enumerate(shaped_co)]
for o in (body, eyes_ob):  # the rest shape, with no customization slider on
    if o.data.shape_keys:
        o.shape_key_clear()
if SEX == "f":
    for v, c in zip(body.data.vertices, shaped_co):
        v.co = c

# What garments.py defines and hair_shapes.py reads.
me = body.data
co = [v.co.copy() for v in me.vertices]
H = max(c.z for c in co)
joint = {b.name: b.head_local.copy() for b in arm_data.bones}
src = open(os.path.join(ROOT, "tools", "blender", "hair_shapes.py")).read()
eyes = eyes_ob.data.vertices

# The proportions code (field, soften, BASE_SHAPE), to take the body back to the shape hair is grown on.
a = src.index("# --- proportions and shape keys")
b = src.index('if SEX == "f":\n    brows')
EY = sum(v.co.z for v in eyes) / len(eyes)  # soften() reads the eye height of the grown-on shape; see below
exec(src[a:b])


def weights(ob):
    names = [g.name for g in ob.vertex_groups]
    return [{names[g.group]: g.weight for g in v.groups} for v in ob.data.vertices]


def shaped(p, w):
    q = p + sum((field(p, w, k) * s for k, s in BASE_SHAPE.items()), Vector())
    return q


def unshape(ob):
    for v, w in zip(ob.data.vertices, weights(ob)):
        target = v.co.copy()
        p = target.copy()
        for _ in range(30):  # fixed point: the field is smooth and small, so this converges fast
            p = p + (target - shaped(p, w))
        v.co = p


if SEX == "m":
    unshape(eyes_ob)
EY = sum(v.co.z for v in eyes) / len(eyes)
if SEX == "m":
    unshape(body)
co = [v.co.copy() for v in me.vertices]
if BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)

styles = None if which == "all" else which.split(",")
os.environ["HAIR_ONLY"] = "" if styles is None else ",".join(styles)
exec(src[:src.index('print("hair styles"')])

# Put the proportions on the hair as the build does (hair is weighted to the head alone).
for ob in [o for o in scene.objects if o.name.startswith("H_")]:
    w = {"Head": 1.0}
    for v in ob.data.vertices if SEX == "m" else []:
        v.co = shaped(v.co.copy(), w)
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
    hout = os.path.join(OUT, f"{NAME}_{SEX}_hair_{solo.name[2:]}.glb")
    bpy.ops.export_scene.gltf(filepath=hout, export_format="GLB", export_yup=True, export_image_format="AUTO", use_selection=True,
                              export_animations=False, export_skins=False, export_morph=False)
    print("wrote", hout, os.path.getsize(hout))
    bpy.data.objects.remove(solo)
