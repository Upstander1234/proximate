# Zero-To-Hero story scene: arriving on scene at the house (2D screen public/assets/backgrounds/life/arrived_street.jpg).
#   blender -b -P tools/blender/story_arrived_street.py -- [--preview out.png]
# Writes public/models/story/arrived_street.glb. Real dimensions: two-story house 11 x 9 x 8 m to the eave with a gable roof to 11 m, porch 3 m deep at 0.6 m,
# door 0.9 x 2.1 m, windows 0.9 x 1.4 m, street 7 m, curb 0.15 m, sidewalk 1.5 m, ambulance van 5.9 x 2.1 x 2.7 m, cot 2.0 x 0.6 m at 0.4 m folded low.
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, van  # noqa: E402
from vehicle_common import prism  # noqa: E402

reset_scene()
rng = random.Random(6)
m = mats({"road": "#55575E", "walk": "#C7C4BE", "curb": "#A9A6A0", "grass": "#78A04A", "wall": "#CDBFA0", "trim": "#EFE8D8", "roof": "#5A5148", "door": "#B2603A", "glass": "#7F95A8",
          "van": "#F3F1EA", "stripe": "#D9702E", "dark": "#26292B", "tire": "#1E1F21", "rim": "#B8BCC0", "red": "#D9483A", "iron": "#2B2D30", "trunk": "#5A3E28", "leaf": "#5F9140",
          "shrub": "#4F7B3A", "brick": "#9A5A44", "cot": "#B9C774", "metal": "#8D9196", "fence": "#6A5A48"})
parts = []
parts.append(box("Road", -30, 8.5, -10, 40, -0.1, 0, m["road"], 0))
parts.append(box("Curb", 8.4, 8.6, -10, 40, 0, 0.15, m["curb"], 0))
parts.append(box("Sidewalk", 8.6, 10.1, -10, 40, 0, 0.12, m["walk"], 0))
parts.append(box("Lawn", 10.1, 40, -10, 40, 0, 0.1, m["grass"], 0))
parts.append(box("Walk", 10.0, 17.0, 16.0, 17.3, 0.0, 0.14, m["walk"], 0))
# house: footprint x 17..28, y 12..21; porch at the front (toward the street, -x) 3 m deep
hx0, hx1, hy0, hy1 = 20.0, 31.0, 10.0, 19.0
parts.append(box("House", hx0, hx1, hy0, hy1, 0, 8.0, m["wall"], 0))
parts.append(box("Foundation", hx0 - 0.05, hx1 + 0.05, hy0 - 0.05, hy1 + 0.05, 0, 0.7, m["brick"], 0))
parts.append(prism("RoofGable", [(hy0 - 0.8, 8.0), (hy1 + 0.8, 8.0), ((hy0 + hy1) / 2, 11.0)], hx0 - 0.8, hx1 + 0.8, m["roof"], 0.02))
parts.append(box("Chimney", 25.0, 26.0, 11.0, 12.0, 8.0, 12.0, m["brick"], 0))
parts.append(box("PorchFloor", hx0 - 3.0, hx0, 12.0, 17.0, 0.5, 0.6, m["trim"], 0))
parts.append(box("PorchRoof", hx0 - 3.2, hx0 + 0.2, 11.8, 17.2, 3.1, 3.3, m["roof"], 0))
for i, y in enumerate((12.1, 14.5, 16.9)):
    parts.append(box(f"PorchPost{i}", hx0 - 2.95, hx0 - 2.75, y, y + 0.2, 0.6, 3.1, m["trim"], 0))
for i in range(4):
    parts.append(box(f"Step{i}", hx0 - 3.0 - (0.28 * (4 - i)), hx0 - 3.0, 14.2, 15.8, 0, 0.15 * (i + 1), m["walk"], 0))
parts.append(box("FrontDoor", hx0 - 0.04, hx0, 14.5, 15.4, 0.6, 2.7, m["door"], 0))
for i, (z0, y) in enumerate(((1.4, 12.4), (1.4, 16.2), (4.2, 12.6), (4.2, 16.2), (4.2, 14.4))):
    parts.append(box(f"Window{i}", hx0 - 0.04, hx0, y, y + 0.9, z0 + 0.6, z0 + 2.0 - 0.6 if z0 > 4 else z0 + 1.4 + 0.6 - 0.6, m["glass"], 0))
    parts.append(box(f"WindowTrim{i}", hx0 - 0.05, hx0 - 0.03, y - 0.06, y + 0.96, z0 + 0.54, z0 + 2.06 - 0.6 if z0 > 4 else z0 + 1.5, m["trim"], 0))
# ambulance van at the curb, rear open toward the camera, orange stripe
van("Van", 6.0, 6.0, math.radians(180 - 8), m, stripe="stripe")
# a cot on the lawn, 2.0 x 0.6 m, low
parts.append(box("CotDeck", 14.0, 14.6, 4.5, 6.5, 0.4, 0.46, m["cot"], 0.02))
for i, (x, y) in enumerate(((14.05, 4.6), (14.55, 4.6), (14.05, 6.4), (14.55, 6.4))):
    parts.append(cyl(f"CotWheel{i}", x, y, 0, 0.12, 0.06, m["tire"], 8))
    parts.append(cyl(f"CotLeg{i}", x, y, 0.1, 0.4, 0.012, m["metal"], 6))
# trees, shrubs along the porch, fence, mailbox post
for i, (x, y, h) in enumerate(((12.0, 0.0, 9.0), (38.0, 12.0, 10.0), (12.0, 28.0, 9.0), (-2.0, 24.0, 8.0))):
    parts.append(cyl(f"Trunk{i}", x, y, 0, h * 0.45, 0.25, m["trunk"], 8))
    for k in range(3):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=h * rng.uniform(0.2, 0.27), location=(x + rng.uniform(-1.0, 1.0), y + rng.uniform(-1.0, 1.0), h * (0.62 + 0.1 * k)))
        o = bpy.context.active_object
        o.name = f"Crown{i}{k}"
        o.data.materials.append(m["leaf"])
        parts.append(o)
for i, y in enumerate((11.0, 12.6, 17.2, 18.4)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.7, location=(hx0 - 0.5, y, 0.7))
    s = bpy.context.active_object
    s.name = f"Shrub{i}"
    s.data.materials.append(m["shrub"])
    parts.append(s)
parts.append(box("Fence", 10.2, 40, 24.0, 24.1, 0, 1.6, m["fence"], 0))
parts.append(cyl("Bollard", 9.3, -2.0, 0, 0.9, 0.08, m["iron"], 8))
join("ArrivedStreet", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((-4.0, -2.0, 1.7), (15.0, 14.0, 3.0))
export(out_path("arrived_street"), "story_arrived_street")
if PREVIEW:
    preview(PREVIEW, "story_arrived_street", cam_loc=(-3.0, -3.0, 1.8), target=(18.0, 13.0, 3.5), lens=18)
