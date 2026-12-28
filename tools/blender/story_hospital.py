# Zero-To-Hero story scene: the emergency department hallway (2D screen public/assets/backgrounds/life/hospital.jpg).
#   blender -b -P tools/blender/story_hospital.py -- [--preview out.png]
# Writes public/models/story/hospital.glb. Real dimensions: corridor 3.4 m wide, curtained bays 3 m wide and 3 m deep,
# curtain tracks at 2.3 m, hand rail 0.9 m, stretcher 2.0 x 0.75 m at 0.85 m, ceiling 2.8 m.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene, shell, tube  # noqa: E402

reset_scene()
W, D, H = 3.4, 22.0, 2.8
m = mats({"floor": "#EFE7E9", "wall": "#F0D9B8", "ceil": "#F4F1EA", "curtain": "#EBDDB6", "track": "#A9ADB2", "rail": "#8E8FA6",
          "post": "#E6D6B8", "screen": "#1E2226", "cab": "#E3D2B0", "mat": "#9FB6CC", "metal": "#B9BEC2", "tire": "#2A2B2D", "glass": "#DDEAF0", "frame": "#E8E2D2"})
parts = shell(W, D, H, m)
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("HandRail", W / 2 - 0.06, W / 2, 0, D, 0.88, 0.98, m["rail"], 0.01))
parts.append(box("Baseboard", W / 2 - 0.05, W / 2, 0, D, 0, 0.18, m["rail"], 0))
# left side: five curtained bays, 3 m wide each, 3 m deep behind the corridor edge (x < -W/2), separated by 0.2 m posts
parts.append(box("BayBackWall", -W / 2 - 3.0, -W / 2 - 2.88, 0, D, 0, H, m["wall"], 0))
parts.append(box("BayFloor", -W / 2 - 3.0, -W / 2, 0, D, -0.05, 0, m["floor"], 0))
parts.append(box("BayCeil", -W / 2 - 3.0, -W / 2, 0, D, H, H + 0.05, m["ceil"], 0))
for i in range(6):
    y = 1.0 + i * 3.0
    parts.append(box(f"BayPost{i}", -W / 2 - 0.12, -W / 2 + 0.08, y - 0.1, y + 0.1, 0, H, m["post"], 0))
for i in range(5):
    y0 = 1.0 + i * 3.0 + 0.1
    y1 = y0 + 2.8
    parts.append(box(f"Track{i}", -W / 2 - 0.02, -W / 2 + 0.02, y0, y1, 2.28, 2.32, m["track"], 0))
    # curtain drawn most of the way across: two panels, 1.0 m of cloth each, hung from 2.3 m to 0.35 m
    for k, (a, b) in enumerate(((y0, y0 + 1.0), (y1 - 0.9, y1))):
        parts.append(box(f"Curtain{i}{k}", -W / 2 - 0.03, -W / 2 + 0.03, a, b, 0.35, 2.3, m["curtain"], 0))
    parts.append(box(f"BayBase{i}", -W / 2 - 2.98, -W / 2 - 2.88, y0, y1, 0, 0.9, m["cab"], 0))
    parts.append(box(f"BayMonitor{i}", -W / 2 - 2.9, -W / 2 - 2.86, y0 + 1.0, y0 + 1.5, 1.6, 1.9, m["screen"], 0))
# parked stretcher by the right wall, 2.0 x 0.75 m, mattress at 0.85 m, X frame and casters
sx0, sx1 = W / 2 - 0.9, W / 2 - 0.15
parts.append(box("StretcherMat", sx0, sx1, 11.0, 13.0, 0.82, 0.88, m["mat"], 0.03))
parts.append(box("StretcherDeck", sx0 + 0.03, sx1 - 0.03, 11.02, 12.98, 0.78, 0.82, m["metal"], 0))
parts.append(tube("XA", (sx0 + 0.1, 11.4, 0.15), (sx1 - 0.1, 12.6, 0.78), 0.02, m["metal"]))
parts.append(tube("XB", (sx1 - 0.1, 11.4, 0.15), (sx0 + 0.1, 12.6, 0.78), 0.02, m["metal"]))
for i, (x, y) in enumerate(((sx0 + 0.1, 11.2), (sx1 - 0.1, 11.2), (sx0 + 0.1, 12.8), (sx1 - 0.1, 12.8))):
    parts.append(cyl(f"Caster{i}", x, y, 0, 0.1, 0.05, m["tire"], 10))
# nurses station and supply cabinets at the far end, with a window
parts.append(box("StationDesk", -1.5, 1.0, D - 1.2, D - 0.4, 0, 1.05, m["cab"], 0.01))
parts.append(box("StationTop", -1.55, 1.05, D - 1.25, D - 0.35, 1.05, 1.09, m["frame"], 0.005))
for i, x in enumerate((-0.8, 0.3)):
    parts.append(box(f"StationMonitor{i}", x, x + 0.5, D - 0.8, D - 0.76, 1.15, 1.45, m["screen"], 0))
parts.append(box("SupplyCab", 1.0, 1.7, D - 0.7, D - 0.1, 0, 2.0, m["cab"], 0.01))
for k, (x0, x1, z0, z1) in enumerate(((-0.8, 0.8, 1.0, 1.06), (-0.8, 0.8, 2.0, 2.06), (-0.8, -0.74, 1.0, 2.06), (0.74, 0.8, 1.0, 2.06))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.04, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", -0.74, 0.74, D - 0.02, D - 0.01, 1.06, 2.0, m["glass"], 0))
# wall monitor and whiteboard on the right wall
parts.append(box("WallMonitor", W / 2 - 0.05, W / 2, 7.0, 7.7, 1.4, 1.8, m["screen"], 0))
parts.append(box("Whiteboard", W / 2 - 0.04, W / 2, 8.2, 9.4, 1.4, 2.0, m["frame"], 0))
# ceiling light panels, 0.6 x 1.2 m
for i in range(8):
    parts.append(box(f"Light{i}", -0.3, 0.3, 1.5 + i * 2.6, 2.7 + i * 2.6, H - 0.02, H, m["frame"], 0))

# Poly Haven (CC0) at real size: a wheelchair (0.82 x 1.09 x 1.10 m) parked by the right wall and a first aid box on the station desk
polyhaven("wheelchair_01", W / 2 - 0.55, 7.0, yaw=-math.pi / 2, height=1.10)
polyhaven("medical_box", -1.2, D - 0.8, z=1.09, height=0.098)
join("Hospital", [p for p in parts if p.type == "MESH"])
cam_marker((-0.2, 0.2, 1.55), (0.1, D, 1.3))
export(out_path("hospital"), "story_hospital")
if PREVIEW:
    preview(PREVIEW, "story_hospital", cam_loc=(-0.2, 0.2, 1.55), target=(0.2, D, 1.3), lens=16)
