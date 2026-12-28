# Zero-To-Hero story scene: the EMS station breakroom (2D screen public/assets/backgrounds/life/station_breakroom.jpg).
#   blender -b -P tools/blender/story_station_breakroom.py -- [--preview out.png]
# Writes public/models/story/station_breakroom.glb. Real dimensions: room 4.6 x 5.0 x 2.6 m, double locker 0.6 x 0.46 x 1.8 m, three-seat sofa
# 2.0 x 0.9 m (seat 0.43 m), round table 0.9 m across at 0.74 m, counter 0.9 m x 0.6 m, microwave 0.5 x 0.4 x 0.3 m, 42-inch TV 0.95 x 0.55 m.
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, chair, cyl, export, join, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
W, D, H = 4.6, 5.0, 2.6
m = mats({"floor": "#E8DFCC", "wall": "#EDD9A8", "ceil": "#F1EBDC", "locker": "#6F8570", "sofa": "#25305A", "throw": "#5B6334", "table": "#D9B27C", "metal": "#8D9196",
          "seat": "#C23B33", "black": "#26292B", "wood": "#B5703A", "counter": "#EFEAE0", "steel": "#B9BEC2", "mug": "#F1EFE8", "frame": "#D9B27C", "glass": "#EAD8B8", "door": "#A8977A"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# a door on the left wall near the camera (0.9 x 2.05 m) and a window 1.3 x 1.2 m on the back wall
parts.append(box("Door", -W / 2, -W / 2 + 0.06, 0.4, 1.3, 0, 2.05, m["door"], 0))
parts.append(box("DoorGlass", -W / 2 + 0.06, -W / 2 + 0.07, 0.6, 0.75, 1.1, 1.9, m["glass"], 0))
for k, (x0, x1, z0, z1) in enumerate(((0.6, 1.9, 0.95, 1.01), (0.6, 1.9, 2.15, 2.21), (0.6, 0.66, 0.95, 2.21), (1.84, 1.9, 0.95, 2.21), (1.23, 1.27, 0.95, 2.21))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.05, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", 0.66, 1.84, D - 0.02, D - 0.01, 1.01, 2.15, m["glass"], 0))
# double locker 0.6 wide, 1.8 high, with vents
parts.append(box("Locker", -W / 2 + 0.05, -W / 2 + 0.51, 1.5, 2.1, 0, 1.8, m["locker"], 0.01))
parts.append(box("LockerSplit", -W / 2 + 0.5, -W / 2 + 0.52, 1.8, 1.82, 0, 1.8, m["black"], 0))
# sofa: three seats 2.0 x 0.9, seat 0.43, back to 0.85, arms; against the back wall left of the window
sx0, sx1, sy0, sy1 = -1.5, 0.5, D - 1.0, D - 0.1
parts.append(box("SofaBase", sx0, sx1, sy0, sy1, 0.1, 0.43, m["sofa"], 0.04))
parts.append(box("SofaSeat", sx0 + 0.15, sx1 - 0.15, sy0, sy1 - 0.2, 0.43, 0.52, m["sofa"], 0.05))
parts.append(box("SofaBack", sx0, sx1, sy1 - 0.25, sy1, 0.43, 0.85, m["sofa"], 0.06))
for i, x in enumerate((sx0, sx1 - 0.15)):
    parts.append(box(f"SofaArm{i}", x, x + 0.15, sy0, sy1, 0.43, 0.65, m["sofa"], 0.05))
parts.append(box("Throw", sx0 + 0.1, sx0 + 0.55, sy0 + 0.1, sy1 - 0.2, 0.52, 0.58, m["throw"], 0.03))
# round table 0.9 m across at 0.74 m with three chairs
parts.append(cyl("TableTop", 0.6, 2.3, 0.71, 0.74, 0.45, m["table"]))
parts.append(cyl("TablePole", 0.6, 2.3, 0.03, 0.71, 0.04, m["black"], 10))
parts.append(cyl("TableBase", 0.6, 2.3, 0, 0.03, 0.3, m["black"]))
parts += chair("ChairA", 0.6, 1.5, +1, m)
parts += chair("ChairB", 1.4, 2.5, 0, m)
parts += chair("ChairC", -0.2, 2.5, 0, m)
# kitchen counter along the right wall: 0.9 m high, 0.6 deep, microwave, two mugs, and a wall-mounted TV
parts.append(box("CounterBody", W / 2 - 0.6, W / 2, 1.2, D - 0.2, 0, 0.88, m["wood"], 0.01))
parts.append(box("CounterTop", W / 2 - 0.62, W / 2, 1.2, D - 0.2, 0.88, 0.92, m["counter"], 0.005))
parts.append(box("Microwave", W / 2 - 0.5, W / 2 - 0.1, 3.2, 3.7, 0.92, 1.22, m["steel"], 0.02))
for i, y in enumerate((2.3, 2.5)):
    parts.append(cyl(f"Mug{i}", W / 2 - 0.3, y, 0.92, 1.02, 0.045, m["mug"], 10))
parts.append(box("TV", W / 2 - 0.06, W / 2, 2.0, 3.0, 1.55, 2.1, m["black"], 0.01))
parts.append(box("Light0", -0.5, 0.5, 1.5, 2.1, H - 0.02, H, m["counter"], 0))
join("Breakroom", [p for p in parts if p.type == "MESH"])
cam_marker((0.2, 0.2, 1.45), (0.2, D, 1.1))
export(out_path("station_breakroom"), "story_station_breakroom")
if PREVIEW:
    preview(PREVIEW, "story_station_breakroom", cam_loc=(0.2, 0.2, 1.45), target=(0.2, D, 1.05), lens=15)
