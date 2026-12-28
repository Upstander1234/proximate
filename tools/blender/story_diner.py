# Zero-To-Hero story scene: the corner diner (2D screen public/assets/backgrounds/life/diner.jpg).
#   blender -b -P tools/blender/story_diner.py -- [--preview out.png]
# Writes public/models/story/diner.glb. Spec: src/assets/world/story_scenes.md
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 9.0, 7.0, 3.0
m = mats({"floor": "#E9E1D2", "wall": "#EBD9BC", "ceil": "#F1EEE6", "wood": "#9A5E34", "darkwood": "#5B3A22",
          "red": "#B8323A", "redd": "#8E242B", "top": "#F4F1EA", "frame": "#7A4A28", "glass": "#BFD8E6",
          "steel": "#B9BEC2", "dark": "#2A2523", "pie": "#D49A4C", "lamp": "#F6D7A0", "counter": "#EFEBE3"})
parts = shell(W, D, H, m)

# left wall: three big windows onto the street, wainscot under them
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
for i, (y0, y1) in enumerate(((0.6, 2.3), (2.5, 4.4), (4.7, 5.9))):
    parts += window(f"Win{i}", -W / 2, y0, y1, 0.95, 2.45, m)
parts.append(box("WainscotL", -W / 2, -W / 2 + 0.04, 0, D, 0, 0.95, m["wood"], 0))
# right wall plain
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))

# back counter: wood front, white top, back shelf, display cases, urns
parts.append(box("CounterFront", 0.2, W / 2, D - 1.3, D - 0.75, 0, 1.0, m["wood"], 0.01))
parts.append(box("CounterTop", 0.1, W / 2, D - 1.4, D - 0.65, 1.0, 1.05, m["counter"], 0.01))
parts.append(box("CounterReturn", 0.1, 0.65, 4.2, D - 0.65, 0, 1.0, m["wood"], 0.01))
parts.append(box("CounterReturnTop", 0.0, 0.7, 4.2, D - 0.65, 1.0, 1.05, m["counter"], 0.01))
parts.append(box("ShelfBack", 0.2, W / 2, D - 0.04, D, 1.9, 1.95, m["wood"], 0.01))
parts.append(box("MenuBoard", 2.2, 4.3, D - 0.05, D, 2.1, 2.7, m["frame"], 0.01))
parts.append(box("MenuBoardFace", 2.28, 4.22, D - 0.06, D - 0.05, 2.17, 2.63, m["top"], 0))
for i, x in enumerate((1.5, 3.2)):
    parts.append(box(f"Case{i}", x, x + (1.3 if i else 0.9), D - 1.25, D - 0.8, 1.05, 1.55, m["glass"], 0.01))
    parts.append(box(f"CaseTray{i}", x + 0.05, x + (1.25 if i else 0.85), D - 1.2, D - 0.85, 1.25, 1.28, m["pie"], 0.01))
for i, x in enumerate((0.9, 1.2)):
    parts.append(cyl(f"Urn{i}", x, D - 1.0, 1.05, 1.45, 0.11, m["steel"]))
parts.append(cyl("Pot", 0.45, D - 1.0, 1.05, 1.25, 0.17, m["steel"]))
for i in range(5):
    parts.append(cyl(f"Jar{i}", 1.0 + i * 0.5, D - 0.1, 1.95, 2.15, 0.06, m["steel"]))


def stool(i, x, y):
    s = [cyl(f"StoolSeat{i}", x, y, 0.68, 0.76, 0.19, m["darkwood"] if i == 1 else m["red"]), cyl(f"StoolHub{i}", x, y, 0.6, 0.68, 0.17, m["dark"])]
    for k in range(4):
        a = math.pi / 2 * k + math.pi / 4
        s.append(box(f"StoolLeg{i}{k}", x + math.cos(a) * 0.15 - 0.015, x + math.cos(a) * 0.15 + 0.015, y + math.sin(a) * 0.15 - 0.015, y + math.sin(a) * 0.15 + 0.015, 0, 0.62, m["darkwood"], 0))
    s.append(cyl(f"StoolRing{i}", x, y, 0.24, 0.27, 0.19, m["dark"]))
    return s


for i, (x, y) in enumerate(((1.9, 4.6), (2.7, 4.6), (3.5, 4.6), (4.2, 4.6))):
    parts += stool(i, x, y - 1.2 + 0.0)

# long window-side table and booth bench against the left wall
parts.append(box("WindowBench", -W / 2, -W / 2 + 0.7, 0.4, 5.6, 0.0, 0.45, m["redd"], 0.03))
parts.append(box("WindowBenchSeat", -W / 2, -W / 2 + 0.7, 0.4, 5.6, 0.45, 0.6, m["red"], 0.05))
parts.append(box("WindowBenchBack", -W / 2, -W / 2 + 0.22, 0.4, 5.6, 0.6, 1.25, m["red"], 0.05))
parts.append(box("LongTop", -W / 2 + 0.75, -W / 2 + 1.55, 0.6, 5.4, 0.76, 0.8, m["top"], 0.015))
parts.append(box("LongPedestal", -W / 2 + 1.1, -W / 2 + 1.2, 3.0, 3.1, 0, 0.76, m["dark"], 0))
parts.append(box("LongFoot", -W / 2 + 0.85, -W / 2 + 1.45, 2.8, 3.3, 0, 0.04, m["dark"], 0))

# foreground booths: high red seat backs, white tables
for i, (x, y) in enumerate(((-3.2, 0.2), (3.5, 0.5))):
    sgn = 1
    parts.append(box(f"BoothSeat{i}", x - 0.9, x + 0.9, y, y + 0.6, 0.0, 0.5, m["redd"], 0.03))
    parts.append(box(f"BoothCushion{i}", x - 0.9, x + 0.9, y, y + 0.6, 0.5, 0.62, m["red"], 0.05))
    parts.append(box(f"BoothBack{i}", x - 0.9, x + 0.9, y - 0.2, y + 0.02, 0.0, 1.45, m["red"], 0.06))
    parts.append(box(f"BoothTable{i}", x - 0.9, x + 0.9, y + 0.8, y + 1.5, 0.76, 0.8, m["top"], 0.015))
    parts.append(box(f"BoothTableLeg{i}", x - 0.05, x + 0.05, y + 1.1, y + 1.2, 0, 0.76, m["dark"], 0))

# ceiling track lights, a pendant, wall sconces
parts.append(box("Track", -3.0, -1.0, 3.5, 3.56, H - 0.05, H, m["dark"], 0))
parts.append(cyl("Pendant", 3.9, 5.2, H - 0.7, H - 0.5, 0.2, m["lamp"]))
parts.append(cyl("PendantCord", 3.9, 5.2, H - 0.5, H, 0.01, m["dark"], 8))
for i, y in enumerate((2.4, 4.5)):
    parts.append(box(f"Sconce{i}", -W / 2 + 0.04, -W / 2 + 0.2, y - 0.08, y + 0.08, 1.9, 2.1, m["lamp"], 0.02))

join("Diner", [p for p in parts if p.type == "MESH"])
cam_marker((0.6, 0.25, 1.45), (-0.2, 5.0, 1.2))
export(out_path("diner"), "story_diner")
if PREVIEW:
    preview(PREVIEW, "story_diner", cam_loc=(0.6, 0.35, 1.45), target=(-0.4, 5.0, 1.15), lens=18)
