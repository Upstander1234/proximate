# Zero-To-Hero story scene: the community college classroom (2D screen public/assets/backgrounds/life/community_college.jpg).
#   blender -b -P tools/blender/story_community_college.py -- [--preview out.png]
# Writes public/models/story/community_college.glb. Real dimensions: room 8 x 9 x 3 m, student desks 1.2 x 0.5 x 0.72 m with chairs at a 0.45 m seat,
# whiteboard 3.6 x 1.2 m at 0.9 m, window wall 1.8 m glazing above a 0.9 m sill, anatomy manikin 1.75 m on a stand.
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, chair, cyl, desk, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 8.0, 9.0, 3.0
m = mats({"floor": "#D9D6DC", "wall": "#E9D6D0", "ceil": "#F1EEF0", "top": "#D9A66C", "metal": "#8D9196", "seat": "#C9915A", "glass": "#CBBCE0", "frame": "#B7B2B8",
          "board": "#F4F4F2", "board2": "#2C3A33", "man": "#E3B9A4", "stand": "#8D9196", "light": "#F4F1F4", "dark": "#2B2D30", "box": "#3A3A3C"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("Baseboard", -W / 2, W / 2, D - 0.02, D, 0, 0.12, m["dark"], 0))
for i in range(3):
    y0 = 0.8 + i * 2.6
    parts += window(f"Win{i}", -W / 2, y0, y0 + 2.4, 0.9, 2.7, m, side=-1)
parts.append(box("BoardFrame", -0.2, 3.8, D - 0.04, D, 0.85, 2.15, m["frame"], 0))
parts.append(box("BoardFace", -0.15, 3.75, D - 0.05, D - 0.04, 0.9, 2.1, m["board"], 0))
parts.append(box("GreenBoard", 3.9, W / 2, D - 0.04, D, 0.9, 2.1, m["board2"], 0))
parts.append(box("Tray", 0.4, 3.2, D - 0.1, D - 0.04, 0.82, 0.85, m["frame"], 0))
# student desks, school pattern: 1.2 x 0.5 x 0.72 with a chair behind each, in two blocks (4 rows of two)
for blk, x0 in enumerate((-2.9, 0.6)):
    for r in range(4):
        y = 1.8 + r * 1.55
        for c in range(2):
            x = x0 + c * 1.35
            parts += desk(f"D{blk}{r}{c}", x, x + 1.2, y, y + 0.5, m, h=0.72)
            parts += chair(f"C{blk}{r}{c}", x + 0.6, y - 0.4, +1, m)
# teaching desk and an anatomy manikin 1.75 m on a stand, near the board
parts += desk("TeachDesk", 1.6, 3.4, D - 1.5, D - 0.8, m)
parts.append(box("Printer", 2.5, 2.9, D - 1.3, D - 1.0, 0.74, 0.88, m["box"], 0.02))
mx, my = -0.7, D - 0.9
parts.append(cyl("ManLegL", mx - 0.09, my, 0.0, 0.85, 0.07, m["man"], 8))
parts.append(cyl("ManLegR", mx + 0.09, my, 0.0, 0.85, 0.07, m["man"], 8))
parts.append(box("ManTorso", mx - 0.2, mx + 0.2, my - 0.1, my + 0.1, 0.85, 1.5, m["man"], 0.05))
parts.append(cyl("ManArmL", mx - 0.27, my, 0.85, 1.45, 0.05, m["man"], 8))
parts.append(cyl("ManArmR", mx + 0.27, my, 0.85, 1.45, 0.05, m["man"], 8))
parts.append(box("ManStand", mx - 0.35, mx + 0.35, my - 0.2, my + 0.2, 0.02, 0.05, m["stand"], 0))
for i in range(3):
    parts.append(box(f"Light{i}", -1.8 + i * 1.6, -0.6 + i * 1.6, 3.0 + i * 1.8, 3.15 + i * 1.8, H - 0.03, H, m["light"], 0))
join("Classroom", [p for p in parts if p.type == "MESH"])
cam_marker((0.8, 0.2, 1.5), (0.5, D, 1.2))
export(out_path("community_college"), "story_community_college")
if PREVIEW:
    preview(PREVIEW, "story_community_college", cam_loc=(1.0, 0.2, 1.6), target=(0.0, D, 1.1), lens=15)
