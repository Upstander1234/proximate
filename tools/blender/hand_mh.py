# The player's gloved hand, cut from the CC0 MakeHuman base mesh.
#   blender -b -P tools/blender/hand_mh.py -- --src <dir with base.obj>
# Writes public/models/glove_hand.json for src/sim3d/people/handsOn.js, which skins it itself from the
# same 20 bone directions the finger poses use. Frame (right hand, palm down): +z wrist to middle
# knuckle, +x toward the little finger, +y out of the back of the hand. Meters, wrist at z = -0.06.
import json
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = sys.argv[sys.argv.index("--src") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

V, faces, joints, group = [], [], {}, None
for line in open(os.path.join(SRC, "base.obj")):
    p = line.split()
    if not p:
        continue
    if p[0] == "v":
        x, y, z = map(float, p[1:4])
        V.append(Vector((x, -z, y)) * 0.1)
    elif p[0] == "g":
        group = p[1]
    elif p[0] == "f":
        ids = [int(c.split("/")[0]) - 1 for c in p[1:]]
        if group == "body":
            faces.append(ids)
        elif group.startswith("joint-r-"):
            joints.setdefault(group[8:], set()).update(ids)
J = {k: sum((V[i] for i in s), Vector()) / len(s) for k, s in joints.items()}

wrist = J["hand"]
z = (J["finger-3-1"] - wrist).normalized()
across = J["finger-5-1"] - J["finger-2-1"]
x = (across - z * across.dot(z)).normalized()
y = x.cross(z)  # dorsal of a right hand (Blender is right-handed)


def local(p):
    d = p - wrist
    return Vector((d.dot(x), d.dot(y), d.dot(z) - 0.06))


# The 20 bones in HAND_POSES order, then the forearm that stays with the wrist.
BONES = [(wrist, J["finger-1-1"])] + [(J[f"finger-1-{i}"], J[f"finger-1-{i + 1}"]) for i in (1, 2, 3)]
for f in (2, 3, 4, 5):
    BONES += [(wrist, J[f"finger-{f}-1"])] + [(J[f"finger-{f}-{i}"], J[f"finger-{f}-{i + 1}"]) for i in (1, 2, 3)]
BONES = [(local(a), local(b)) for a, b in BONES]
BONES.append((Vector((0, 0, -0.16)), Vector((0, 0, -0.06))))

near = [i for i, f in enumerate(faces) if all((V[v] - wrist).length < 0.26 and local(V[v]).z > -0.108 for v in f)]
used = sorted({v for i in near for v in faces[i]})
remap = {v: n for n, v in enumerate(used)}
me = bpy.data.meshes.new("hand")
me.from_pydata([local(V[v]) for v in used], [], [[remap[v] for v in faces[i]] for i in near])
ob = bpy.data.objects.new("hand", me)
scene.collection.objects.link(ob)

arm = bpy.data.armatures.new("a")
rig = bpy.data.objects.new("a", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for i, (a, b) in enumerate(BONES):
    e = arm.edit_bones.new(f"b{i:02d}")
    e.head, e.tail = a, b
bpy.ops.object.mode_set(mode="OBJECT")
ob.select_set(True)
bpy.ops.object.parent_set(type="ARMATURE_AUTO")

# One subdivision for a smooth glove; vertex weights come through it.
bpy.context.view_layer.objects.active = ob
m = ob.modifiers.new("s", "SUBSURF")
m.levels = 1
bpy.ops.object.modifier_move_to_index(modifier="s", index=0)
bpy.ops.object.modifier_apply(modifier="s")

names = [g.name for g in ob.vertex_groups]
pos, skin = [], []
for v in ob.data.vertices:
    w = sorted(((g.weight, int(names[g.group][1:])) for g in v.groups if g.weight > 0.01), reverse=True)[:3]
    assert w, "unweighted vertex"
    t = sum(a for a, _ in w)
    pos += [round(c, 5) for c in v.co]
    skin.append([[b, round(a / t, 3)] for a, b in w])
tris = []
for p in ob.data.polygons:
    q = list(p.vertices)
    for k in range(1, len(q) - 1):
        tris += [q[0], q[k], q[k + 1]]
out = os.path.join(ROOT, "public", "models", "glove_hand.json")
json.dump({"pos": pos, "tris": tris, "skin": skin,
           "bones": [[[round(c, 5) for c in a], [round(c, 5) for c in b]] for a, b in BONES[:20]]},
          open(out, "w"), separators=(",", ":"))
print("wrote", out, len(skin), "verts", os.path.getsize(out), "tip", [round(c, 3) for c in BONES[11][1]])
