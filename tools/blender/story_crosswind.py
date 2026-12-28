# Zero-To-Hero story scene: the private ambulance company base (2D screen public/assets/backgrounds/life/crosswind.jpg).
#   blender -b -P tools/blender/story_crosswind.py -- [--preview out.png]
# Writes public/models/story/crosswind.glb. Real dimensions: transfer vans 5.9 x 2.1 x 2.7 m on 0.7 m wheels, office 14 x 8 x 3.6 m with a sloped roof,
# three-bay wash/maintenance canopy 4 m clear height, parking stalls 2.7 x 5.5 m with 0.1 m lines, curb 0.15 m.
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, ring  # noqa: E402

reset_scene()
rng = random.Random(17)
m = mats({"lot": "#B8B6B8", "line": "#F1EFE8", "grass": "#7FA24A", "curb": "#9C9A9C", "wall": "#EADFC8", "base": "#9C5F45", "roof": "#8F8C88", "glass": "#8EA3B3", "frame": "#6F5A45",
          "van": "#F3F2EC", "stripe": "#E3B93C", "dark": "#26292B", "tire": "#1E1F21", "rim": "#B8BCC0", "post": "#8E9298", "bay": "#6B6E72", "trunk": "#5A3E28", "leaf": "#7FA544", "blue": "#3E6BC4", "red": "#D9483A"})
parts = []
parts.append(box("Lot", -40, 40, -10, 40, -0.1, 0, m["lot"], 0))
parts.append(box("GrassCorner", -12, -7, -3, 1, 0, 0.15, m["grass"], 0))
# parking lines: stalls along the foreground
for i in range(6):
    x = -9 + i * 2.7
    parts.append(box(f"StallLine{i}", x, x + 0.1, 3.0, 8.5, 0, 0.01, m["line"], 0))
# office building: 14 x 8 x 3.6, brick-red base band, cream wall, glass door and windows on the front, low-slope roof
parts.append(box("OfficeWall", -2.0, 12.0, 20.0, 28.0, 0, 3.6, m["wall"], 0))
parts.append(box("OfficeBase", -2.0, 12.0, 19.98, 28.0, 0, 1.0, m["base"], 0))
parts.append(box("OfficeRoof", -2.3, 12.3, 19.6, 28.3, 3.6, 3.9, m["roof"], 0))
parts.append(box("UpperBlock", 3.0, 12.0, 21.0, 28.0, 3.9, 5.6, m["wall"], 0))
parts.append(box("UpperRoof", 2.8, 12.2, 20.8, 28.2, 5.6, 5.8, m["roof"], 0))
parts.append(box("Door", 0.5, 1.9, 19.95, 20.0, 0, 2.2, m["glass"], 0))
parts.append(box("DoorFrame", 0.4, 2.0, 19.9, 19.98, 0, 2.3, m["frame"], 0))
for i, x in enumerate((3.0, 6.4)):
    parts.append(box(f"Window{i}", x, x + 1.8, 19.95, 20.0, 1.0, 2.4, m["glass"], 0))
    parts.append(box(f"WindowFrame{i}", x - 0.05, x + 1.85, 19.9, 19.98, 0.95, 2.45, m["frame"], 0))
# wash/maintenance canopy on the right: 3 bays, 4 m clear
parts.append(box("CanopyRoof", 13.0, 30.0, 16.0, 28.0, 4.0, 4.4, m["roof"], 0))
for i in range(4):
    parts.append(box(f"CanopyPost{i}", 13.0 + i * 5.6, 13.3 + i * 5.6, 16.0, 16.3, 0, 4.0, m["post"], 0))
parts.append(box("CanopyBack", 13.0, 30.0, 27.8, 28.0, 0, 4.0, m["bay"], 0))
parts.append(box("CanopyFloor", 13.0, 30.0, 16.0, 28.0, 0, 0.02, m["bay"], 0))


def van(tag, x, y, yaw, tall=True):
    """A transfer van: 5.9 m long along y (front toward -y), cab at the front, box body, a yellow stripe, four 0.7 m wheels."""
    parts_ = []
    def b(name, x0, x1, y0, y1, z0, z1, mat, bev=0.05):
        parts_.append(box(f"{tag}{name}", x0, x1, y0, y1, z0, z1, mat, bev))
    b("Body", -1.05, 1.05, -1.2, 2.9, 0.55, 2.55, m["van"], 0.1)
    b("Cab", -1.0, 1.0, -2.9, -1.2, 0.55, 1.7, m["van"], 0.12)
    b("Windshield", -0.9, 0.9, -2.92, -2.6, 1.15, 1.6, m["dark"], 0.03)
    b("Grille", -0.8, 0.8, -2.95, -2.88, 0.7, 1.0, m["dark"], 0.02)
    b("Bumper", -1.0, 1.0, -3.0, -2.85, 0.45, 0.7, m["dark"], 0.04)
    b("Stripe", -1.06, 1.06, -2.6, 2.9, 1.1, 1.3, m["stripe"], 0)
    b("Lightbar", -0.7, 0.7, -0.3, 0.1, 2.55, 2.68, m["blue"] if rng.random() < 0.5 else m["red"], 0.02)
    for k, (wx, wy) in enumerate(((-1.0, -1.9), (1.0, -1.9), (-1.0, 1.9), (1.0, 1.9))):
        parts_.append(ring(f"{tag}Tire{k}", wx, wy, 0.35, 0.28, 0.1, m["tire"]))
        parts_.append(cyl(f"{tag}Rim{k}", wx, wy, 0.2, 0.5, 0.2, m["rim"], 10))
        parts_[-1].rotation_euler = (0, math.radians(90), 0)
    car = join(f"{tag}Van", parts_)
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")   # join leaves the origin at the first part; the car must pivot at the floor
    car.rotation_euler = (0, 0, yaw)
    car.location = (x, y, 0)
    return car


for i, (x, y, yaw) in enumerate(((-7.5, 9.0, math.radians(15)), (-3.8, 11.5, math.radians(15)), (-0.5, 13.5, math.radians(12)), (7.5, 15.0, math.radians(-5)))):
    van(f"Van{i}", x, y, yaw)
van("BayVan", 21.0, 21.0, math.radians(3))
van("VanBack", 24.5, 22.0, math.radians(0))
# trees at the back left, 9 m
for i, (x, y) in enumerate(((-12.0, 17.0), (-8.5, 21.0), (-5.0, 24.0))):
    parts.append(cyl(f"TreeTrunk{i}", x, y, 0, 4.0, 0.25, m["trunk"], 8))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=3.2, location=(x, y, 7.0))
    t = bpy.context.active_object
    t.name = f"TreeCrown{i}"
    t.data.materials.append(m["leaf"])
    parts.append(t)
join("Crosswind", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((2.0, -6.0, 1.7), (6.0, 20.0, 1.8))
export(out_path("crosswind"), "story_crosswind")
if PREVIEW:
    preview(PREVIEW, "story_crosswind", cam_loc=(2.0, -6.0, 1.7), target=(6.0, 20.0, 2.0), lens=18)
