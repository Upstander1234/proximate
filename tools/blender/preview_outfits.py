# Render each outfit of a player model: blender -b -P tools/blender/preview_outfits.py -- <glb> <out dir>
import json
import math
import os
import sys

import bpy
from mathutils import Vector

glb, out = sys.argv[sys.argv.index("--") + 1:][:2]  # optional third: hair style
SPEC = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "outfits.json")))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
for o in scene.objects:
    if o.name.startswith(("lids", "Ico")):
        o.hide_render = True
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.data.lens = 85
scene.camera = cam
pos, at = Vector((-0.9, -4.2, 1.1)), Vector((0, 0, 0.85))
cam.location = pos
cam.rotation_euler = (at - pos).to_track_quat("-Z", "Y").to_euler()
for e, rot in ((3.0, (0.9, 0, -0.5)), (1.0, (1.2, 0, 1.0))):
    L = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    L.data.energy, L.rotation_euler = e, rot
    scene.collection.objects.link(L)
w = bpy.data.worlds.new("w")
scene.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.3, 0.32, 0.35, 1)
engines = [i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items]
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 400, 900
HAIR = sys.argv[sys.argv.index("--") + 3:]
for o in scene.objects:
    if o.name.startswith("H_"):
        o.hide_render = o.name != f"H_{HAIR[0] if HAIR else 'braid'}"
        o.hide_viewport = o.hide_render
for name in SPEC:
    for o in scene.objects:
        if o.name.startswith("G_"):
            o.hide_render = not o.name.startswith(f"G_{name}_")
        if not o.name.startswith("H_"):
            o.hide_viewport = o.hide_render
    # Nothing is rendered until every ray at the chest and hips meets cloth before skin.
    dg = bpy.context.evaluated_depsgraph_get()
    H = max((o.matrix_world @ Vector(c)).z for o in scene.objects if o.name.startswith("body") for c in o.bound_box)
    bare = 0
    for i in range(-9, 10):
        for band in ((0.69, 0.76), (0.46, 0.53)):
            for j in range(8):
                z = (band[0] + (band[1] - band[0]) * j / 7) * H
                hit = scene.ray_cast(dg, Vector((i * 0.01, -2, z)), Vector((0, 1, 0)))
                if hit[0] and hit[4].name.startswith("body"):
                    bare += 1
    print("COVER", name, bare)
    if bare:
        continue
    scene.render.filepath = os.path.join(out, f"{name}.png")
    bpy.ops.render.render(write_still=True)
