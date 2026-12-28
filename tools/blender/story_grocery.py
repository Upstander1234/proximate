# Zero-To-Hero story scene: the grocery store aisle (2D screen public/assets/backgrounds/life/grocery.jpg).
#   blender -b -P tools/blender/story_grocery.py -- [--preview out.png]
# Writes public/models/story/grocery.glb. Real dimensions: aisle 2.4 m, gondola 1.8 m high and 0.45 m deep per side,
# shelves every 0.35 m, cans 0.07 m radius by 0.11 m, cereal boxes 0.2 x 0.07 x 0.3 m, basket 0.45 x 0.3 x 0.2 m.
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
rng = random.Random(7)
W, D, H = 9.0, 14.0, 3.0
m = mats({"floor": "#EEE3D6", "wall": "#F1E4CF", "ceil": "#F5F1E8", "shelf": "#D9D6D0", "upright": "#B9B4AA", "wood": "#C9A878",
          "basket": "#5C6166", "p0": "#D9482F", "p1": "#E8B53A", "p2": "#3E7DB8", "p3": "#58A15B", "p4": "#8E5DB0", "p5": "#F0ECE2", "p6": "#E58A3A"})
prod = [m[f"p{i}"] for i in range(7)]
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))


def gondola(tag, x0, x1, y0, y1, face_x):
    """One run of shelving between x0 and x1 along y; products face toward face_x (+1 or -1)."""
    near = face_x > 0   # a run facing +x has its shelves on its +x side, next to the aisle
    bx = x1 - 0.45 if near else x0 + 0.42
    parts.append(box(f"{tag}Back", bx, bx + 0.03, y0, y1, 0.0, 1.8, m["upright"], 0))
    for k in range(6):
        z = 0.12 + 0.35 * k
        sx0, sx1 = (x1 - 0.42, x1) if near else (x0, x0 + 0.42)
        parts.append(box(f"{tag}Shelf{k}", sx0, sx1, y0, y1, z, z + 0.025, m["shelf"], 0))
        if k == 5:
            continue
        y = y0 + 0.12
        while y < y1 - 0.12:
            cx = (sx0 + sx1) / 2
            kind = rng.random()
            c = rng.choice(prod)
            if kind < 0.5:
                parts.append(box(f"{tag}Box{k}", cx - 0.1, cx + 0.1, y - 0.035, y + 0.035, z + 0.025, z + 0.31, c, 0))
                y += 0.09
            else:
                for dx in (-0.1, 0.1):
                    parts.append(cyl(f"{tag}Can{k}", cx + dx, y, z + 0.025, z + 0.135, 0.035, c, 10))
                y += 0.09
    for i in range(int((y1 - y0) / 1.2) + 1):
        y = min(y0 + 1.2 * i, y1 - 0.03)
        parts.append(box(f"{tag}Post{i}", sx0, sx1, y - 0.02, y + 0.02, 0, 1.85, m["upright"], 0))


# two long gondolas make the aisle between them 2.4 m: left run faces +x, right run faces -x
gondola("L", -2.4, -1.2, 1.5, 11.0, +1)
gondola("R", 1.2, 2.4, 1.5, 11.0, -1)
# end-of-aisle wall shelving, products facing the camera
for k in range(5):
    z = 0.12 + 0.4 * k
    parts.append(box(f"EndShelf{k}", -1.2, 1.2, D - 0.45, D - 0.02, z, z + 0.025, m["shelf"], 0))
    for i in range(11):
        x = -1.1 + 0.2 * i
        parts.append(box(f"EndBox{k}{i}", x - 0.08, x + 0.08, D - 0.32, D - 0.22, z + 0.025, z + 0.31, rng.choice(prod), 0))
parts.append(box("EndUpright", -1.25, 1.25, D - 0.03, D, 0, 2.0, m["upright"], 0))
# a shopping basket on the floor, 0.45 x 0.3 x 0.2
parts.append(box("BasketFloor", 0.6, 1.05, 3.0, 3.3, 0.02, 0.04, m["basket"], 0))
for nm, a in (("BasketA", (0.6, 1.05, 3.0, 3.02)), ("BasketB", (0.6, 1.05, 3.28, 3.3)), ("BasketC", (0.6, 0.62, 3.0, 3.3)), ("BasketD", (1.03, 1.05, 3.0, 3.3))):
    parts.append(box(nm, a[0], a[1], a[2], a[3], 0.02, 0.22, m["basket"], 0))
# ceiling light panels, 0.6 x 1.2 m tiles
for i in range(4):
    parts.append(box(f"Light{i}", -0.6, 0.6, 1.5 + i * 3.0, 2.1 + i * 3.0, H - 0.02, H, m["p5"], 0))

join("Grocery", [p for p in parts if p.type == "MESH"])
cam_marker((0.0, 0.3, 1.55), (0.0, D, 1.3))
export(out_path("grocery"), "story_grocery")
if PREVIEW:
    preview(PREVIEW, "story_grocery", cam_loc=(0.0, 0.3, 1.55), target=(0.0, D, 1.2), lens=20)
