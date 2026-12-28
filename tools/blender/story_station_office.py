# Zero-To-Hero story scene: the EMS station office (2D screen public/assets/backgrounds/life/station_office.jpg).
#   blender -b -P tools/blender/story_station_office.py -- [--preview out.png]
# Writes public/models/story/station_office.glb. Real dimensions: office 4.6 x 4.6 x 2.7 m, desk 1.8 x 0.8 x 0.75 m, four-drawer file cabinet
# 0.46 x 0.62 x 1.32 m, whiteboard 2.4 x 1.2 m, window 2.0 x 1.1 m at 1.0 m onto the apparatus bay, ambulances 2.4 x 6.3 x 2.9 m.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
W, D, H = 4.6, 4.6, 2.7
m = mats({"floor": "#C9C7C0", "wall": "#EBD8AE", "ceil": "#F3EEE2", "desk": "#C98A4A", "cab": "#8A8E91", "board": "#F4F4EF", "frame": "#B98550", "glass": "#7A8FA8",
          "dark": "#26292B", "bin": "#5A5E62", "steel": "#B9BEC2", "pot": "#C47B5A", "plant": "#4E7F45", "paper": "#E3CE98", "cork": "#B58850", "white": "#F1EFE8",
          "red": "#D9483A", "bay": "#8E96A3", "clock": "#F5F2E8"})
m["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.2   # the bay shows through
m["glass"].surface_render_method = "BLENDED"
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("Baseboard", -W / 2, W / 2, D - 0.02, D, 0, 0.1, m["frame"], 0))
# window onto the apparatus bay: 2.0 x 1.1 m at 1.0 m, with a frame and a mullion; the bay is a second room behind it
for k, (x0, x1, z0, z1) in enumerate(((0.3, 2.3, 1.0, 1.06), (0.3, 2.3, 2.04, 2.1), (0.3, 0.36, 1.0, 2.1), (2.24, 2.3, 1.0, 2.1), (1.27, 1.33, 1.0, 2.1))):
    parts.append(box(f"WinFrame{k}", x0, x1, D - 0.06, D, z0, z1, m["frame"], 0))
parts.append(box("WinGlass", 0.36, 2.24, D - 0.03, D - 0.02, 1.06, 2.04, m["glass"], 0))
parts.append(box("BayFloor", -3.0, 6.0, D, D + 9.0, -0.05, 0, m["floor"], 0))
parts.append(box("BayBack", -3.0, 6.0, D + 9.0, D + 9.1, 0, 4.5, m["bay"], 0))
parts.append(box("BayCeil", -3.0, 6.0, D, D + 9.0, 4.5, 4.6, m["bay"], 0))
parts.append(box("BayWallL", -3.0, -2.9, D, D + 9.0, 0, 4.5, m["bay"], 0))
parts.append(box("BayWallR", 5.9, 6.0, D, D + 9.0, 0, 4.5, m["bay"], 0))
for i, (x, y) in enumerate(((0.5, D + 3.2), (3.4, D + 3.0))):
    parts.append(box(f"Amb{i}Body", x - 1.2, x + 1.2, y, y + 6.3, 0.5, 2.9, m["white"], 0.08))
    parts.append(box(f"Amb{i}Stripe", x - 1.21, x + 1.21, y, y + 6.3, 1.4, 1.65, m["red"], 0))
    parts.append(box(f"Amb{i}Base", x - 1.15, x + 1.15, y + 0.2, y + 6.1, 0.2, 0.5, m["dark"], 0))
# whiteboard 2.4 x 1.2 m on the left wall with a grid, desk with two monitors, keyboard, coffee maker, plant, papers
parts.append(box("Whiteboard", -W / 2, -W / 2 + 0.03, 0.4, 2.8, 1.2, 2.4, m["board"], 0))
for i in range(7):
    parts.append(box(f"GridV{i}", -W / 2 + 0.03, -W / 2 + 0.035, 0.4 + i * 0.4, 0.42 + i * 0.4, 1.2, 2.4, m["cab"], 0))
parts.append(box("DeskTop", -W / 2, -W / 2 + 0.8, 0.5, 2.3, 0.72, 0.75, m["desk"], 0.01))
parts.append(box("DeskSide", -W / 2 + 0.05, -W / 2 + 0.75, 0.52, 0.6, 0, 0.72, m["desk"], 0))
parts.append(box("DeskSide2", -W / 2 + 0.05, -W / 2 + 0.75, 2.2, 2.28, 0, 0.72, m["desk"], 0))
parts.append(box("DeskModesty", -W / 2 + 0.05, -W / 2 + 0.1, 0.52, 2.28, 0.2, 0.72, m["desk"], 0))
for i, y in enumerate((1.0, 1.6)):
    parts.append(box(f"Monitor{i}", -W / 2 + 0.2, -W / 2 + 0.24, y, y + 0.55, 0.95, 1.27, m["dark"], 0.005))
    parts.append(box(f"MonStand{i}", -W / 2 + 0.2, -W / 2 + 0.3, y + 0.22, y + 0.33, 0.75, 0.95, m["dark"], 0))
parts.append(box("Keyboard", -W / 2 + 0.45, -W / 2 + 0.65, 1.0, 1.45, 0.75, 0.765, m["dark"], 0.003))
polyhaven("vintage_electric_kettle", -W / 2 + 0.3, 0.75, z=0.75, height=0.26)
polyhaven("potted_plant_04", -W / 2 + 0.3, 0.45, z=0.75, height=0.3)   # Poly Haven, CC0
parts.append(box("Papers", -W / 2 + 0.45, -W / 2 + 0.75, 1.8, 2.1, 0.75, 0.83, m["paper"], 0.003))
parts.append(cyl("Wastebin", -W / 2 + 1.3, 1.5, 0, 0.35, 0.15, m["bin"], 10))
# two file cabinets 0.46 x 0.62 x 1.32 m (one four-drawer, one five) against the back wall, plant on top
parts.append(box("CabA", -0.9, -0.44, D - 0.65, D - 0.03, 0, 1.32, m["cab"], 0.01))
parts.append(box("CabB", -0.4, 0.06, D - 0.65, D - 0.03, 0, 1.15, m["cab"], 0.01))
for i in range(4):
    parts.append(box(f"CabDrawer{i}", -0.88, -0.46, D - 0.66, D - 0.65, 0.05 + i * 0.32, 0.3 + i * 0.32, m["steel"], 0))
polyhaven("potted_plant_02", -0.65, D - 0.34, z=1.32, height=0.45)
# clock, corkboard with notes, wall shelf with binders
parts.append(box("Corkboard", W / 2 - 0.04, W / 2, 1.9, 2.6, 1.4, 2.0, m["cork"], 0))
parts.append(box("Shelf", W / 2 - 0.25, W / 2, 2.8, 3.8, 1.2, 1.23, m["frame"], 0))
parts.append(box("Binder", W / 2 - 0.2, W / 2 - 0.03, 3.4, 3.55, 1.23, 1.55, m["dark"], 0))
parts.append(box("Light0", -1.0, 0.4, 1.0, 1.4, H - 0.02, H, m["white"], 0))
parts.append(box("Light1", 0.8, 2.2, 2.5, 2.9, H - 0.02, H, m["white"], 0))
# a rolling task chair at the desk and a steel shelf unit by the door (Poly Haven, CC0)
polyhaven("painted_wooden_chair_02", -W / 2 + 1.25, 1.4, yaw=math.pi / 2 * -1, height=0.9)
polyhaven("steel_frame_shelves_02", W / 2 - 0.4, 0.8, yaw=-math.pi / 2, height=1.9)
join("StationOffice", [p for p in parts if p.type == "MESH"])
cam_marker((0.5, 0.2, 1.45), (0.4, D, 1.35))
export(out_path("station_office"), "story_station_office")
if PREVIEW:
    preview(PREVIEW, "story_station_office", cam_loc=(0.8, 0.2, 1.45), target=(-0.1, D, 1.3), lens=16)
