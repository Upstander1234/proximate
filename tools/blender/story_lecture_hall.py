# Zero-To-Hero story scene: the university lecture hall (2D screen public/assets/backgrounds/life/lecture_hall.jpg).
#   blender -b -P tools/blender/story_lecture_hall.py -- [--preview out.png]
# Writes public/models/story/lecture_hall.glb. Real dimensions: rows 1.0 m apart rising 0.18 m each, writing desks 0.4 m deep at
# 0.74 m above the step, seats 0.5 m wide, aisle 1.2 m, stage 0.4 m up, screen 4.2 x 2.4 m, ceiling 4.5 m.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 12.0, 16.0, 4.5
m = mats({"floor": "#E3D3B8", "wall": "#EFE3C9", "ceil": "#F2EFE6", "wood": "#C58A52", "dark": "#26292B", "seat": "#8E989A", "frame": "#B6773E",
          "glass": "#E6F1F2", "board": "#3A4A42", "lectern": "#B98550", "plant": "#4E7F45", "pot": "#A9714E", "proj": "#D9D9D4"})
m["slide"] = material("S_slide", "#F4F4F0", emit=0.8)
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
for i in range(3):
    y0 = 3.0 + i * 3.6
    parts += window(f"Win{i}", -W / 2, y0, y0 + 2.6, 1.4, 3.6, m, side=-1)
# front: the stage is at the far end (+y). Rows step UP toward the camera end (y small = high), so the stage is the low point.
ROWS, SEATS = 8, 6
step = 0.18
stage_y = D - 3.0
for r in range(ROWS):
    y = 1.0 + r * 1.0                         # row position, near the camera = back row = highest
    z = (ROWS - r) * step
    parts.append(box(f"Step{r}", -W / 2, W / 2, y - 0.5, y + 0.5, z - 0.18, z, m["floor"], 0))
    for side, x0, x1 in (("L", -5.4, -0.6), ("R", 0.6, 5.4)):
        parts.append(box(f"Desk{r}{side}", x0, x1, y + 0.2, y + 0.45, z + 0.72, z + 0.75, m["wood"], 0.004))
        for k in range(SEATS):
            x = x0 + 0.4 + k * (x1 - x0 - 0.8) / (SEATS - 1)
            # an auditorium seat: cushion 0.44 x 0.4 at 0.43 m, backrest leaning 8 degrees to 0.95 m with a headrest roll, armrests at 0.63 m on steel standards
            parts.append(box(f"Seat{r}{side}{k}", x - 0.22, x + 0.22, y - 0.25, y + 0.15, z + 0.41, z + 0.47, m["seat"], 0.03))
            bk = box(f"Back{r}{side}{k}", x - 0.21, x + 0.21, y - 0.31, y - 0.25, z + 0.47, z + 0.9, m["seat"], 0.03)
            bk.rotation_euler = (math.radians(-8), 0, 0)   # about its own center: leans back, away from the stage
            parts.append(bk)
            parts.append(box(f"Head{r}{side}{k}", x - 0.2, x + 0.2, y - 0.33, y - 0.27, z + 0.88, z + 0.95, m["seat"], 0.025))
            for sx in (-0.245, 0.245):
                parts.append(box(f"Arm{r}{side}{k}{sx}", x + sx - 0.025, x + sx + 0.025, y - 0.2, y + 0.12, z + 0.61, z + 0.64, m["dark"], 0.012))
                parts.append(box(f"Std{r}{side}{k}{sx}", x + sx - 0.015, x + sx + 0.015, y - 0.02, y + 0.02, z, z + 0.61, m["dark"], 0.004))
            parts.append(box(f"SeatPost{r}{side}{k}", x - 0.015, x + 0.015, y - 0.02, y + 0.02, z, z + 0.41, m["dark"], 0.004))
        parts.append(box(f"DeskLegA{r}{side}", x0, x0 + 0.05, y + 0.22, y + 0.43, z, z + 0.72, m["frame"], 0))
        parts.append(box(f"DeskLegB{r}{side}", x1 - 0.05, x1, y + 0.22, y + 0.43, z, z + 0.72, m["frame"], 0))
# stage at the far end, 0.4 m up over the front step, with a wood panel wall, screen 4.2 x 2.4 m, lectern, projector, door
parts.append(box("Stage", -W / 2, W / 2, stage_y, D, 0, 0.4, m["wood"], 0.01))
parts.append(box("PanelWall", -W / 2, W / 2, D - 0.05, D, 0.4, 1.4, m["frame"], 0))
parts.append(box("Chalkboard", -5.8, 5.8, D - 0.04, D, 1.4, 2.5, m["board"], 0))
parts.append(box("ScreenCase", -2.3, 2.3, D - 0.2, D - 0.04, 3.4, 3.55, m["dark"], 0))
parts.append(box("ScreenFrame", -2.2, 2.2, D - 0.06, D - 0.04, 1.0, 3.4, m["dark"], 0))
parts.append(box("ScreenFace", -2.1, 2.1, D - 0.07, D - 0.06, 1.1, 3.35, m["slide"], 0))
parts.append(box("LecternBody", -3.2, -2.5, stage_y + 1.2, stage_y + 1.8, 0.4, 1.4, m["lectern"], 0.01))
parts.append(box("Door", W / 2 - 2.3, W / 2 - 1.3, D - 0.06, D, 0.4, 2.5, m["frame"], 0))
parts.append(box("Projector", -0.3, 0.3, 6.0, 6.5, H - 0.55, H - 0.35, m["proj"], 0.02))
parts.append(cyl("ProjMount", 0, 6.25, H - 0.35, H, 0.02, m["dark"], 6))
parts.append(cyl("Pot", -3.9, stage_y + 1.0, 0.4, 0.7, 0.2, m["pot"]))
parts.append(cyl("Plant", -3.9, stage_y + 1.0, 0.7, 1.8, 0.28, m["plant"], 8))
for i in range(4):
    parts.append(box(f"Light{i}", -0.4, 0.4, 2.0 + i * 3.4, 2.6 + i * 3.4, H - 0.02, H, m["proj"], 0))

join("LectureHall", [p for p in parts if p.type == "MESH"])
cam_marker((0.5, 0.3, 3.0), (0.0, D, 1.8))
export(out_path("lecture_hall"), "story_lecture_hall")
if PREVIEW:
    preview(PREVIEW, "story_lecture_hall", cam_loc=(0.5, 0.2, 3.0), target=(-0.2, D, 1.8), lens=15)
