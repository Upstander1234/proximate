# Zero-To-Hero story scenes: the campus quad by day and by night (2D screens campus_quad_day.jpg and campus_quad_night.jpg).
#   blender -b -P tools/blender/story_campus_quad.py -- [--preview out.png]
# Writes public/models/story/campus_quad_day.glb and campus_quad_night.glb (same layout; at night the windows and lamp heads glow).
# Real dimensions: quad 50 x 50 m, brick halls 14 m high with 1.2 x 1.8 m windows on a 3.5 m floor pitch, main hall 30 x 16 m, paths 3 m wide,
# benches 1.8 m, lamp posts 4 m, trees 10 m.
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, argv, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene  # noqa: E402

NIGHT_ONLY = "--night-only" in argv


def build(night):
    reset_scene()
    rng = random.Random(4)
    m = mats({"grass": "#7FA84A", "path": "#C9C6C0", "curb": "#A8A5A0", "brick": "#B5573C", "trim": "#E6DCCB", "roof": "#6A6C70", "glass": "#7C93AA", "trunk": "#5A3E28",
              "leaf0": "#6E9A3B", "leaf1": "#8DB04A", "wood": "#9A6034", "iron": "#2B2D30", "door": "#6B4A32"})
    if night:
        m["glass"] = material("S_glassnight", "#FFD58A", emit=2.0)
        m["lamp"] = material("S_lamp", "#FFE3A8", emit=4.0)
    else:
        m["lamp"] = m["iron"]
    parts = []
    parts.append(box("Ground", -60, 60, -15, 70, -0.2, 0, m["grass"], 0))
    # paths 3 m wide: a main spine along y and a diagonal-ish crossing, plus a front apron
    parts.append(box("PathSpine", -1.5, 1.5, -15, 55, 0, 0.04, m["path"], 0))
    parts.append(box("PathCross", -22, 22, 22.0, 25.0, 0, 0.04, m["path"], 0))
    parts.append(box("PathLeft", -20, -17, -15, 55, 0, 0.04, m["path"], 0))
    parts.append(box("PathRight", 17, 20, -15, 55, 0, 0.04, m["path"], 0))
    # two long brick halls (14 m high, three floors) flanking the quad, a main hall across the far end
    def hall(tag, x0, x1, y0, y1, h=14.0, face="x"):
        out = [box(f"{tag}Wall", x0, x1, y0, y1, 0, h, m["brick"], 0), box(f"{tag}Plinth", x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, 0, 1.0, m["trim"], 0),
               box(f"{tag}Cornice", x0 - 0.3, x1 + 0.3, y0 - 0.3, y1 + 0.3, h, h + 0.5, m["trim"], 0), box(f"{tag}Roof", x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, h + 0.5, h + 1.6, m["roof"], 0)]
        return out
    parts += hall("WingL", -30, -22, 5, 50)
    parts += hall("WingR", 22, 30, 5, 50)
    parts += hall("Main", -15, 15, 50, 62, h=16.0)
    # windows: rows on three floors, 1.2 x 1.8 m, 3.2 m apart
    for side, x in (("L", -22.0), ("R", 22.0)):
        s = 1 if side == "L" else -1
        for fl in range(3):
            for i in range(11):
                y = 7.0 + i * 4.0
                parts.append(box(f"Win{side}{fl}{i}", x - 0.0 if s > 0 else x - 0.06, x + 0.06 if s > 0 else x + 0.0, y, y + 1.2, 2.0 + fl * 3.8, 3.8 + fl * 3.8, m["glass"], 0))
    for fl in range(3):
        for i in range(9):
            x = -12.5 + i * 3.1
            parts.append(box(f"WinM{fl}{i}", x, x + 1.2, 49.94, 50.0, 2.0 + fl * 4.0, 3.8 + fl * 4.0, m["glass"], 0))
    parts.append(box("MainDoorFrame", -1.8, 1.8, 49.9, 50.0, 0, 3.6, m["trim"], 0))
    parts.append(box("MainDoor", -1.4, 1.4, 49.88, 49.9, 0, 3.3, m["door"], 0))
    for i in range(5):
        parts.append(box(f"Step{i}", -3.0, 3.0, 47.0 + i * 0.6, 50.0, 0, 0.15 * (5 - i), m["trim"], 0))
    # trees (ico spheres), benches, lamp posts
    def tree(i, x, y, h):
        out = [cyl(f"Trunk{i}", x, y, 0, h * 0.45, 0.22, m["trunk"], 8)]
        for k in range(3):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=h * rng.uniform(0.2, 0.28), location=(x + rng.uniform(-1.2, 1.2), y + rng.uniform(-1.2, 1.2), h * (0.62 + 0.1 * k)))
            o = bpy.context.active_object
            o.name = f"Crown{i}{k}"
            o.data.materials.append(m[f"leaf{k % 2}"])
            out.append(o)
        return out
    for i, (x, y) in enumerate(((-12, 8), (12, 10), (-10, 30), (10, 32), (-14, 46), (14, 46), (-5, -4), (6, -3))):
        parts += tree(i, x, y, rng.uniform(9, 11))
    for i, (x, y, f) in enumerate(((-4.0, 15.0, 1), (4.0, 15.0, -1), (-4.0, 38.0, 1), (4.0, 38.0, -1), (-18.5, 20.0, 1), (18.5, 25.0, -1))):
        parts.append(box(f"BenchSeat{i}", x - 0.22, x + 0.22, y - 0.9, y + 0.9, 0.43, 0.47, m["wood"], 0.01))
        parts.append(box(f"BenchBack{i}", x - f * 0.22 - 0.02, x - f * 0.22 + 0.02, y - 0.9, y + 0.9, 0.5, 0.88, m["wood"], 0.01))
        for yy in (y - 0.8, y + 0.8):
            parts.append(box(f"BenchLeg{i}", x - 0.22, x + 0.22, yy - 0.025, yy + 0.025, 0, 0.43, m["iron"], 0))
    for i, (x, y) in enumerate(((-3.0, 8.0), (3.0, 8.0), (-3.0, 30.0), (3.0, 30.0), (-3.0, 44.0), (3.0, 44.0))):
        parts.append(cyl(f"LampPost{i}", x, y, 0, 4.0, 0.06, m["iron"], 8))
        parts.append(box(f"LampHead{i}", x - 0.18, x + 0.18, y - 0.18, y + 0.18, 4.0, 4.4, m["lamp"], 0.03))
    join("Quad", [p for p in parts if p.type == "MESH"])
    cam_marker((2.0, -10.0, 1.7), (0.0, 30.0, 4.0))
    return out_path("campus_quad_night" if night else "campus_quad_day")


for night in (False, True):
    path = build(night)
    export(path, "story_campus_quad_night" if night else "story_campus_quad_day")
    if PREVIEW and night:
        preview(PREVIEW, "story_campus_quad", cam_loc=(2.0, -10.0, 1.7), target=(0.0, 30.0, 4.0), lens=18)
