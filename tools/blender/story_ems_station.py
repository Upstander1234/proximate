# Zero-To-Hero story scene: the county EMS apparatus bay (2D screen public/assets/backgrounds/life/ems_station.jpg).
#   blender -b -P tools/blender/story_ems_station.py -- [--preview out.png]
# Writes public/models/story/ems_station.glb. Two of the game's own ambulances (public/models/ambulance_type3.glb, about 6.3 m long) backed in,
# a bay 16 x 14 x 5 m, steel roof trusses, gear racks and roller tool chests, lockers, a doorway to the day room (1.0 x 2.1 m).
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, ROOT, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, tube  # noqa: E402

reset_scene()
W, D, H = 16.0, 14.0, 5.0
m = mats({"floor": "#B9BDC6", "wall": "#DAD6CE", "ceil": "#C9C6C0", "truss": "#4A4F55", "cab": "#8A8F95", "tool": "#7B8794", "locker": "#8B8E80", "rack": "#A9ADB2",
          "frame": "#8E5E3A", "warm": "#F0D9A8", "armchair": "#B98A6A", "light": "#F6F3E8", "steelb": "#6B7480", "gear": "#B2262A"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# roof trusses every 4 m, two longitudinal purlins
for i in range(3):
    y = 2.0 + i * 5.0
    parts.append(box(f"TrussBeam{i}", -W / 2, W / 2, y, y + 0.12, H - 0.45, H - 0.3, m["truss"], 0))
    parts.append(tube(f"TrussDiagA{i}", (-W / 2, y + 0.06, H - 0.45), (0.0, y + 0.06, H - 0.02), 0.03, m["truss"]))
    parts.append(tube(f"TrussDiagB{i}", (W / 2, y + 0.06, H - 0.45), (0.0, y + 0.06, H - 0.02), 0.03, m["truss"]))
# doorway to the day room on the right (1.0 x 2.1 m), day room glow behind: a lit box, an armchair
parts.append(box("DoorJambL", W / 2 - 0.1, W / 2, 5.0, 5.08, 0, 2.1, m["frame"], 0))
parts.append(box("DoorJambR", W / 2 - 0.1, W / 2, 6.0, 6.08, 0, 2.1, m["frame"], 0))
parts.append(box("DoorHead", W / 2 - 0.1, W / 2, 5.0, 6.08, 2.1, 2.2, m["frame"], 0))
parts.append(box("DayRoomFloor", W / 2, W / 2 + 3.0, 4.0, 7.2, -0.02, 0, m["warm"], 0))
parts.append(box("DayRoomBack", W / 2 + 3.0, W / 2 + 3.1, 4.0, 7.2, 0, 2.7, m["warm"], 0))
parts.append(box("Armchair", W / 2 + 1.5, W / 2 + 2.3, 5.2, 6.0, 0.1, 0.5, m["armchair"], 0.05))
parts.append(box("ArmchairBack", W / 2 + 2.1, W / 2 + 2.3, 5.2, 6.0, 0.5, 0.95, m["armchair"], 0.05))
# lockers (0.6 x 0.46 x 1.8) in a run on the right wall, a roller tool chest 0.7 x 0.45 x 1.0 m on the left, shelving unit with parts bins
for i in range(4):
    parts.append(box(f"Locker{i}", W / 2 - 0.5, W / 2, 8.0 + i * 0.62, 8.58 + i * 0.62, 0, 1.8, m["locker"], 0.01))
parts.append(box("ToolChest", -W / 2, -W / 2 + 0.5, 3.0, 3.7, 0.1, 1.1, m["tool"], 0.02))
for k in range(6):
    parts.append(box(f"ToolDrawer{k}", -W / 2 + 0.48, -W / 2 + 0.5, 3.05, 3.65, 0.2 + k * 0.15, 0.32 + k * 0.15, m["steelb"], 0))
parts.append(box("GearShelf", -2.4, -0.4, D - 0.5, D - 0.05, 0, 1.9, m["rack"], 0.01))
for k in range(5):
    z = 0.2 + k * 0.4
    parts.append(box(f"GearPlate{k}", -2.4, -0.4, D - 0.5, D - 0.05, z, z + 0.02, m["cab"], 0))
    for i in range(6):
        parts.append(box(f"GearItem{k}{i}", -2.3 + i * 0.32, -2.1 + i * 0.32, D - 0.45, D - 0.2, z + 0.02, z + 0.28, m["gear"] if (i + k) % 3 == 0 else m["cab"], 0.01))
parts.append(box("FloorMark", -7.0, 7.0, 7.0, 7.08, 0, 0.005, m["light"], 0))
for i in range(4):
    parts.append(box(f"Light{i}", -4.0 + i * 3.0, -2.8 + i * 3.0, 4.0, 4.3, H - 0.5, H - 0.45, m["light"], 0))
join("EmsBay", [p for p in parts if p.type == "MESH"])


def ambulance(tag, x, y, yaw, flip=False):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", "ambulance_type3.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(tag, None)
    bpy.context.scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    root.location = (x, y, 0)
    root.rotation_euler = (0, 0, yaw)
    return root


# both trucks backed in toward the camera (the model faces -Y, so the rear faces +Y; rotate 180 so the rear faces the camera at -Y)
ambulance("AmbL", -3.4, 5.2, math.radians(180 + 12))
ambulance("AmbR", 3.2, 5.8, math.radians(180 - 8))
cam_marker((-0.5, 0.4, 1.6), (0.0, D, 1.5))
export(out_path("ems_station"), "story_ems_station")
if PREVIEW:
    preview(PREVIEW, "story_ems_station", cam_loc=(-0.5, 0.4, 1.6), target=(0.0, D, 1.5), lens=16)
