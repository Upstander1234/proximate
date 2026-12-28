# Zero-To-Hero story scene: the thrift shop (2D screen public/assets/backgrounds/life/thrift.jpg).
#   blender -b -P tools/blender/story_thrift.py -- [--preview out.png]
# Writes public/models/story/thrift.glb. Real dimensions: shop 4.6 x 5.2 x 2.6 m, clothes rails 1.7 m high and 1.4 m long, garments 0.55 m wide
# on 0.4 m hangers, counter 1.0 m high and 0.6 m deep, mirror 0.8 x 1.8 m, window 1.8 x 1.2 m at 0.9 m.
import math
import os
import random
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
rng = random.Random(21)
W, D, H = 4.6, 5.2, 2.6
m = mats({"floor": "#EBE0D2", "wall": "#EFE3D8", "ceil": "#F4F0E8", "wood": "#B98550", "dark": "#7A4F2D", "frame": "#EDE8DC", "glass": "#E9F2F4", "metal": "#8D9196",
          "reg": "#CFC8B4", "screen": "#3A4A52", "mirror": "#C9DCE6", "c0": "#3F6FA0", "c1": "#8A5A33", "c2": "#D9783A", "c3": "#4C6B4A", "c4": "#C9C2AE", "c5": "#A83A33", "c6": "#6F8FB8", "box": "#B59A72"})
clothes = [m[f"c{i}"] for i in range(7)]
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
for k, (x0, x1, z0, z1) in enumerate(((-0.9, 0.9, 0.9, 0.96), (-0.9, 0.9, 2.1, 2.16), (-0.9, -0.84, 0.9, 2.16), (0.84, 0.9, 0.9, 2.16), (-0.03, 0.03, 0.9, 2.16))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.05, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", -0.87, 0.87, D - 0.02, D - 0.01, 0.96, 2.1, m["glass"], 0))


def rail(tag, x0, x1, y0, y1, along, level=1.55, shelf=True):
    """A hanging rail 1.7 m high. along = 'y' (runs along y) or 'x'. Garments hang 0.55 m wide, 0.8 m long (shirts) or 1.1 (trousers)."""
    out = []
    if along == "y":
        xm = (x0 + x1) / 2
        out.append(box(f"{tag}Bar", xm - 0.015, xm + 0.015, y0, y1, level, level + 0.03, m["metal"], 0))
        for yy in (y0 + 0.03, y1 - 0.03):
            out.append(box(f"{tag}Leg", xm - 0.02, xm + 0.02, yy - 0.015, yy + 0.015, 0, level + 0.03, m["wood"], 0))
        y = y0 + 0.1
        while y < y1 - 0.1:
            ln = rng.choice((0.8, 0.8, 1.1))
            out.append(box(f"{tag}Garment", xm - 0.2, xm + 0.2, y, y + 0.05, level - ln, level - 0.05, rng.choice(clothes), 0))
            y += 0.07
    else:
        ym = (y0 + y1) / 2
        out.append(box(f"{tag}Bar", x0, x1, ym - 0.015, ym + 0.015, level, level + 0.03, m["metal"], 0))
        for xx in (x0 + 0.03, x1 - 0.03):
            out.append(box(f"{tag}Leg", xx - 0.015, xx + 0.015, ym - 0.02, ym + 0.02, 0, level + 0.03, m["wood"], 0))
        x = x0 + 0.1
        while x < x1 - 0.1:
            ln = rng.choice((0.8, 0.8, 1.1))
            out.append(box(f"{tag}Garment", x, x + 0.05, ym - 0.2, ym + 0.2, level - ln, level - 0.05, rng.choice(clothes), 0))
            x += 0.07
    return out


parts += rail("RackL", -W / 2 + 0.3, -W / 2 + 0.9, 0.8, 3.6, "y")
parts += rail("RackL2", -0.3, 0.3, 1.2, 2.6, "y")
parts += rail("RackBack", -1.4, 1.4, D - 1.0, D - 0.8, "x", level=1.45)
parts += rail("RackR", W / 2 - 0.9, W / 2 - 0.3, 1.0, 3.2, "y")
# folded stacks on shelves (denim) and a crate, a low unit under the back rail
for i in range(4):
    z = 0.12 + i * 0.3
    parts.append(box(f"Shelf{i}", -W / 2 + 0.3, -W / 2 + 0.9, 0.8, 3.6, z, z + 0.025, m["wood"], 0))
    for k in range(4):
        parts.append(box(f"Stack{i}{k}", -W / 2 + 0.35, -W / 2 + 0.85, 0.9 + k * 0.7, 1.45 + k * 0.7, z + 0.025, z + 0.2, rng.choice(clothes), 0.01))
parts.append(box("Crate", 1.0, 1.6, D - 0.6, D - 0.1, 0, 0.5, m["wood"], 0.01))
parts.append(box("CrateStack", 1.05, 1.55, D - 0.55, D - 0.15, 0.5, 0.65, m["c4"], 0.01))
parts.append(box("Cardboard", -1.2, -0.5, D - 0.6, D - 0.1, 0, 0.3, m["box"], 0.01))  # on the floor, below the window
# counter 1.0 m high, 0.6 m deep, with a register and a leaning mirror
parts.append(box("CounterBody", W / 2 - 0.7, W / 2, 3.6, D - 0.3, 0, 0.95, m["dark"], 0.01))
parts.append(box("CounterTop", W / 2 - 0.75, W / 2, 3.55, D - 0.25, 0.95, 1.0, m["wood"], 0.01))
# Poly Haven (CC0) at real size: cash register and a radio on the counter, an armchair, a rocking chair, a suitcase and a wicker basket on the floor
polyhaven("CashRegister_01", W / 2 - 0.35, 4.25, yaw=math.pi / 2, z=1.0, height=0.42)
polyhaven("boombox", W / 2 - 0.3, 4.95, yaw=math.pi / 2, z=1.0, height=0.3)
polyhaven("ArmChair_01", -0.7, 3.3, yaw=math.pi - 0.3, height=0.95)
polyhaven("Rockingchair_01", 0.9, 3.4, yaw=math.pi + 0.5, height=0.95)
polyhaven("wicker_basket_01", -1.5, 4.0, height=0.3)
parts.append(box("Mirror", W / 2 - 0.12, W / 2 - 0.06, 4.3, 5.1, 0.2, 1.9, m["mirror"], 0.01))
parts.append(box("MirrorFrame", W / 2 - 0.14, W / 2 - 0.12, 4.25, 5.15, 0.15, 1.95, m["wood"], 0))
join("Thrift", [p for p in parts if p.type == "MESH"])
cam_marker((0.2, 0.2, 1.5), (0.0, D, 1.2))
export(out_path("thrift"), "story_thrift")
# the rails' boxes become modeled garments (needs node)
subprocess.run(["node", os.path.join(os.path.dirname(__file__), "hang_garments.mjs"), out_path("thrift")], check=True)
if PREVIEW:
    preview(PREVIEW, "story_thrift", cam_loc=(0.2, 0.2, 1.5), target=(0.0, D, 1.1), lens=14)
