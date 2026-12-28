# Zero-To-Hero story scene: the 911 dispatch center (2D screen public/assets/backgrounds/life/dispatch.jpg).
#   blender -b -P tools/blender/story_dispatch.py -- [--preview out.png]
# Writes public/models/story/dispatch.glb. Real dimensions: console desks 0.75 m high and 0.8 m deep, 24-inch monitors
# (0.53 x 0.32 m), wall displays 2.4 x 1.2 m, task chairs 0.5 m seat, ceiling 2.7 m, 0.6 m ceiling tiles.
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
W, D, H = 6.0, 7.0, 2.7
m = mats({"floor": "#B9B9B4", "wall": "#9A9588", "ceil": "#CFCFCA", "desk": "#CBBE9F", "cab": "#7F858A", "dark": "#26292B",
          "chair": "#2E3033", "metal": "#8D9196", "trim": "#8B6F4A", "panel": "#F2F0E6"})
m["screen"] = material("S_screen", "#8FB8E8", emit=1.6)
m["map"] = material("S_map", "#5878B8", emit=1.2)
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("ChairRail", -W / 2, W / 2, D - 0.03, D, 0.95, 1.0, m["trim"], 0))


def console(tag, x_wall, side, y0, y1):
    """A run of desk along a side wall. side = +1 if the wall is at x = -W/2 (desk extends toward +x)."""
    xa, xb = (x_wall, x_wall + 0.8 * side)
    x0, x1 = min(xa, xb), max(xa, xb)
    out = [box(f"{tag}Top", x0, x1, y0, y1, 0.72, 0.75, m["desk"], 0.005)]
    n = int((y1 - y0) / 0.9)
    for i in range(n + 1):
        y = y0 + i * (y1 - y0 - 0.45) / max(n, 1)
        out.append(box(f"{tag}Cab{i}", x0 + 0.03, x1 - 0.03, y, y + 0.45, 0, 0.72, m["cab"], 0.005))
    for i in range(n):
        y = y0 + 0.45 + 0.1 + i * 0.9
        if y + 0.55 > y1:
            break
        cx = x0 + 0.55 if side > 0 else x1 - 0.55
        wx = x_wall + 0.25 * side
        out.append(box(f"{tag}Monitor{i}", wx - 0.02, wx + 0.02, y + 0.0, y + 0.53, 0.95, 1.27, m["screen"], 0))
        out.append(box(f"{tag}Stand{i}", wx - 0.04, wx + 0.04, y + 0.2, y + 0.33, 0.75, 0.95, m["dark"], 0))
        out.append(box(f"{tag}Keys{i}", wx + 0.18 * side - 0.09, wx + 0.18 * side + 0.09, y + 0.05, y + 0.48, 0.75, 0.765, m["dark"], 0.004))
    return out


parts += console("DeskL", -W / 2, +1, 0.5, 5.8)
parts += console("DeskR", W / 2, -1, 1.0, 6.2)
# task chairs 0.5 m seat, with a star base
for i, (x, y, back) in enumerate(((-1.5, 2.2, -1), (-1.5, 4.2, -1), (1.5, 2.8, +1), (1.5, 5.0, +1))):
    parts.append(box(f"ChairSeat{i}", x - 0.25, x + 0.25, y - 0.25, y + 0.25, 0.46, 0.51, m["chair"], 0.03))
    parts.append(box(f"ChairBack{i}", x + back * 0.22, x + back * 0.26, y - 0.23, y + 0.23, 0.51, 1.0, m["chair"], 0.03))
    parts.append(cyl(f"ChairPost{i}", x, y, 0.1, 0.46, 0.03, m["metal"], 8))
    parts.append(cyl(f"ChairBase{i}", x, y, 0.04, 0.1, 0.3, m["chair"], 8))
# wall displays: two 2.4 x 1.2 m map screens (left wall and back wall), frames around
parts.append(box("MapFrameL", -W / 2, -W / 2 + 0.06, 1.3, 3.8, 1.35, 2.65, m["dark"], 0))
parts.append(box("MapScreenL", -W / 2 + 0.06, -W / 2 + 0.07, 1.4, 3.7, 1.42, 2.58, m["map"], 0))
parts.append(box("MapFrameB", 0.4, 3.0, D - 0.06, D, 1.35, 2.65, m["dark"], 0))
parts.append(box("MapScreenB", 0.46, 2.94, D - 0.07, D - 0.06, 1.42, 2.58, m["map"], 0))
# back desk with two monitors, a cabinet and an HVAC unit
parts.append(box("BackDesk", -1.2, 1.0, D - 0.8, D - 0.1, 0.72, 0.75, m["desk"], 0.005))
parts.append(box("BackCab", -1.1, 0.9, D - 0.75, D - 0.15, 0, 0.72, m["cab"], 0.005))
for i, x in enumerate((-0.7, 0.2)):
    parts.append(box(f"BackMonitor{i}", x, x + 0.53, D - 0.45, D - 0.41, 0.95, 1.27, m["panel"], 0))
parts.append(box("Hvac", -W / 2 + 0.1, -W / 2 + 0.6, D - 0.9, D - 0.1, 0, 1.2, m["metal"], 0.01))
# ceiling light panel 0.6 x 1.2 m
parts.append(box("Light", -0.3, 0.3, 3.0, 4.2, H - 0.02, H, m["panel"], 0))

join("Dispatch", [p for p in parts if p.type == "MESH"])
cam_marker((0.3, 0.1, 1.5), (-0.3, D, 1.3))
export(out_path("dispatch"), "story_dispatch")
if PREVIEW:
    preview(PREVIEW, "story_dispatch", cam_loc=(0.3, 0.1, 1.5), target=(-0.3, D, 1.3), lens=15)
