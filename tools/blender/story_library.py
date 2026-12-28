# Zero-To-Hero story scene: the university library study floor (2D screen public/assets/backgrounds/life/library.jpg).
#   blender -b -P tools/blender/story_library.py -- [--preview out.png]
# Writes public/models/story/library.glb. Real dimensions: tables 1.6 x 0.8 x 0.74 m, chairs 0.45 m seat, bookcases 2.1 m.
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, bookcase, box, cam_marker, chair, cyl, desk, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
rng = random.Random(11)
W, D, H = 12.0, 14.0, 3.2
m = mats({"floor": "#EFE6D6", "wall": "#F3EBDD", "ceil": "#F4F1EA", "wood": "#B98550", "top": "#D9AE74", "metal": "#8D9196",
          "seat": "#B77A45", "glass": "#D6EAF2", "frame": "#EDE8DC", "lamp": "#3F8F5A", "screen": "#20242A", "b0": "#8A3B34",
          "b1": "#3C6E57", "b2": "#35577D", "b3": "#C9B58A", "b4": "#6E5A8A", "b5": "#A87A3A"})
books = [m[f"b{i}"] for i in range(6)]
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# tall window wall on the left, 0.9 m sill, in four bays
for i in range(4):
    y0 = 1.0 + i * 3.2
    parts += window(f"Win{i}", -W / 2, y0, y0 + 2.8, 0.9, 3.0, m, side=-1)
# bookcases along the window wall, back-to-back runs in the middle distance, tall case in the right foreground
parts += bookcase("LeftCases", -W / 2 + 0.35, 0.5, 11.5, +1, m, rng, books)
parts += bookcase("RightFront", W / 2 - 0.4, 1.2, 3.4, -1, m, rng, books, h=2.4)
parts.append(box("FarWallCase", -2.5, 5.5, D - 0.35, D - 0.05, 0, 2.1, m["wood"], 0))
# study tables with lamps and chairs (1.6 x 0.8 pairs set end to end)
k = 0
for row, x in enumerate((-3.2, -0.4)):
    for t in range(3):
        y0 = 2.2 + 3.0 * t
        parts += desk(f"T{row}{t}", x - 0.4, x + 0.4, y0, y0 + 1.6, m)
        # chairs along the two long sides, seat backs away from the table (facing +/-x is approximated by the back on the table's far side)
        for cy in (y0 + 0.4, y0 + 1.2):
            for sx in (x - 0.75, x + 0.75):
                k += 1
                c = chair(f"C{k}", sx, cy, 0, m)
                parts += c
        parts.append(cyl(f"LampBase{row}{t}", x, y0 + 0.4, 0.74, 0.76, 0.1, m["lamp"]))
        parts.append(box(f"LampArm{row}{t}", x - 0.02, x + 0.02, y0 + 0.38, y0 + 0.42, 0.76, 1.2, m["lamp"], 0))
        parts.append(cyl(f"LampShade{row}{t}", x, y0 + 0.4, 1.2, 1.3, 0.1, m["lamp"]))
# computer desks, 3 m back on the right
for t in range(3):
    y0 = 6.0 + 2.2 * t
    parts += desk(f"PC{t}", 2.6, 3.4, y0, y0 + 1.5, m)
    parts.append(box(f"Monitor{t}", 2.85, 3.15, y0 + 0.9, y0 + 0.93, 0.95, 1.27, m["screen"], 0.005))
    parts.append(box(f"MonitorStand{t}", 2.95, 3.05, y0 + 0.88, y0 + 0.95, 0.74, 0.95, m["metal"], 0))
# ceiling light strips 1.2 m
for i in range(4):
    parts.append(box(f"Strip{i}", -3.5, -2.3 + 0.0, 1.5 + i * 3.2, 1.55 + i * 3.2, H - 0.03, H, m["frame"], 0))

join("Library", [p for p in parts if p.type == "MESH"])
cam_marker((1.5, 0.4, 1.6), (-0.5, D, 1.2))
export(out_path("library"), "story_library")
if PREVIEW:
    preview(PREVIEW, "story_library", cam_loc=(2.5, 0.4, 1.6), target=(-1.0, D, 1.1), lens=16)
