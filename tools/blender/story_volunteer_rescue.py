# Zero-To-Hero story scene: the volunteer rescue squad station at dusk (2D screen public/assets/backgrounds/life/volunteer_rescue.jpg).
#   blender -b -P tools/blender/story_volunteer_rescue.py -- [--preview out.png]
# Writes public/models/story/volunteer_rescue.glb. Real dimensions: two-bay station 22 x 14 m, 9 m at the bay block and 6.5 m at the wing, bay doors 3.6 x 3.6 m
# (open), vans 5.9 x 2.1 x 2.7 m, flagpole 9 m, lamp post 4.5 m, apron 24 m wide. The bays glow warm; the vans sit lit inside.
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene, van  # noqa: E402

reset_scene()
rng = random.Random(8)
m = mats({"apron": "#B9B3AA", "grass": "#5E7A3A", "curb": "#9C9A9C", "wall": "#E2D3B2", "trim": "#7A5A44", "base": "#8A6A52", "roof": "#6A5848", "door": "#6D5C50", "glass": "#7A8CA6",
          "van": "#E9E7DD", "stripe": "#C98A3A", "dark": "#26292B", "tire": "#1E1F21", "rim": "#B8BCC0", "red": "#D9483A", "iron": "#2B2D30", "trunk": "#4A3424", "leaf": "#4C6B34", "pole": "#C9CCD0",
          "flag": "#E8E4D6", "flag2": "#2A3550", "shrub": "#4A6B3A"})
m["glow"] = material("S_glow", "#FFC77A", emit=2.4)
m["lamp"] = material("S_lamp", "#FFE3A8", emit=4.0)
parts = []
parts.append(box("Apron", -25, 25, -12, 22, -0.1, 0, m["apron"], 0))
parts.append(box("Lawn", -25, -11, -12, 8, 0, 0.12, m["grass"], 0))
parts.append(box("LawnCurb", -11.2, -10.8, -12, 8, 0, 0.15, m["curb"], 0))
# station: bay block 14 x 12 x 9 m with two 3.6 x 3.6 m open doors, a wing 8 x 10 x 6.5 m to the right
parts.append(box("BayBlock", -7, 7, 14, 26, 0, 9, m["wall"], 0))
parts.append(box("BayBase", -7, 7, 13.98, 26, 0, 1.2, m["base"], 0))
parts.append(box("BayRoofLip", -7.4, 7.4, 13.7, 26.4, 9, 9.4, m["trim"], 0))
parts.append(box("BayCanopy", -6.6, 6.6, 13.2, 14.0, 4.5, 4.9, m["trim"], 0))
for i, x0 in enumerate((-5.4, 1.8)):
    parts.append(box(f"DoorHole{i}", x0, x0 + 3.6, 13.95, 14.02, 0.0, 3.6, m["glow"], 0))
    parts.append(box(f"DoorHead{i}", x0 - 0.1, x0 + 3.7, 13.9, 14.0, 3.6, 4.2, m["door"], 0))
    parts.append(box(f"InteriorBack{i}", x0, x0 + 3.6, 24.0, 24.1, 0, 4.2, m["glow"], 0))
for i in range(4):
    x = -5.0 + i * 2.8
    parts.append(box(f"UpperWin{i}", x, x + 1.0, 13.95, 14.0, 6.0, 7.2, m["glass"], 0))
parts.append(box("Wing", 7, 15, 14, 24, 0, 6.5, m["wall"], 0))
parts.append(box("WingBase", 7, 15, 13.98, 24, 0, 1.2, m["base"], 0))
parts.append(box("WingRoofLip", 6.8, 15.4, 13.7, 24.4, 6.5, 6.9, m["trim"], 0))
for i, x in enumerate((8.0, 10.5)):
    parts.append(box(f"WingWin{i}", x, x + 1.8, 13.95, 14.0, 1.8, 3.6, m["glass"], 0))
parts.append(box("WingDoor", 12.4, 13.4, 13.9, 14.0, 0, 2.2, m["door"], 0))
# two vans parked in the bays, lit, noses out
van("VanA", -3.6, 16.0, 0.0, m)
van("VanB", 3.6, 16.5, 0.0, m)
# flagpole 9 m, lamp post 4.5 m, trees, shrub bed
parts.append(cyl("Flagpole", 15.5, 11.5, 0, 9.0, 0.06, m["pole"], 8))
parts.append(box("Flag", 15.5, 15.5 + 0.03, 11.5 - 0.0, 11.5 + 1.5, 6.5, 8.5, m["flag"], 0))
parts.append(cyl("LampPost", -12.5, 4.0, 0, 4.5, 0.08, m["iron"], 8))
parts.append(box("LampHead", -12.7, -12.3, 3.8, 4.2, 4.5, 4.9, m["lamp"], 0.03))
parts.append(box("ShrubBed", 9, 14, 11.0, 13.0, 0, 0.5, m["shrub"], 0.2))
for i, (x, y) in enumerate(((-17.0, 14.0), (19.0, 16.0), (-15.0, 4.0))):
    parts.append(cyl(f"Trunk{i}", x, y, 0, 4.0, 0.3, m["trunk"], 8))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=4.2, location=(x, y, 7.5))
    t = bpy.context.active_object
    t.name = f"Crown{i}"
    t.data.materials.append(m["leaf"])
    parts.append(t)
join("VolunteerRescue", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((0.0, -6.0, 1.7), (1.0, 20.0, 3.0))
export(out_path("volunteer_rescue"), "story_volunteer_rescue")
if PREVIEW:
    preview(PREVIEW, "story_volunteer_rescue", cam_loc=(0.0, -8.0, 1.8), target=(1.0, 20.0, 3.5), lens=18)
