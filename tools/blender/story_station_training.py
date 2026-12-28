# Zero-To-Hero story scene: the station training room (2D screen public/assets/backgrounds/life/station_training.jpg).
#   blender -b -P tools/blender/story_station_training.py -- [--preview out.png]
# Writes public/models/story/station_training.glb. Real dimensions: room 6 x 7 x 2.8 m, folding tables 1.8 x 0.75 x 0.74 m, chairs 0.45 m seat,
# CPR manikin torsos 0.5 x 0.35 m on 0.7 x 1.7 m mats, whiteboard 2.4 x 1.2 m, shelf 0.3 m deep at 1.6 m, AED cart 0.8 x 0.5 x 0.9 m.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, chair, cyl, desk, export, join, mats, out_path, preview, reset_scene, shell, tube, window  # noqa: E402

reset_scene()
W, D, H = 6.0, 7.0, 2.8
m = mats({"floor": "#E9DFCB", "wall": "#F0DEB4", "ceil": "#F3EBDA", "wood": "#B9783E", "top": "#D9B27C", "metal": "#4A4F55", "seat": "#9A6A3A", "glass": "#EAD8B8",
          "frame": "#B9783E", "mat": "#232F55", "manikin": "#E8D9BE", "board": "#F6F4EC", "bag0": "#4A5A3C", "bag1": "#243050", "aed": "#E6C73A", "cart": "#A9AEB3", "lamp": "#E8B56A", "clock": "#F2EFE4"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("Wainscot", -W / 2, W / 2, D - 0.03, D, 0, 1.0, m["wood"], 0))
parts.append(box("WainscotL", -W / 2, -W / 2 + 0.03, 0, D, 0, 1.0, m["wood"], 0))
for i in range(3):
    y0 = 0.4 + i * 2.1
    parts += window(f"Win{i}", -W / 2, y0, y0 + 1.9, 1.0, 2.5, m, side=-1)
# whiteboard 2.4 x 1.2 m, clock, shelf with duffel bags and backpacks on the right wall
parts.append(box("BoardFrame", 0.2, 2.8, D - 0.04, D, 1.1, 2.4, m["frame"], 0))
parts.append(box("BoardFace", 0.3, 2.7, D - 0.05, D - 0.04, 1.2, 2.3, m["board"], 0))
parts.append(cyl("Clock", 3.4, D - 0.03, 2.1, 2.14, 0.15, m["clock"], 16))
parts[-1].rotation_euler = (1.5708, 0, 0)
for k, z in enumerate((1.5, 2.0)):
    parts.append(box(f"Shelf{k}", W / 2 - 0.35, W / 2, 3.8, 6.2, z, z + 0.03, m["wood"], 0))
    for i in range(4):
        parts.append(box(f"Bag{k}{i}", W / 2 - 0.3, W / 2 - 0.05, 3.9 + i * 0.55, 4.35 + i * 0.55, z + 0.03, z + 0.33, m[f"bag{i % 2}"], 0.04))
# AED on a cart 0.8 x 0.5 x 0.9 m at the right wall
parts.append(box("CartTop", W / 2 - 0.6, W / 2 - 0.1, 2.0, 2.8, 0.88, 0.9, m["cart"], 0))
parts.append(box("CartShelf", W / 2 - 0.6, W / 2 - 0.1, 2.0, 2.8, 0.3, 0.32, m["cart"], 0))
for i, (x, y) in enumerate(((W / 2 - 0.58, 2.02), (W / 2 - 0.12, 2.02), (W / 2 - 0.58, 2.78), (W / 2 - 0.12, 2.78))):
    parts.append(cyl(f"CartPost{i}", x, y, 0.06, 0.9, 0.012, m["cart"], 6))
    parts.append(cyl(f"CartCaster{i}", x, y, 0, 0.06, 0.03, m["metal"], 8))
parts.append(box("Aed", W / 2 - 0.5, W / 2 - 0.2, 2.2, 2.6, 0.9, 1.1, m["aed"], 0.03))
# two folding tables 1.8 x 0.75 with chairs, and three manikins on mats
for i, (x0, y0) in enumerate(((-2.3, 0.8), (-1.0, 3.2))):
    parts += desk(f"Table{i}", x0, x0 + 0.75, y0, y0 + 1.8, m)
    polyhaven("plastic_monobloc_chair_01", x0 + 1.15, y0 + 0.5, yaw=-math.pi / 2, height=0.88)   # Poly Haven, CC0
    polyhaven("plastic_monobloc_chair_01", x0 + 1.15, y0 + 1.3, yaw=-math.pi / 2 + 0.2, height=0.88)
for i in range(3):
    y = 1.0 + i * 1.0
    x = 1.0
    parts.append(box(f"Mat{i}", x - 0.35, x + 1.35, y - 0.35, y + 0.35, 0, 0.015, m["mat"], 0))
    parts.append(box(f"ManikinTorso{i}", x + 0.3, x + 0.8, y - 0.175, y + 0.175, 0.015, 0.22, m["manikin"], 0.05))
    parts.append(cyl(f"ManikinHead{i}", x + 0.1, y, 0.015, 0.2, 0.09, m["manikin"], 10))
for i, x in enumerate((-0.8, 1.2)):
    parts.append(cyl(f"Pendant{i}", x, 3.0, 2.2, 2.45, 0.2, m["lamp"], 14))
    parts.append(cyl(f"PendantCord{i}", x, 3.0, 2.45, H, 0.008, m["metal"], 6))
join("Training", [p for p in parts if p.type == "MESH"])
cam_marker((1.0, 0.2, 1.45), (-0.5, D, 1.2))
export(out_path("station_training"), "story_station_training")
if PREVIEW:
    preview(PREVIEW, "story_station_training", cam_loc=(1.5, 0.2, 1.5), target=(-0.5, D, 1.0), lens=15)
