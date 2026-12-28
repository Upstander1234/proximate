# Zero-To-Hero story scene: the grocery store aisle (2D screen public/assets/backgrounds/life/grocery.jpg).
#   blender -b -P tools/blender/story_grocery.py -- [--preview out.png]
# Writes public/models/story/grocery.glb. Real dimensions: aisle 2.4 m, gondola 1.8 m high and 0.45 m deep per side,
# shelves every 0.35 m, cans 0.07 m radius by 0.11 m, cereal boxes 0.2 x 0.07 x 0.3 m, basket 0.45 x 0.3 x 0.2 m.
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, tube, ring  # noqa: E402

reset_scene()
rng = random.Random(7)
W, D, H = 9.0, 14.0, 3.0
m = mats({"floor": "#EEE3D6", "wall": "#F1E4CF", "ceil": "#F5F1E8", "shelf": "#D9D6D0", "upright": "#B9B4AA", "wood": "#C9A878",
          "basket": "#5C6166", "p0": "#D9482F", "p1": "#E8B53A", "p2": "#3E7DB8", "p3": "#58A15B", "p4": "#8E5DB0", "p5": "#F0ECE2", "p6": "#E58A3A", "steelc": "#B9BEC2", "red": "#C8312B", "sign": "#2F6F4F", "glassj": "#DCE8E0", "pricetag": "#F7F3E6"})
prod = [m[f"p{i}"] for i in range(7)]
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))


def product(tag, cx, y, z, face, c):
    """One shelf item at (cx, y) standing on z, label toward face (+1 or -1 along x). Sizes: can 0.07 x 0.11 m, bottle 0.08 x 0.26 m, jar 0.09 x 0.14 m,
    cereal box 0.2 x 0.07 x 0.3 m, carton 0.07 x 0.07 x 0.24 m, bag 0.18 x 0.06 x 0.26 m. Returns the width it takes along y."""
    kind = rng.random()
    if kind < 0.28:      # can with a pale label band
        for dx in (-0.1, 0.1):
            parts.append(cyl(f"{tag}Can", cx + dx, y, z, z + 0.11, 0.035, c, 12))
            parts.append(cyl(f"{tag}CanBand", cx + dx, y, z + 0.03, z + 0.085, 0.0358, m["pricetag"], 12))
            parts.append(cyl(f"{tag}CanTop", cx + dx, y, z + 0.11, z + 0.113, 0.03, m["steelc"], 12))
        return 0.085
    if kind < 0.44:      # bottle
        parts.append(cyl(f"{tag}Bottle", cx, y, z, z + 0.19, 0.04, c, 14))
        parts.append(cyl(f"{tag}Neck", cx, y, z + 0.19, z + 0.25, 0.017, c, 10))
        parts.append(cyl(f"{tag}Cap", cx, y, z + 0.25, z + 0.265, 0.02, m["pricetag"], 10))
        parts.append(cyl(f"{tag}BottleLabel", cx, y, z + 0.06, z + 0.15, 0.0405, m["pricetag"], 14))
        return 0.095
    if kind < 0.56:      # jar with a lid
        parts.append(cyl(f"{tag}Jar", cx, y, z, z + 0.125, 0.045, m["glassj"], 14))
        parts.append(cyl(f"{tag}JarFill", cx, y, z + 0.01, z + 0.11, 0.044, c, 14))
        parts.append(cyl(f"{tag}Lid", cx, y, z + 0.125, z + 0.145, 0.047, m["red"], 14))
        return 0.105
    if kind < 0.8:       # cereal or pasta box, with a pale window on the facing side
        h = rng.choice((0.3, 0.26, 0.22))
        parts.append(box(f"{tag}Box", cx - 0.1, cx + 0.1, y - 0.035, y + 0.035, z, z + h, c, 0.004))
        parts.append(box(f"{tag}BoxLabel", cx - 0.07, cx + 0.07, y - 0.036, y + 0.036, z + h * 0.35, z + h * 0.8, m["pricetag"], 0.002))
        return 0.08
    if kind < 0.9:       # carton with a gable top
        parts.append(box(f"{tag}Carton", cx - 0.035, cx + 0.035, y - 0.035, y + 0.035, z, z + 0.2, c, 0.003))
        parts.append(box(f"{tag}Gable", cx - 0.03, cx + 0.03, y - 0.015, y + 0.015, z + 0.2, z + 0.25, c, 0.004))
        return 0.08
    parts.append(box(f"{tag}Bag", cx - 0.09, cx + 0.09, y - 0.03, y + 0.03, z, z + 0.26, c, 0.02))
    return 0.07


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
            y += product(f"{tag}P{k}", cx, y, z + 0.025, face_x, rng.choice(prod)) + 0.012
        # a price rail on the shelf lip
        parts.append(box(f"{tag}Rail{k}", (sx1 - 0.02) if near else sx0, sx1 if near else (sx0 + 0.02), y0, y1, z, z + 0.04, m["pricetag"], 0))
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
        parts.append(box(f"EndBox{k}{i}", x - 0.08, x + 0.08, D - 0.32, D - 0.22, z + 0.025, z + 0.31, rng.choice(prod), 0.004))
        parts.append(box(f"EndLabel{k}{i}", x - 0.055, x + 0.055, D - 0.325, D - 0.32, z + 0.1, z + 0.24, m["pricetag"], 0))
parts.append(box("EndUpright", -1.25, 1.25, D - 0.03, D, 0, 2.0, m["upright"], 0))
# a shopping basket on the floor, 0.45 x 0.3 x 0.2
parts.append(box("BasketFloor", 0.6, 1.05, 3.0, 3.3, 0.02, 0.04, m["basket"], 0))
for nm, a in (("BasketA", (0.6, 1.05, 3.0, 3.02)), ("BasketB", (0.6, 1.05, 3.28, 3.3)), ("BasketC", (0.6, 0.62, 3.0, 3.3)), ("BasketD", (1.03, 1.05, 3.0, 3.3))):
    parts.append(box(nm, a[0], a[1], a[2], a[3], 0.02, 0.22, m["basket"], 0))
# a shopping cart, 0.6 x 1.0 m footprint, basket top at 0.95 m, parked by the right gondola
cx0, cy0 = 0.45, 6.0
for sx in (-1, 1):
    parts.append(tube(f"CartTop{sx}", (cx0 + sx * 0.28, cy0 - 0.5, 0.93), (cx0 + sx * 0.3, cy0 + 0.5, 0.95), 0.012, m["steelc"]))
    parts.append(tube(f"CartLow{sx}", (cx0 + sx * 0.2, cy0 - 0.4, 0.5), (cx0 + sx * 0.2, cy0 + 0.45, 0.5), 0.01, m["steelc"]))
    parts.append(tube(f"CartLeg{sx}", (cx0 + sx * 0.22, cy0 - 0.38, 0.5), (cx0 + sx * 0.22, cy0 - 0.38, 0.12), 0.01, m["steelc"]))
    parts.append(tube(f"CartLegB{sx}", (cx0 + sx * 0.22, cy0 + 0.4, 0.5), (cx0 + sx * 0.22, cy0 + 0.4, 0.12), 0.01, m["steelc"]))
    for yy in (cy0 - 0.38, cy0 + 0.4):
        parts.append(cyl(f"CartWheel{sx}{yy}", cx0 + sx * 0.22, yy, 0.0, 0.1, 0.05, m["basket"], 10))
for k in range(5):
    yy = cy0 - 0.45 + k * 0.225
    parts.append(tube(f"CartBar{k}", (cx0 - 0.29, yy, 0.93), (cx0 - 0.2, yy, 0.5), 0.006, m["steelc"]))
    parts.append(tube(f"CartBarR{k}", (cx0 + 0.29, yy, 0.93), (cx0 + 0.2, yy, 0.5), 0.006, m["steelc"]))
parts.append(tube("CartHandle", (cx0 - 0.3, cy0 + 0.5, 0.95), (cx0 + 0.3, cy0 + 0.5, 0.95), 0.015, m["basket"]))
parts.append(box("CartSeat", cx0 - 0.25, cx0 + 0.25, cy0 + 0.3, cy0 + 0.34, 0.55, 0.9, m["steelc"], 0))
# a hanging aisle sign, 1.2 x 0.4 m at 2.4 m
parts.append(box("AisleSign", -0.6, 0.6, 5.0, 5.05, 2.35, 2.75, m["sign"], 0.01))
for sx in (-0.4, 0.4):
    parts.append(tube(f"SignWire{sx}", (sx, 5.02, 2.75), (sx, 5.02, H), 0.004, m["upright"]))
# ceiling light panels, 0.6 x 1.2 m tiles
for i in range(4):
    parts.append(box(f"Light{i}", -0.6, 0.6, 1.5 + i * 3.0, 2.1 + i * 3.0, H - 0.02, H, m["p5"], 0))

join("Grocery", [p for p in parts if p.type == "MESH"])
cam_marker((0.0, 0.3, 1.55), (0.0, D, 1.3))
export(out_path("grocery"), "story_grocery")
if PREVIEW:
    preview(PREVIEW, "story_grocery", cam_loc=(0.0, 0.3, 1.55), target=(0.0, D, 1.2), lens=20)
