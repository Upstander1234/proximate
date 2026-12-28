# Zero-To-Hero story scene: the studio apartment (2D screen public/assets/backgrounds/life/apartment.jpg).
#   blender -b -P tools/blender/story_apartment.py -- [--preview out.png]
# Writes public/models/story/apartment.glb. Real dimensions: queen bed 1.52 x 2.03 m (mattress top 0.55 m), desk 1.6 x 0.7 x 0.74 m,
# counter 0.9 m, dining table 0.8 m across at 0.74 m, ceiling 2.6 m, window 0.9 to 2.1 m.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, chair, cyl, desk, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 5.2, 5.6, 2.6
m = mats({"floor": "#D8B27A", "wall": "#F0E2CC", "ceil": "#F5F1E8", "wood": "#C99A62", "top": "#D9B27C", "metal": "#8D9196",
          "seat": "#C9BBA6", "glass": "#BFDDF0", "frame": "#4A4E52", "sheet": "#E8E2D4", "blanket": "#1F2F4F", "pillow": "#CFC4B0",
          "white": "#F2F0EA", "counter": "#D9D6CF", "steel": "#B9BEC2", "dark": "#26292B", "plant": "#4E7F45", "lampsh": "#F3D9A8"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# back-wall window, 1.9 m wide, sill 0.9 m: cut as frames around a glass pane
for k, (x0, x1, z0, z1) in enumerate(((-0.95, 0.95, 0.9, 0.96), (-0.95, 0.95, 2.1, 2.16), (-0.95, -0.89, 0.9, 2.16), (0.89, 0.95, 0.9, 2.16), (-0.03, 0.03, 0.9, 2.16))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.05, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", -0.92, 0.92, D - 0.02, D - 0.01, 0.96, 2.1, m["glass"], 0))
for i, x in enumerate((-1.25, 1.25)):
    parts.append(box(f"Curtain{i}", x - 0.28, x + 0.28, D - 0.12, D - 0.07, 0.1, 2.35, m["white"], 0))

# queen bed, head against the left wall, foot toward +x; mattress top 0.55 m
bx0, bx1, by0, by1 = -W / 2, -W / 2 + 2.03, 3.0, 4.52
parts.append(box("BedFrame", bx0, bx1, by0, by1, 0.18, 0.32, m["wood"], 0.01))
parts.append(box("Headboard", bx0, bx0 + 0.06, by0, by1, 0.18, 1.0, m["wood"], 0.01))
for i, (x, y) in enumerate(((bx0 + 0.04, by0 + 0.04), (bx1 - 0.04, by0 + 0.04), (bx0 + 0.04, by1 - 0.04), (bx1 - 0.04, by1 - 0.04))):
    parts.append(box(f"BedLeg{i}", x - 0.03, x + 0.03, y - 0.03, y + 0.03, 0, 0.18, m["wood"], 0))
parts.append(box("Mattress", bx0 + 0.06, bx1 - 0.02, by0 + 0.03, by1 - 0.03, 0.32, 0.55, m["sheet"], 0.04))
parts.append(box("Duvet", bx0 + 0.55, bx1 + 0.02, by0 - 0.02, by1 + 0.02, 0.5, 0.62, m["sheet"], 0.05))
parts.append(box("Throw", bx1 - 0.6, bx1 - 0.2, by0 - 0.03, by1 + 0.03, 0.52, 0.64, m["blanket"], 0.03))
for i, y in enumerate((by0 + 0.4, by1 - 0.4)):
    parts.append(box(f"Pillow{i}", bx0 + 0.1, bx0 + 0.5, y - 0.3, y + 0.3, 0.55, 0.7, m["pillow"], 0.05))
# nightstand: Poly Haven painted_wooden_nightstand (CC0), 0.5 m cube, beside the bed head
polyhaven("painted_wooden_nightstand", -W / 2 + 0.28, 4.82, yaw=math.pi / 2, height=0.62)
polyhaven("vintage_oil_lamp", -W / 2 + 0.28, 4.82, z=0.62, height=0.4)

# desk along the left wall near the camera: 0.7 deep, 1.6 long, 0.74 m high, with a laptop and an office chair
parts += desk("Desk", -W / 2, -W / 2 + 0.7, 0.4, 2.0, m)
parts.append(box("Laptop", -W / 2 + 0.2, -W / 2 + 0.55, 0.9, 1.2, 0.74, 0.75, m["steel"], 0.004))
parts.append(box("LaptopScreen", -W / 2 + 0.2, -W / 2 + 0.22, 0.9, 1.2, 0.75, 1.0, m["dark"], 0.004))
parts.append(box("WallShelf", -W / 2, -W / 2 + 0.25, 0.5, 2.3, 1.6, 1.63, m["wood"], 0.005))
parts.append(cyl("ChairPost", -W / 2 + 1.15, 1.2, 0.1, 0.45, 0.03, m["dark"], 10))
parts.append(cyl("ChairBase", -W / 2 + 1.15, 1.2, 0.05, 0.1, 0.3, m["dark"], 10))
parts.append(box("OfficeSeat", -W / 2 + 0.95, -W / 2 + 1.37, 1.0, 1.42, 0.45, 0.5, m["seat"], 0.03))
parts.append(box("OfficeBack", -W / 2 + 0.93, -W / 2 + 0.97, 1.0, 1.42, 0.5, 0.95, m["seat"], 0.03))

# kitchenette on the right wall: 0.6 deep counter at 0.9 m, upper cabinets, sink, hob, kettle, toaster
parts.append(box("KitchenBase", W / 2 - 0.6, W / 2, 1.8, D, 0, 0.88, m["white"], 0.01))
parts.append(box("KitchenTop", W / 2 - 0.62, W / 2, 1.8, D, 0.88, 0.92, m["counter"], 0.005))
parts.append(box("Sink", W / 2 - 0.5, W / 2 - 0.1, 4.0, 4.7, 0.9, 0.93, m["steel"], 0))
parts.append(box("Hob", W / 2 - 0.55, W / 2 - 0.05, 2.4, 3.1, 0.92, 0.935, m["dark"], 0))
parts.append(cyl("Kettle", W / 2 - 0.25, 5.0, 0.92, 1.12, 0.09, m["steel"]))
parts.append(box("Toaster", W / 2 - 0.4, W / 2 - 0.1, 5.2, 5.5, 0.92, 1.1, m["steel"], 0.02))
parts.append(box("Upper", W / 2 - 0.35, W / 2, 3.2, D, 1.5, 2.3, m["white"], 0.01))

# round dining table, 0.8 m across at 0.75 m, with two chairs (Poly Haven, CC0)
polyhaven("round_wooden_table_02", 1.4, 1.6, width=0.8)
polyhaven("painted_wooden_chair_02", 1.4, 2.2, yaw=math.pi, height=0.9)
polyhaven("painted_wooden_chair_02", 1.4, 1.0, yaw=0.0, height=0.9)
polyhaven("painted_wooden_shelves", W / 2 - 0.25, 1.1, yaw=-math.pi / 2, height=1.2)
polyhaven("potted_plant_02", -0.5, D - 0.4, height=0.9)
polyhaven("Television_01", W / 2 - 0.3, 0.0 + 0.0, yaw=0, z=-0.0, height=0.46) if False else None

join("Apartment", [p for p in parts if p.type == "MESH"])
cam_marker((0.2, 0.15, 1.45), (0.0, D, 1.1))
export(out_path("apartment"), "story_apartment")
if PREVIEW:
    preview(PREVIEW, "story_apartment", cam_loc=(0.4, 0.2, 1.45), target=(-0.2, D, 1.05), lens=16)
