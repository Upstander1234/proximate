# Zero-To-Hero story scene: the neighborhood bar (2D screen public/assets/backgrounds/life/bar.jpg).
#   blender -b -P tools/blender/story_bar.py -- [--preview out.png]
# Writes public/models/story/bar.glb. Real dimensions: bar top 1.1 m, stools 0.75 m seat, back shelves to 2.2 m, bottles 0.3 m,
# high tables 1.05 m, ceiling 3 m.
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
rng = random.Random(3)
W, D, H = 8.0, 9.0, 3.0
m = mats({"floor": "#5B4A3B", "wall": "#A9573A", "ceil": "#3A2C23", "wood": "#6A4529", "darkwood": "#43301F", "top": "#8A5B33",
          "glass": "#9DB7C4", "frame": "#3A2C23", "steel": "#B0B4B8", "iron": "#2A2A2C", "lamp": "#C86F4A", "bulb": "#FFD79A",
          "g0": "#D9E3D2", "g1": "#3E6B45", "g2": "#7A2E2E", "g3": "#E8E2D0"})
bottles = [m[f"g{i}"] for i in range(4)]
parts = shell(W, D, H, m)
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
# two windows in the right wall, the back wall is brick
parts += window("WinR0", W / 2, 3.2, 4.4, 1.0, 2.2, m, side=1)
parts += window("WinR1", W / 2, 6.0, 7.4, 1.0, 2.2, m, side=1)
# back bar: three open shelving bays on the left wall, 0.4 m deep, to 2.2 m, bottles on every shelf
for k in range(4):
    z = 0.95 + 0.4 * k
    parts.append(box(f"BackShelf{k}", -W / 2, -W / 2 + 0.4, 1.5, 8.2, z, z + 0.03, m["wood"], 0))
    y = 1.6
    while y < 8.1:
        parts.append(cyl(f"Bottle{k}", -W / 2 + 0.2, y, z + 0.03, z + 0.33, 0.04, rng.choice(bottles), 8))
        y += 0.14
for i, y in enumerate((1.5, 3.9, 6.3, 8.15)):
    parts.append(box(f"BayPost{i}", -W / 2, -W / 2 + 0.4, y, y + 0.05, 0, 2.2, m["wood"], 0))
parts.append(box("BackCounter", -W / 2, -W / 2 + 0.6, 1.5, 8.2, 0, 0.9, m["wood"], 0.01))
parts.append(box("BackCounterTop", -W / 2, -W / 2 + 0.62, 1.5, 8.2, 0.9, 0.94, m["top"], 0.008))
# bar: 0.6 m deep, 1.1 m high, plank front, foot rail
parts.append(box("BarFront", -2.6, -2.0, 1.2, 8.0, 0, 1.06, m["wood"], 0.01))
parts.append(box("BarTop", -2.7, -1.9, 1.2, 8.0, 1.06, 1.12, m["top"], 0.01))
parts.append(box("FootRail", -1.85, -1.8, 1.4, 7.8, 0.18, 0.22, m["iron"], 0))
for i in range(7):
    y = 1.9 + i * 0.95
    x = -1.35
    parts.append(cyl(f"StoolSeat{i}", x, y, 0.72, 0.77, 0.19, m["top"]))
    for k, (dx, dy) in enumerate(((-0.14, -0.14), (0.14, -0.14), (-0.14, 0.14), (0.14, 0.14))):
        parts.append(box(f"StoolLeg{i}{k}", x + dx - 0.015, x + dx + 0.015, y + dy - 0.015, y + dy + 0.015, 0, 0.72, m["darkwood"], 0))
    parts.append(cyl(f"StoolRing{i}", x, y, 0.27, 0.29, 0.17, m["darkwood"]))
# pendant lamps over the bar
for i in range(5):
    y = 1.8 + i * 1.5
    parts.append(cyl(f"Cord{i}", -2.3, y, 2.0, H, 0.008, m["iron"], 6))
    parts.append(cyl(f"Shade{i}", -2.3, y, 1.8, 2.0, 0.17, m["lamp"], 14))
    parts.append(cyl(f"Bulb{i}", -2.3, y, 1.75, 1.8, 0.05, m["bulb"], 8))
# high tables with stools on the right
for i, y in enumerate((2.0, 4.8, 7.4)):
    parts.append(box(f"TableTop{i}", 2.2, 3.0, y - 0.4, y + 0.4, 1.02, 1.05, m["top"], 0.005))
    parts.append(box(f"TablePole{i}", 2.57, 2.63, y - 0.03, y + 0.03, 0, 1.02, m["iron"], 0))
    parts.append(box(f"TableBase{i}", 2.4, 2.8, y - 0.2, y + 0.2, 0, 0.03, m["iron"], 0))
    for j, dy in enumerate((-0.6, 0.6)):
        parts.append(cyl(f"TStool{i}{j}", 2.6, y + dy, 0.68, 0.72, 0.17, m["top"]))
        for k, (dx, dz) in enumerate(((-0.12, -0.12), (0.12, 0.12))):
            parts.append(box(f"TStoolLeg{i}{j}{k}", 2.6 + dx - 0.015, 2.6 + dx + 0.015, y + dy + dz - 0.015, y + dy + dz + 0.015, 0, 0.68, m["darkwood"], 0))

join("Bar", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((0.6, 0.3, 1.5), (-1.5, D, 1.3))
export(out_path("bar"), "story_bar")
if PREVIEW:
    preview(PREVIEW, "story_bar", cam_loc=(1.2, 0.3, 1.5), target=(-1.2, D, 1.2), lens=16)
