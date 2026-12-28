# Zero-To-Hero story scene: the hospital ambulance bay (2D screen public/assets/backgrounds/life/hospital_bay.jpg).
#   blender -b -P tools/blender/story_hospital_bay.py -- [--preview out.png]
# Writes public/models/story/hospital_bay.glb. Two Type III ambulances (the game's own public/models/ambulance_type3.glb,
# about 6.3 m long) parked nose in under a covered bay, two cots, support posts, glass wall, doors. Bay 14 x 12 x 4 m.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, ROOT, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, tube  # noqa: E402

reset_scene()
W, D, H = 14.0, 12.0, 4.0
m = mats({"floor": "#9A9CA2", "wall": "#BDB6A8", "ceil": "#CFCBC6", "post": "#8F9298", "glass": "#2A3446", "door": "#A9A596",
          "cot": "#E6D9B8", "metal": "#B9BEC2", "tire": "#222326", "box": "#B59A72", "frame": "#575B61"})
parts = shell(W, D, H, m)
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("GlassWall", -5.0, 5.0, D - 0.05, D, 0.9, 3.6, m["glass"], 0))
for i in range(5):
    parts.append(box(f"Mullion{i}", -5.0 + 2.5 * i - 0.04, -5.0 + 2.5 * i + 0.04, D - 0.08, D, 0.9, 3.6, m["frame"], 0))
parts.append(box("BackDoor", -0.5, 0.5, D - 0.06, D, 0, 2.1, m["door"], 0))
for i, x in enumerate((-4.0, 4.0)):
    parts.append(cyl(f"Post{i}", x, 3.0, 0, H, 0.15, m["post"], 12))
for side, x in (("L", -W / 2 + 0.05), ("R", W / 2 - 0.4)):
    parts.append(box(f"Door{side}", x, x + 0.35, 1.0, 2.2, 0, 2.1, m["door"], 0))
parts.append(box("BoxStack", -6.7, -6.0, 3.0, 3.6, 0, 0.9, m["box"], 0.01))
for i in range(2):
    parts.append(box(f"Light{i}", -0.6 + i * 1.5, 0.6 + i * 1.5, 5.0 + i * 2.0, 5.5 + i * 2.0, H - 0.02, H, m["door"], 0))
join("BayShell", [p for p in parts if p.type == "MESH"])


def ambulance(tag, x, y, yaw):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", "ambulance_type3.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(tag, None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.location = (x, y, 0)
    root.rotation_euler = (0, 0, yaw)
    return root


# the truck faces -Y in its own file; park both nose-in toward the glass wall (+Y) at slight angles, as in the screen
ambulance("AmbL", -3.3, 5.5, math.radians(180 - 12))
ambulance("AmbR", 3.4, 5.5, math.radians(180 + 12))
# two cots (2.0 x 0.55 m deck at 0.85 m) beside the trucks
for i, (x, y) in enumerate(((-0.9, 4.6), (1.0, 4.4))):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 0.83))
    c = bpy.context.active_object
    c.name = f"Cot{i}"
    c.scale = (0.55, 2.0, 0.08)
    c.data.materials.append(m["cot"])
    for k, (dx, dy) in enumerate(((-0.2, -0.8), (0.2, -0.8), (-0.2, 0.8), (0.2, 0.8))):
        cyl(f"CotLeg{i}{k}", x + dx, y + dy, 0.1, 0.8, 0.015, m["metal"], 6)
        cyl(f"CotCaster{i}{k}", x + dx, y + dy, 0, 0.1, 0.05, m["tire"], 8)
cam_marker((0.0, -4.0 + 4.0, 1.7), (0.0, D, 1.4))
export(out_path("hospital_bay"), "story_hospital_bay")
if PREVIEW:
    preview(PREVIEW, "story_hospital_bay", cam_loc=(0.0, 0.3, 1.7), target=(0.0, D, 1.5), lens=16)
