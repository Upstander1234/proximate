# Every hair style from the front, side and rear: blender -b -P tools/blender/preview_hair.py -- <glb> <out dir>
# LIGHT=warm renders with a low, warm key from the side instead. STYLES=a,b limits the styles.
import math
import os
import sys

import bpy
from mathutils import Vector

glb, out = sys.argv[sys.argv.index("--") + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
styles = sorted({o.name.split(".")[0][2:] for o in scene.objects if o.name.startswith("H_")})
if os.environ.get("STYLES"):
    styles = os.environ["STYLES"].split(",")
for o in scene.objects:
    if o.name.startswith(("lids", "Ico")) or (o.name.startswith("G_") and not o.name.startswith("G_tshirtjeans_")):
        o.hide_render = True
import bmesh

SHIRT = 2  # tshirtjeans is the third outfit in outfits.json
for o in scene.objects:
    if o.type == "MESH" and o.name.startswith(("body", "base_")):
        o.shape_key_clear()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        layer = bm.loops.layers.uv[o.data.uv_layers[-1].name]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all((int(round(l[layer].uv.x)) >> SHIRT) & 1 for l in f.loops)], context="FACES")
        bm.to_mesh(o.data)
        bm.free()
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.data.lens = 85
scene.camera = cam
warm = os.environ.get("LIGHT") == "warm"
for e, rot, color in (((4.5, (1.35, 0, -1.4), (1, 0.68, 0.45)), (0.25, (1.2, 0, 2.0), (0.6, 0.7, 1))) if warm else
                      ((3.0, (0.9, 0, -0.5), (1, 1, 1)), (1.2, (1.2, 0, 1.0), (1, 1, 1)), (1.4, (1.0, 0, 3.14), (1, 1, 1)))):
    L = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    L.data.energy, L.data.color, L.rotation_euler = e, color, rot
    scene.collection.objects.link(L)
w = bpy.data.worlds.new("w")
scene.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.08, 0.06, 0.07, 1) if warm else (0.3, 0.32, 0.35, 1)
engines = [i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items]
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 300, 380
H = max((o.matrix_world @ Vector(c)).z for o in scene.objects if o.name.startswith("body") for c in o.bound_box)
for m in bpy.data.materials:  # a mid brown, so shape and shading show
    if m.name.startswith("MH_Hair") and m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == "MIX":
                n.inputs[7].default_value = (0.09, 0.045, 0.025, 1)
            if n.type == "MATH" and n.operation == "MULTIPLY":
                pass
        b = m.node_tree.nodes.get("Principled BSDF")
        if b and not b.inputs["Base Color"].is_linked:
            b.inputs["Base Color"].default_value = (0.09, 0.045, 0.025, 1)
for style in styles:
    for o in scene.objects:
        if o.name.startswith("H_"):
            o.hide_render = o.name.split(".")[0] != f"H_{style}"
    for tag, deg in (("0", 12), ("90", 92), ("180", 180)):
        at = Vector((0, 0, H - 0.22))
        a = math.radians(deg)
        cam.location = at + Vector((-math.sin(a) * 1.75, -math.cos(a) * 1.75, 0.08))
        cam.rotation_euler = (at - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out, f"{style}_{tag}.png")
        bpy.ops.render.render(write_still=True)
