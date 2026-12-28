# Zero-To-Hero story scene: the EMS station at dusk (2D screen public/assets/backgrounds/life/station_dusk.jpg).
#   blender -b -P tools/blender/story_station_dusk.py -- [--preview out.png]
# Writes public/models/story/station_dusk.glb. Real dimensions: three-bay flat-roofed station 30 x 14 x 6 m, bay doors 3.8 x 3.8 m, street 9 m wide with 0.15 m curbs
# and 2.5 m sidewalks, van 5.9 x 2.1 x 2.7 m, lamp post 8 m, next-door two-story building 12 x 10 x 8 m.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene, van  # noqa: E402

reset_scene()
m = mats({"road": "#4A4C55", "walk": "#B9B6B0", "curb": "#9C9A9C", "wall": "#BEB9B4", "panel": "#A9A5A2", "roof": "#6F6C6A", "door": "#8E8A86", "van": "#F1EFE8", "stripe": "#D9483A",
          "dark": "#26292B", "tire": "#1E1F21", "rim": "#B8BCC0", "red": "#D9483A", "iron": "#2B2D30", "trunk": "#4A3424", "leaf": "#4C7A3A", "next": "#8D8F9A", "brick": "#8C5A44", "pole": "#C9CCD0", "shrub": "#4A6B3A", "bin": "#6F7378"})
m["glow"] = material("S_glow", "#FFE7B0", emit=3.0)
m["lamp"] = material("S_lamp", "#FFE3A8", emit=4.0)
m["win"] = material("S_win", "#FFD58A", emit=1.6)
parts = []
parts.append(box("Road", -30, 60, -12, 0, -0.1, 0, m["road"], 0))      # street in front, 12 m including parking lane
parts.append(box("Curb", -30, 60, -0.15, 0.0, 0, 0.15, m["curb"], 0))
parts.append(box("Sidewalk", -30, 60, 0.0, 3.0, 0, 0.15, m["walk"], 0))
parts.append(box("Apron", -4, 22, 0.0, 6.0, 0, 0.1, m["walk"], 0))
parts.append(box("Lot", -30, 60, 3.0, 40, -0.1, 0.0, m["walk"], 0))
# station: long box 30 x 14 x 6, flat roof with parapet, panel joints, three bay doors (3.8 x 3.8), service doors at both ends
parts.append(box("Station", -6, 24, 6.0, 20, 0, 6, m["wall"], 0))
parts.append(box("Parapet", -6.2, 24.2, 5.8, 20.2, 6, 6.6, m["panel"], 0))
for i in range(6):
    x = -6 + i * 5
    parts.append(box(f"Joint{i}", x - 0.02, x + 0.02, 5.98, 6.02, 0, 6, m["panel"], 0))
for i, x0 in enumerate((-1.0, 6.0, 13.0)):
    parts.append(box(f"BayGlow{i}", x0, x0 + 3.8, 5.95, 6.0, 0, 3.8, m["glow"] if i == 0 else m["door"], 0))
    parts.append(box(f"BayHood{i}", x0 - 0.3, x0 + 4.1, 5.4, 6.0, 3.8, 4.3, m["panel"], 0))
parts.append(box("ServiceDoorL", -5.2, -4.2, 5.9, 6.0, 0, 2.2, m["door"], 0))
parts.append(box("ServiceDoorR", 21.0, 22.0, 5.9, 6.0, 0, 2.2, m["door"], 0))
parts.append(box("ServiceLight", 21.2, 21.8, 5.85, 5.95, 2.4, 2.6, m["glow"], 0))
parts.append(box("Downpipe", -5.6, -5.5, 5.85, 5.95, 0, 6, m["iron"], 0))
# lit interior of bay one: back wall and a fixture, the lit ceiling
parts.append(box("BayInteriorBack", -1.0, 2.8, 16.0, 16.1, 0, 3.8, m["glow"], 0))
parts.append(box("BayInteriorFloor", -1.0, 2.8, 6.0, 16.0, 0.0, 0.02, m["glow"], 0))
# the van parked on the apron facing right, angled, then the street trees, lamp post, bin, sign board, and the building next door
van("Van", 8.0, 1.8, math.radians(-100), m)
parts.append(box("NextBuilding", 30, 42, 8, 18, 0, 8, m["next"], 0))
parts.append(box("NextWin0", 30.0, 30.05, 10.0, 12.0, 4.0, 6.0, m["win"], 0))
parts.append(box("NextWin1", 30.0, 30.05, 14.0, 16.0, 4.0, 6.0, m["win"], 0))
parts.append(box("ShopBrick", 44, 56, 8, 18, 0, 6, m["brick"], 0))
parts.append(box("ShopWin", 44.0, 44.05, 10.0, 16.0, 1.0, 3.0, m["win"], 0))
parts.append(cyl("LampPost", 28.0, 0.8, 0, 8.0, 0.1, m["iron"], 8))
parts.append(box("LampArm", 28.0, 28.0 + 1.5, 0.7, 0.9, 7.9, 8.0, m["iron"], 0))
parts.append(box("LampHead", 28.0 + 1.3, 28.0 + 1.9, 0.6, 1.0, 7.8, 7.95, m["lamp"], 0.02))
for i, (x, y) in enumerate(((-9.0, 2.0), (26.0, 2.2), (50.0, 3.0))):
    parts.append(cyl(f"Trunk{i}", x, y, 0, 2.6, 0.15, m["trunk"], 8))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.2, location=(x, y, 4.2))
    t = bpy.context.active_object
    t.name = f"Crown{i}"
    t.data.materials.append(m["leaf"])
    parts.append(t)
parts.append(box("PlanterBox", -9.8, -8.4, 5.0, 5.7, 0, 0.7, m["bin"], 0.02))
parts.append(box("TrashBin", 4.8, 5.4, 5.2, 5.7, 0, 1.1, m["bin"], 0.02))
join("StationDusk", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((6.0, -9.0, 1.7), (8.0, 8.0, 2.5))
export(out_path("station_dusk"), "story_station_dusk")
if PREVIEW:
    preview(PREVIEW, "story_station_dusk", cam_loc=(-6.0, -10.0, 1.8), target=(10.0, 8.0, 2.5), lens=20)
