# Zero-To-Hero story scene: the coffee shop (2D screen public/assets/backgrounds/life/coffee.jpg).
#   blender -b -P tools/blender/story_coffee.py -- [--preview out.png]
# Writes public/models/story/coffee.glb. Real dimensions: counter 0.92 m, bar-height tables 1.05 m, chairs 0.45 m seat.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 6.0, 5.0, 2.8
m = mats({"floor": "#E3C9A2", "wall": "#EFE3CF", "ceil": "#F3EEE4", "wood": "#C99A62", "darkwood": "#8A5A32",
          "top": "#EDE7DA", "frame": "#9A6A3A", "glass": "#CFE3EA", "steel": "#B9BEC2", "dark": "#26292B",
          "board": "#23302D", "cup": "#F2F0EA", "plant": "#4E7F45", "pot": "#C47B5A"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts += window("WinL", -W / 2, 0.5, 2.4, 0.85, 2.2, m, side=-1)
parts += window("WinR", W / 2, 2.9, 4.4, 0.85, 2.2, m, side=1)
parts.append(box("WainscotBack", -W / 2, W / 2, D - 0.03, D, 0, 1.05, m["wood"], 0))
parts.append(box("WainscotL", -W / 2, -W / 2 + 0.03, 0, D, 0, 1.05, m["wood"], 0))
parts.append(box("WainscotR", W / 2 - 0.03, W / 2, 0, D, 0, 1.05, m["wood"], 0))

# counter along the back wall: 0.6 m deep, 0.92 m high, cabinets below
parts.append(box("CounterBody", -2.3, 2.3, D - 0.75, D - 0.15, 0, 0.88, m["wood"], 0.01))
parts.append(box("CounterTop", -2.35, 2.35, D - 0.78, D - 0.12, 0.88, 0.92, m["top"], 0.008))
for i in range(6):
    x = -2.3 + 0.77 * i
    parts.append(box(f"Door{i}", x + 0.04, x + 0.73, D - 0.77, D - 0.75, 0.08, 0.84, m["darkwood"], 0.005))
# machines on the counter (espresso 0.7 x 0.55 x 0.5, grinders, drip brewer)
parts.append(box("Espresso", -1.7, -1.0, D - 0.7, D - 0.2, 0.92, 1.4, m["steel"], 0.02))
parts.append(box("EspressoCups", -1.65, -1.1, D - 0.65, D - 0.35, 1.4, 1.48, m["cup"], 0.01))
parts.append(box("Brewer", -0.55, -0.15, D - 0.65, D - 0.25, 0.92, 1.42, m["steel"], 0.02))
parts.append(cyl("Grinder0", -0.35, D - 0.45, 1.42, 1.72, 0.09, m["dark"]))
parts.append(box("Toaster", 0.1, 0.65, D - 0.62, D - 0.3, 0.92, 1.2, m["steel"], 0.02))
parts.append(box("Brewer2", 0.8, 1.2, D - 0.65, D - 0.25, 0.92, 1.4, m["steel"], 0.02))
parts.append(cyl("Grinder1", 1.0, D - 0.45, 1.4, 1.7, 0.09, m["dark"]))

# upper cabinet, small board, big menu board (blank), floating shelf with dishes
parts.append(box("Upper", -2.2, -0.2, D - 0.35, D, 1.75, 2.45, m["wood"], 0.015))
parts.append(box("UpperDoors", -2.1, -0.3, D - 0.37, D - 0.35, 1.82, 2.38, m["glass"], 0))
parts.append(box("SmallBoard", 0.1, 1.0, D - 0.04, D, 1.45, 2.1, m["frame"], 0.01))
parts.append(box("SmallBoardFace", 0.15, 0.95, D - 0.05, D - 0.04, 1.5, 2.05, m["board"], 0))
parts.append(box("MenuFrame", 1.35, 2.85, D - 0.05, D, 1.4, 2.4, m["frame"], 0.01))
parts.append(box("MenuFace", 1.4, 2.8, D - 0.06, D - 0.05, 1.45, 2.35, m["board"], 0))
parts.append(box("Shelf", 1.35, 2.85, D - 0.25, D, 1.28, 1.31, m["wood"], 0.008))
for i in range(4):
    parts.append(cyl(f"Plate{i}", 1.8 + 0.25 * i, D - 0.13, 1.31, 1.34, 0.1, m["cup"]))


def chair(i, x, y, yaw):
    c = math.cos(yaw), math.sin(yaw)
    def p(dx, dy):
        return x + dx * c[0] - dy * c[1], y + dx * c[1] + dy * c[0]
    out = [box(f"Seat{i}", x - 0.21, x + 0.21, y - 0.21, y + 0.21, 0.44, 0.47, m["wood"], 0.01)]
    for k, (dx, dy) in enumerate(((-0.19, -0.19), (0.19, -0.19), (-0.19, 0.19), (0.19, 0.19))):
        out.append(box(f"ChairLeg{i}{k}", x + dx - 0.018, x + dx + 0.018, y + dy - 0.018, y + dy + 0.018, 0, 0.44, m["darkwood"], 0))
    out.append(box(f"ChairBack{i}", x - 0.2, x + 0.2, y + 0.19, y + 0.22, 0.47, 0.9, m["wood"], 0.01))
    return out


def table(i, x, y, h=1.05, r=0.35):
    return [cyl(f"Table{i}", x, y, h - 0.03, h, r, m["wood"]), cyl(f"Pole{i}", x, y, 0.03, h - 0.03, 0.03, m["dark"], 12), cyl(f"Base{i}", x, y, 0, 0.03, 0.22, m["dark"])]


for i, (x, y) in enumerate(((1.7, 1.6), (2.4, 2.9), (1.1, 2.5))):
    polyhaven("round_wooden_table_01", x, y, height=0.75)   # Poly Haven, CC0; 0.75 m high to suit the chair seats
for i, (x, y, yaw) in enumerate(((1.1, 1.9, math.pi), (2.2, 1.3, math.pi), (1.55, 2.9, 0), (-1.7, 1.2, 0), (-0.9, 1.7, math.pi))):
    polyhaven("painted_wooden_chair_02", x, y, yaw=yaw, height=0.9)
polyhaven("potted_plant_01", 2.7, 3.9, height=1.0)
for i, (x, y) in enumerate(((-1.2, 1.8), (1.2, 1.8))):
    parts.append(cyl(f"Recessed{i}", x, y, H - 0.02, H, 0.1, m["cup"]))

join("Coffee", [p for p in parts if p.type == "MESH"])
cam_marker((0.0, 0.2, 1.5), (0.0, D, 1.25))
export(out_path("coffee"), "story_coffee")
if PREVIEW:
    preview(PREVIEW, "story_coffee", cam_loc=(0.0, 0.25, 1.5), target=(0.0, D, 1.2), lens=18)
