# Zero-To-Hero story scene: the bike shop workshop (2D screen public/assets/backgrounds/life/bikeshop.jpg).
#   blender -b -P tools/blender/story_bikeshop.py -- [--preview out.png]
# Writes public/models/story/bikeshop.glb. Real dimensions: workbenches 0.9 m high and 0.7 m deep, bikes 700c (0.68 m wheels,
# 1.75 m long), helmets 0.3 m, window 1.8 m wide, ceiling 2.7 m.
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, bicycle, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, ring, shell, tube, window  # noqa: E402

reset_scene()
W, D, H = 5.0, 5.0, 2.7
m = mats({"floor": "#E4D9C6", "wall": "#F0E3D0", "ceil": "#F4F0E8", "wood": "#C99A62", "top": "#D9B27C", "metal": "#8D9196",
          "glass": "#E9F2F4", "frame": "#9A6A3A", "tire": "#222326", "navy": "#2F3A7A", "yellow": "#D9CB5A", "grey": "#7E868C",
          "bin": "#8FA5B5", "h0": "#4B5560", "h1": "#C8553A", "h2": "#8FA8BF", "h3": "#D9C45A", "mat": "#7A8087"})
helmets = [m[f"h{i}"] for i in range(4)]
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# back-wall window 1.8 m wide, sill 0.9 m
for k, (x0, x1, z0, z1) in enumerate(((-0.9, 0.9, 0.9, 0.96), (-0.9, 0.9, 2.1, 2.16), (-0.9, -0.84, 0.9, 2.16), (0.84, 0.9, 0.9, 2.16), (-0.03, 0.03, 0.9, 2.16))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.05, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", -0.87, 0.87, D - 0.02, D - 0.01, 0.96, 2.1, m["glass"], 0))
# workbenches along both side walls, 0.9 high, 0.7 deep, with an open lower shelf of crates
for side, x0, x1 in (("L", -W / 2, -W / 2 + 0.7), ("R", W / 2 - 0.7, W / 2)):
    parts.append(box(f"Bench{side}Top", x0, x1, 0.4, 3.6, 0.87, 0.9, m["top"], 0.005))
    for i, y in enumerate((0.42, 3.55)):
        parts.append(box(f"Bench{side}Side{i}", x0, x1, y, y + 0.05, 0, 0.87, m["wood"], 0))
    parts.append(box(f"Bench{side}Shelf", x0, x1, 0.4, 3.6, 0.35, 0.38, m["wood"], 0))
    for i in range(3):
        y = 0.6 + i * 1.0
        parts.append(box(f"Crate{side}{i}", x0 + 0.1, x1 - 0.1, y, y + 0.7, 0.38, 0.68, m["bin"], 0.01))
# helmet shelves on the right wall (three shelves, helmets 0.3 m)
for k in range(3):
    z = 1.35 + 0.35 * k
    parts.append(box(f"HelmetShelf{k}", W / 2 - 0.3, W / 2, 0.6, 3.6, z, z + 0.03, m["wood"], 0))
    for i in range(6):
        parts.append(cyl(f"Helmet{k}{i}", W / 2 - 0.15, 0.85 + i * 0.5, z + 0.03, z + 0.2, 0.14, helmets[(i + k) % 4], 10))
# hooks bar with wrenches on the left wall, two bikes hung by their wheels
parts.append(box("HookBar", -W / 2, -W / 2 + 0.03, 0.5, 2.4, 1.4, 1.46, m["metal"], 0))
parts += bicycle("HangA", -W / 2 + 0.25, 1.0, 1.6, m, m["navy"])
parts += bicycle("HangB", -W / 2 + 0.55, 1.5, 1.4, m, m["navy"])
# repair stand bike on a mat (yellow), and a bike on a work platform (grey)
parts.append(box("Mat", -1.5, -0.3, 2.9, 3.9, 0, 0.012, m["mat"], 0))
parts += bicycle("Stand", -0.9, 3.4, 0.03, m, m["yellow"])
parts.append(box("Platform", 0.5, 1.5, 3.0, 3.9, 0.3, 0.34, m["metal"], 0.01))
for i, (x, y) in enumerate(((0.55, 3.05), (1.45, 3.05), (0.55, 3.85), (1.45, 3.85))):
    parts.append(cyl(f"PlatformLeg{i}", x, y, 0.05, 0.3, 0.015, m["metal"], 8))
    parts.append(cyl(f"Caster{i}", x, y, 0, 0.05, 0.04, m["tire"], 8))
parts += bicycle("OnPlatform", 1.0, 3.45, 0.34, m, m["grey"], flip=-1)
parts.append(box("StoolSeat", -0.1, 0.2, 3.9, 4.2, 0.66, 0.69, m["metal"], 0.01))
for i, (x, y) in enumerate(((-0.08, 3.92), (0.18, 3.92), (-0.08, 4.18), (0.18, 4.18))):
    parts.append(cyl(f"StoolLeg{i}", x, y, 0, 0.66, 0.012, m["metal"], 6))
join("Bikeshop", [p for p in parts if p.type == "MESH"])
cam_marker((0.0, 0.1, 1.5), (0.0, D, 1.2))
export(out_path("bikeshop"), "story_bikeshop")
if PREVIEW:
    preview(PREVIEW, "story_bikeshop", cam_loc=(0.0, 0.1, 1.5), target=(0.0, D, 1.2), lens=15)
