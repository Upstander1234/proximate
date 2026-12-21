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
at = Vector((0, 0, 1.5 if os.environ.get("ZOOM") else 0.85))
dist = 1.6 if os.environ.get("ZOOM") else 4.3
_a = math.radians(float(os.environ.get("ANGLE", "12")))
pos = at + Vector((-math.sin(_a) * dist, -math.cos(_a) * dist, 0.15))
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
scene.render.resolution_x, scene.render.resolution_y = (700, 800) if os.environ.get("ZOOM") else (400, 900)
HAIR = sys.argv[sys.argv.index("--") + 3:]
SHAPE = dict((k, float(v)) for k, v in (p.split("=") for p in os.environ.get("SHAPE", "").split(",") if p))
ONLY = os.environ.get("ONLY", "").split(",")
ANGLE = math.radians(float(os.environ.get("ANGLE", "12")))
ZOOM = os.environ.get("ZOOM")
for o in scene.objects:
    if o.name.startswith("H_"):
        o.hide_render = o.name != f"H_{HAIR[0] if HAIR else 'braid'}"
        o.hide_viewport = o.hide_render
import bmesh

skins = [o for o in scene.objects if o.type == "MESH" and o.name.startswith(("body", "base_"))]
originals, hidden_for = {}, {}
for o in scene.objects:  # apply the slider setting to every mesh, then drop the keys so copies can be edited
    keys = o.type == "MESH" and o.data.shape_keys
    if keys:
        base = [k.co.copy() for k in keys.key_blocks[0].data]
        moved = list(base)
        for name_, val in SHAPE.items():
            if name_ in keys.key_blocks:
                moved = [c + (k.co - b) * val for c, k, b in zip(moved, keys.key_blocks[name_].data, base)]
        o.shape_key_clear()
        for v, c in zip(o.data.vertices, moved):
            v.co = c
for o in skins:
    originals[o] = o.data
for k, name in enumerate(SPEC):
    for o in skins:  # the same triangles the game leaves out
        o.data = originals[o].copy()
        uv = o.data.uv_layers[-1]
        bm = bmesh.new()
        bm.from_mesh(o.data)
        layer = bm.loops.layers.uv[uv.name]
        gone = [f for f in bm.faces if all((int(round(l[layer].uv.x)) >> k) & 1 for l in f.loops)]
        bmesh.ops.delete(bm, geom=gone, context="FACES")
        bm.to_mesh(o.data)
        bm.free()
        hidden_for.setdefault(o, {})[k] = o.data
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
                if (not hit[0] and z > 0.5 * H) or (hit[0] and hit[4].name.startswith("body")):
                    bare += 1
    print("COVER", name, bare)
    if os.environ.get("POKE"):  # what shows through over the bust, on a 3 mm grid
        seen = {}
        for i in range(-45, 46):
            for j in range(20):
                if abs(i) < 12:
                    continue
                z = (0.69 + 0.065 * j / 19) * H
                hit = scene.ray_cast(dg, Vector((i * 0.003, -2, z)), Vector((0, 1, 0)))
                if hit[0] and not hit[4].name.startswith((f"G_{name}_", "H_")):
                    key = hit[4].name
                    seen.setdefault(key, []).append((round(i * 0.003, 3), round(z / H, 3), round(hit[1].y, 3)))
        for key, pts in seen.items():
            print("POKE", name, key, len(pts), pts[:4])
    if bare:
        continue
    scene.render.filepath = os.path.join(out, f"{name}.png")
    bpy.ops.render.render(write_still=True)
