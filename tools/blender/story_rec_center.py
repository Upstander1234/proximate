# Zero-To-Hero story scene: the rec center gym (2D screen public/assets/backgrounds/life/rec_center.jpg).
#   blender -b -P tools/blender/story_rec_center.py -- [--preview out.png]
# Writes public/models/story/rec_center.glb. Real dimensions: treadmills 0.9 x 2.0 x 1.4 m, power rack 1.3 x 1.6 x 2.3 m,
# 1.2 m indoor track lane, glass classroom wall 3 m high, CPR manikins 0.5 x 0.9 m on the floor, ceiling 3.4 m.
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, window  # noqa: E402

reset_scene()
W, D, H = 14.0, 14.0, 3.4
m = mats({"floor": "#E4D6BC", "wall": "#EBD9B8", "ceil": "#F2EFE6", "track": "#B5553E", "line": "#F1EEE6", "dark": "#26292B", "steel": "#8D9196",
          "frame": "#9A8B72", "glass": "#DCEBEE", "plate": "#2E3033", "mat": "#C0584A", "manikin": "#E7E2D8", "table": "#C9A06A", "chair": "#A87A45",
          "panel": "#F1EFE6", "wood": "#B98550"})
m["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.25   # see the classroom through the glass
m["glass"].surface_render_method = "BLENDED"
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# windows high along the back wall
for i in range(3):
    x0 = -6.0 + i * 3.2
    for k, (a, b, c, e) in enumerate(((x0, x0 + 2.8, 1.0, 1.06), (x0, x0 + 2.8, 2.6, 2.66), (x0, x0 + 0.06, 1.0, 2.66), (x0 + 2.74, x0 + 2.8, 1.0, 2.66))):
        parts.append(box(f"BackWin{i}F{k}", a, b, D - 0.05, D, c, e, m["frame"], 0))
    parts.append(box(f"BackWin{i}G", x0 + 0.06, x0 + 2.74, D - 0.02, D - 0.01, 1.06, 2.6, m["glass"], 0))
# red indoor track lane with white lines, 1.2 m wide, running along the floor then bending
parts.append(box("TrackA", -1.0, 0.2, 1.5, 9.0, 0, 0.01, m["track"], 0))
parts.append(box("TrackB", -1.0, 5.5, 3.0, 4.2, 0, 0.01, m["track"], 0))
for i, x in enumerate((-1.0, 0.2)):
    parts.append(box(f"TrackLine{i}", x - 0.03, x + 0.03, 4.2, 9.0, 0.01, 0.012, m["line"], 0))
# treadmills along the back-left: 0.9 wide, 2.0 long, console to 1.4 m
for i in range(3):
    x = -5.5 + i * 1.3
    parts.append(box(f"TreadBelt{i}", x - 0.45, x + 0.45, D - 3.3, D - 1.3, 0.12, 0.3, m["dark"], 0.02))
    for s in (-1, 1):
        parts.append(box(f"TreadPost{i}{s}", x + s * 0.4 - 0.025, x + s * 0.4 + 0.025, D - 1.5, D - 1.45, 0.3, 1.2, m["steel"], 0.005))
    parts.append(box(f"TreadConsole{i}", x - 0.3, x + 0.3, D - 1.6, D - 1.35, 1.1, 1.4, m["dark"], 0.02))
# power rack at the left, 1.3 x 1.6 x 2.3, with plates stacked on the posts
rx, ry = -6.1, 4.5
for dx in (-0.65, 0.65):
    for dy in (-0.8, 0.8):
        parts.append(box(f"RackPost{dx}{dy}", rx + dx - 0.04, rx + dx + 0.04, ry + dy - 0.04, ry + dy + 0.04, 0, 2.3, m["dark"], 0))
parts.append(box("RackTop", rx - 0.65, rx + 0.65, ry - 0.8, ry - 0.7, 2.25, 2.3, m["dark"], 0))
parts.append(box("RackTopB", rx - 0.65, rx + 0.65, ry + 0.7, ry + 0.8, 2.25, 2.3, m["dark"], 0))
parts.append(box("Barbell", rx - 1.1, rx + 1.1, ry - 0.8, ry - 0.75, 1.3, 1.33, m["steel"], 0))
for i, (dx, z) in enumerate(((-0.95, 0), (-0.85, 0), (0.85, 0), (0.95, 0))):
    parts.append(cyl(f"Plate{i}", rx + dx, ry - 0.78, 1.315 - 0.225, 1.315 + 0.225, 0.225, m["plate"], 16))
# dumbbell rack and bench on the right
parts.append(box("DumbbellRack", W / 2 - 0.9, W / 2 - 0.2, 2.5, 4.5, 0, 0.8, m["dark"], 0.01))
parts.append(box("Bench", W / 2 - 1.2, W / 2 - 0.4, 6.5, 8.0, 0.4, 0.5, m["dark"], 0.02))
# glass classroom room on the right middle: wall panels 3 m high, door, table with chairs, three manikins on the floor
parts.append(box("GlassRoomWall", 3.5, 3.56, 5.0, 12.0, 0, 3.0, m["glass"], 0))
for i in range(5):
    y = 5.0 + i * 1.75
    parts.append(box(f"GlassMullion{i}", 3.48, 3.58, y - 0.04, y + 0.04, 0, 3.0, m["frame"], 0))
parts.append(box("GlassRoomHead", 3.45, 3.6, 5.0, 12.0, 2.95, 3.05, m["frame"], 0))
parts.append(box("RoomMat", 4.0, 7.5, 6.0, 8.0, 0, 0.012, m["mat"], 0))
for i in range(3):
    y = 6.3 + i * 0.65
    parts.append(box(f"ManikinTorso{i}", 4.6, 5.3, y - 0.2, y + 0.2, 0.02, 0.2, m["manikin"], 0.05))
    parts.append(cyl(f"ManikinHead{i}", 4.4, y, 0.02, 0.2, 0.09, m["manikin"], 10))
    parts.append(box(f"ManikinLegs{i}", 5.3, 6.1, y - 0.15, y + 0.15, 0.02, 0.16, m["manikin"], 0.04))
parts.append(box("RoomTable", 4.0, 5.9, 10.0, 10.8, 0.72, 0.75, m["table"], 0.005))
for i, (x, y) in enumerate(((4.2, 10.15), (5.7, 10.15), (4.2, 10.65), (5.7, 10.65))):
    parts.append(box(f"RoomChair{i}", x - 0.2, x + 0.2, y - 0.2, y + 0.2, 0.43, 0.47, m["chair"], 0.01))
for i in range(5):
    parts.append(box(f"Light{i}", -0.3, 0.3, 1.5 + i * 2.6, 3.0 + i * 2.6, H - 0.02, H, m["panel"], 0))
join("RecCenter", [p for p in parts if p.type == "MESH"])
cam_marker((-1.5, 0.4, 1.55), (0.5, D, 1.2))
export(out_path("rec_center"), "story_rec_center")
if PREVIEW:
    preview(PREVIEW, "story_rec_center", cam_loc=(-1.5, 0.4, 1.55), target=(1.0, D, 1.1), lens=15)
