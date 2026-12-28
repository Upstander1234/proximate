# Zero-To-Hero story scene: the riverside park path (2D screen public/assets/backgrounds/life/park.jpg).
#   blender -b -P tools/blender/story_park.py -- [--preview out.png]
# Writes public/models/story/park.glb. Real dimensions: path 3.5 m wide, benches 1.8 m long with a 0.45 m seat,
# lamp posts 4 m, trees 8 to 12 m, footbridge 2 m wide spanning the river, river 30 m across.
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene  # noqa: E402

reset_scene()
rng = random.Random(5)
m = mats({"grass": "#7FA24A", "path": "#8C8A86", "line": "#EFEDE6", "water": "#8EC1D6", "trunk": "#5A3E28", "leaf0": "#6E9A3B",
          "leaf1": "#8DB04A", "leaf2": "#A6B650", "wood": "#9A6034", "iron": "#2B2D30", "rail": "#33363A", "bridge": "#A6865E",
          "b0": "#E6D3C3", "b1": "#D9B9A0", "b2": "#EDEAE2", "b3": "#C9A3A0", "bin": "#2E4A3C", "bank": "#B9B19A"})
parts = []
# ground: grass both sides, a 3.5 m path along +y centered on x = 3.5, river to the left past a bank and railing
parts.append(box("Grass", -3.0, 30, -5, 90, -0.2, 0, m["grass"], 0))
parts.append(box("Path", 1.75, 5.25, -5, 90, 0, 0.03, m["path"], 0))
for i, x in enumerate((1.8, 5.2)):
    parts.append(box(f"EdgeLine{i}", x - 0.06, x + 0.06, -5, 90, 0.03, 0.035, m["line"], 0))
parts.append(box("Bank", -3.6, -3.0, -5, 90, -0.6, 0, m["bank"], 0))
parts.append(box("River", -35.0, -3.6, -5, 120, -0.9, -0.4, m["water"], 0))
parts.append(box("Farside", -3.0, 30, 90, 120, -0.2, 0, m["grass"], 0))
# river widens: a water plane across the whole left side to x = -35, the far bank is grass at x < -35
parts.append(box("FarShore", -80, -35, -5, 120, -0.2, 0, m["grass"], 0))
# railing along the bank, 1.1 m high, posts every 2 m
parts.append(box("RailTop", -3.0, -2.96, -5, 90, 1.05, 1.1, m["rail"], 0))
parts.append(box("RailMid", -3.0, -2.96, -5, 90, 0.55, 0.58, m["rail"], 0))
for i in range(46):
    parts.append(box(f"RailPost{i}", -3.02, -2.96, -5 + 2 * i, -4.94 + 2 * i, 0, 1.1, m["rail"], 0))


def bench(tag, x, y, face):
    """1.8 m long park bench, seat 0.45 m, back 0.85 m; face = +1 looks toward +x."""
    out = []
    out.append(box(f"{tag}Seat", x - 0.22, x + 0.22, y - 0.9, y + 0.9, 0.43, 0.47, m["wood"], 0.01))
    bx = x - face * 0.22
    out.append(box(f"{tag}Back", bx - 0.02, bx + 0.02, y - 0.9, y + 0.9, 0.5, 0.88, m["wood"], 0.01))
    for yy in (y - 0.8, y + 0.8):
        out.append(box(f"{tag}Leg", x - 0.22, x + 0.22, yy - 0.025, yy + 0.025, 0, 0.43, m["iron"], 0))
        out.append(box(f"{tag}BackPost", bx - 0.02, bx + 0.02, yy - 0.025, yy + 0.025, 0.43, 0.88, m["iron"], 0))
    return out


for i, (x, y, f) in enumerate(((-1.8, 5.0, -1), (-1.8, 9.0, -1), (6.6, 14.0, +1), (6.6, 23.0, +1))):
    parts += bench(f"Bench{i}", x, y, f)


def tree(tag, x, y, h):
    out = [cyl(f"{tag}Trunk", x, y, 0, h * 0.45, 0.22 * h / 10, m["trunk"], 8)]
    for k in range(3):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=h * rng.uniform(0.22, 0.3),
                                              location=(x + rng.uniform(-0.2, 0.2) * h * 0.4, y + rng.uniform(-0.2, 0.2) * h * 0.4, h * (0.6 + 0.12 * k)))
        o = bpy.context.active_object
        o.name = f"{tag}Crown{k}"
        o.data.materials.append(m[f"leaf{k}"])
        out.append(o)
    return out


for i, (x, y, h) in enumerate(((-1.0, 2.0, 11), (7.8, 6.0, 10), (-1.5, 18.0, 9), (7.5, 16.0, 9), (7.6, 26.0, 9), (7.4, 36.0, 9), (-1.4, 30.0, 8), (-1.4, 44.0, 8), (7.6, 48.0, 9))):
    parts += tree(f"Tree{i}", x, y, h)
# lamp post, 4 m, on the right verge
parts.append(cyl("LampPost", 6.2, 12.0, 0, 4.0, 0.06, m["iron"], 10))
parts.append(box("LampHead", 6.05, 6.35, 11.85, 12.15, 4.0, 4.3, m["iron"], 0.02))
parts.append(cyl("LitterBin", 6.4, 2.5, 0, 0.9, 0.25, m["bin"]))
# footbridge across the river: 2 m wide, arched deck rising 1.2 m, rails
for k in range(12):
    t = k / 11
    xx = -3.0 - 32.0 * t
    zz = 0.5 * (1 - (2 * t - 1) ** 2) * 1.2
    parts.append(box(f"Deck{k}", xx - 1.5, xx + 1.5, 36 - 1.0, 36 + 1.0, zz - 0.15, zz + 0.0, m["bridge"], 0))
    parts.append(box(f"BRailA{k}", xx - 1.5, xx + 1.5, 36 - 1.0, 36 - 0.95, zz, zz + 1.0, m["bridge"], 0))
    parts.append(box(f"BRailB{k}", xx - 1.5, xx + 1.5, 36 + 0.95, 36 + 1.0, zz, zz + 1.0, m["bridge"], 0))
# distant skyline across the water
for i in range(14):
    x0 = -75 + i * 4.5
    h = rng.uniform(10, 45)
    parts.append(box(f"Skyline{i}", x0, x0 + rng.uniform(3, 4.2), 118, 124, 0, h, m[f"b{rng.randrange(4)}"], 0))

join("Park", [p for p in parts if p.type == "MESH"])
cam_marker((3.4, -2.0, 1.6), (-1.0, 40.0, 1.5))
export(out_path("park"), "story_park")
if PREVIEW:
    preview(PREVIEW, "story_park", cam_loc=(3.4, -2.0, 1.6), target=(0.0, 40.0, 2.0), lens=20)
