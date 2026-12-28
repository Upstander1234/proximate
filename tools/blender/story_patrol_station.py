# Zero-To-Hero story scene: the campus patrol station (2D screen public/assets/backgrounds/life/patrol_station.jpg).
#   blender -b -P tools/blender/story_patrol_station.py -- [--preview out.png]
# Writes public/models/story/patrol_station.glb. Real dimensions: room 5.0 x 4.5 x 2.6 m, two-seat sofa 1.9 x 0.9 m (seat 0.43 m), coffee table 1.1 x 0.55 x 0.45 m,
# whiteboard 1.8 x 1.0 m, steel shelving 0.9 x 0.45 x 1.8 m, jump bags 0.5 x 0.3 x 0.45 m, counter 1.2 x 0.55 x 0.9 m. Boards stay blank (no readable text).
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, chair, cyl, desk, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 5.0, 4.5, 2.6
m = mats({"floor": "#CFCBC0", "wall": "#E6D8B4", "ceil": "#D9D2C0", "sofa": "#2A3550", "throw": "#C9C9C5", "wood": "#C99A62", "top": "#D9B27C", "metal": "#8D9196", "seat": "#2A2C2E",
          "glass": "#CFE0EA", "frame": "#9A9EA2", "board": "#EEEEEA", "cork": "#B58850", "bag": "#B2262A", "aed": "#C9302C", "bin": "#D6E7F0", "radio": "#26292B", "rug": "#23325A",
          "mug": "#F2F0EA", "sign": "#1E2E50", "plant": "#4E7F45", "pot": "#C0B6A0", "light": "#F4F1E8"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts += window("Win", -W / 2, 0.6, 2.0, 0.9, 2.3, m, side=-1)
# back wall: blank whiteboard 1.8 x 1.0 m, radio charger bar with four radios, corkboard, steel shelving with jump bags, AED and clear bins
parts.append(box("WhiteboardFrame", -1.2, 0.6, D - 0.04, D, 1.3, 2.3, m["frame"], 0))
parts.append(box("WhiteboardFace", -1.15, 0.55, D - 0.05, D - 0.04, 1.35, 2.25, m["board"], 0))
parts.append(box("ChargerBar", -2.0, -1.4, D - 0.1, D, 1.45, 1.6, m["radio"], 0.01))
for i in range(4):
    parts.append(box(f"Radio{i}", -1.95 + i * 0.14, -1.85 + i * 0.14, D - 0.09, D - 0.04, 1.6, 1.9, m["radio"], 0.005))
parts.append(box("Corkboard", 0.8, 1.6, D - 0.05, D, 1.4, 2.3, m["cork"], 0))
sx0, sx1 = 1.75, 2.45
for k in range(4):
    z = 0.15 + k * 0.5
    parts.append(box(f"ShelfPlate{k}", sx0, sx1, D - 0.5, D - 0.05, z, z + 0.02, m["metal"], 0))
for i, (x, y) in enumerate(((sx0, D - 0.5), (sx1 - 0.03, D - 0.5), (sx0, D - 0.08), (sx1 - 0.03, D - 0.08))):
    parts.append(box(f"ShelfPost{i}", x, x + 0.03, y, y + 0.03, 0, 1.8, m["metal"], 0))
for i, x in enumerate((sx0 + 0.1, sx0 + 0.55)):
    parts.append(box(f"JumpBag{i}", x, x + 0.4, D - 0.45, D - 0.15, 1.67, 1.95, m["bag"], 0.04))
parts.append(box("Aed", sx0 + 0.2, sx0 + 0.5, D - 0.4, D - 0.15, 1.17, 1.4, m["aed"], 0.03))
for k, z in enumerate((0.17, 0.67)):
    for i, x in enumerate((sx0 + 0.05, sx0 + 0.38)):
        parts.append(box(f"Bin{k}{i}", x, x + 0.3, D - 0.45, D - 0.1, z + 0.02, z + 0.3, m["bin"], 0.01))
# sofa 1.9 x 0.9, seat 0.43, arms, back to 0.85, with a throw; coffee table 1.1 x 0.55 x 0.45 on a rug
parts.append(box("Rug", -1.8, 0.4, 0.8, 2.2, 0, 0.012, m["rug"], 0))
parts.append(box("SofaBase", -1.5, 0.4, 1.9, 2.8, 0.1, 0.43, m["sofa"], 0.05))
parts.append(box("SofaSeat", -1.35, 0.25, 1.9, 2.6, 0.43, 0.53, m["sofa"], 0.06))
parts.append(box("SofaBack", -1.5, 0.4, 2.6, 2.85, 0.43, 0.88, m["sofa"], 0.07))
for i, x in enumerate((-1.5, 0.25)):
    parts.append(box(f"SofaArm{i}", x, x + 0.15, 1.9, 2.8, 0.43, 0.68, m["sofa"], 0.06))
parts.append(box("Throw", 0.0, 0.25, 2.1, 2.7, 0.53, 0.75, m["throw"], 0.04))
parts.append(box("CoffeeTableTop", -1.4, -0.3, 0.9, 1.45, 0.42, 0.45, m["top"], 0.01))
for i, (x, y) in enumerate(((-1.38, 0.92), (-0.32, 0.92), (-1.38, 1.43), (-0.32, 1.43))):
    parts.append(box(f"CTLeg{i}", x - 0.03, x + 0.03, y - 0.03, y + 0.03, 0, 0.42, m["wood"], 0))
parts.append(box("Book", -1.2, -0.9, 1.0, 1.3, 0.45, 0.5, m["sign"], 0.01))
# left counter with coffee maker and mugs, desk and chair at the right with a phone
parts.append(box("CounterBody", -W / 2, -W / 2 + 0.55, 2.4, 3.6, 0, 0.88, m["wood"], 0.01))
parts.append(box("CounterTop", -W / 2, -W / 2 + 0.57, 2.38, 3.62, 0.88, 0.92, m["top"], 0.005))
parts.append(box("CoffeeMaker", -W / 2 + 0.1, -W / 2 + 0.35, 3.0, 3.3, 0.92, 1.3, m["radio"], 0.02))
for i, y in enumerate((2.55, 2.7, 2.85)):
    parts.append(cyl(f"Mug{i}", -W / 2 + 0.25, y, 0.92, 1.02, 0.04, m["mug"], 10))
parts.append(cyl("PlantPot", -W / 2 + 0.25, 3.5, 0.92, 1.02, 0.08, m["pot"], 10))
parts.append(cyl("Plant", -W / 2 + 0.25, 3.5, 1.02, 1.3, 0.12, m["plant"], 8))
parts += desk("Desk", 1.4, 2.3, 0.4, 1.6, m)
parts += chair("DeskChair", 1.85, 1.9, -1, m)
parts.append(box("Phone", 1.6, 1.9, 0.5, 0.75, 0.74, 0.82, m["radio"], 0.01))
for i in range(2):
    parts.append(box(f"Light{i}", -1.2 + i * 2.4, 0.2 + i * 2.4, 1.6, 1.75, H - 0.04, H, m["light"], 0))
join("Patrol", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((0.0, 0.2, 1.4), (0.0, D, 1.3))
export(out_path("patrol_station"), "story_patrol_station")
if PREVIEW:
    preview(PREVIEW, "story_patrol_station", cam_loc=(0.0, 0.2, 1.4), target=(0.0, D, 1.2), lens=14)
