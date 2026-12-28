# Zero-To-Hero story scene: the empty dorm room (2D screen public/assets/backgrounds/life/dorm_room.jpg).
#   blender -b -P tools/blender/story_dorm_room.py -- [--preview out.png]
# Writes public/models/story/dorm_room.glb. Real dimensions: room 3.6 x 4.2 x 2.5 m, full bed 1.37 x 1.9 m (mattress top 0.55 m),
# desk 1.2 x 0.6 x 0.74 m, chair seat 0.45 m, window 1.4 x 1.2 m at 0.9 m, moving boxes 0.45 x 0.4 x 0.4 m.
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, chair, cyl, desk, export, join, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
W, D, H = 3.6, 4.2, 2.5
m = mats({"floor": "#C9C5C0", "wall": "#E7D6B4", "ceil": "#F0EDE6", "top": "#D9B27C", "metal": "#8D9196", "seat": "#8A5A3A", "glass": "#CFE5F0",
          "frame": "#9CA0A5", "bed": "#2E3033", "sheet": "#F4F2EC", "box": "#B28B5C", "plant": "#4E7F45", "pot": "#C47B5A", "white": "#EDEBE5"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
for k, (x0, x1, z0, z1) in enumerate(((-0.4, 1.0, 0.9, 0.96), (-0.4, 1.0, 2.1, 2.16), (-0.4, -0.34, 0.9, 2.16), (0.94, 1.0, 0.9, 2.16), (0.28, 0.32, 0.9, 2.16))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.06, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", -0.37, 0.97, D - 0.03, D - 0.02, 0.96, 2.1, m["glass"], 0))
parts.append(box("WinSill", -0.45, 1.05, D - 0.14, D, 0.86, 0.9, m["frame"], 0))
# platform bed along the left wall, head toward the back wall
bx0, bx1, by0, by1 = -W / 2, -W / 2 + 1.37, 1.9, 3.8
parts.append(box("BedBase", bx0 + 0.05, bx1, by0, by1, 0.1, 0.32, m["bed"], 0.01))
parts.append(box("Headboard", bx0, bx1, by1 - 0.05, by1, 0.1, 0.85, m["bed"], 0.01))
for i, (x, y) in enumerate(((bx0 + 0.1, by0 + 0.05), (bx1 - 0.05, by0 + 0.05), (bx0 + 0.1, by1 - 0.1), (bx1 - 0.05, by1 - 0.1))):
    parts.append(box(f"BedLeg{i}", x - 0.04, x + 0.04, y - 0.04, y + 0.04, 0, 0.1, m["bed"], 0))
parts.append(box("Mattress", bx0 + 0.07, bx1 - 0.02, by0 + 0.02, by1 - 0.07, 0.32, 0.55, m["sheet"], 0.04))
for i, x in enumerate((bx0 + 0.4, bx0 + 0.95)):
    parts.append(box(f"Pillow{i}", x - 0.25, x + 0.25, by1 - 0.5, by1 - 0.1, 0.55, 0.68, m["sheet"], 0.05))
# desk under the window on the right, with chair, plant, printer
parts += desk("Desk", 0.5, 1.7, D - 0.6, D - 0.05, m)
parts += chair("DeskChair", 1.1, D - 1.1, -1, m)
parts.append(cyl("PlantPot", 0.8, D - 0.3, 0.74, 0.86, 0.07, m["pot"]))
parts.append(cyl("Plant", 0.8, D - 0.3, 0.86, 1.05, 0.1, m["plant"], 8))
parts.append(box("Printer", 1.3, 1.65, D - 0.5, D - 0.15, 0.74, 0.9, m["white"], 0.01))
# moving boxes stacked in the foreground corner and on the right
for i, (x, y, z, w_, d_, h_) in enumerate(((-1.4, 0.5, 0, 0.5, 0.45, 0.4), (-0.85, 0.5, 0, 0.5, 0.45, 0.4), (-1.4, 0.5, 0.4, 0.5, 0.45, 0.4), (1.3, 1.2, 0, 0.5, 0.45, 0.4))):
    parts.append(box(f"MovingBox{i}", x - w_ / 2, x + w_ / 2, y - d_ / 2, y + d_ / 2, z, z + h_, m["box"], 0.008))
join("Dorm", [p for p in parts if p.type == "MESH"])
cam_marker((0.9, 0.1, 1.35), (-0.3, D, 1.0))
export(out_path("dorm_room"), "story_dorm_room")
if PREVIEW:
    preview(PREVIEW, "story_dorm_room", cam_loc=(1.2, 0.1, 1.4), target=(-0.4, D, 0.9), lens=14)
