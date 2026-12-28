# Portable monitor/defibrillator case. Spec: src/assets/equipment/monitor.md
#   blender -b -P tools/blender/monitor.py -- [--preview out.png]
# Writes public/models/monitor.glb: the shell only (case, rubber bumpers, handle, bezel, knob, keys, pouch, port housings, printer door).
# The screen picture and the three cable ports stay in src/sim3d/equipment/monitor.js (the screen is drawn every frame, the ports
# are where the cables start); the model leaves a recess for the screen and holes around the ports.
# Frame: this file is written in the game's frame (x right, y up, z toward the front) and converted on the way in: Babylon's glTF loader maps Blender (X, Y, Z) to (-X, Z, -Y), so x and z are negated.
# Size [A]: a transport monitor/defibrillator is about 33 x 28 x 25 cm without pouches.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, material, preview, reset_scene  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None

reset_scene()
M = {k: material(f"Mon_{k}", v) for k, v in {"case": "#2E3236", "rubber": "#D9772B", "bezel": "#4A5056", "well": "#141618", "knob": "#C9CDD1", "pouch": "#23282C",
                                            "shock": "#B3261E", "charge": "#E0B63A", "power": "#3E8E4E", "key": "#4A5056", "grille": "#1B1E21", "label": "#E8E6DF"}.items()}
parts = []


def b(name, x0, x1, y0, y1, z0, z1, mat, bev=0.004):
    """A box in the game's frame: x right, y up, z front."""
    parts.append(box(name, -x1, -x0, -z1, -z0, y0, y1, M[mat], bev))
    return parts[-1]


def cyl(name, x, y, z, r, depth, mat, axis="z", verts=24):
    """A cylinder whose axis is the game's z (out of the face) or x (out of the side), centered at (x, y, z)."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=(-x, -z, y))
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = (math.radians(90), 0, 0) if axis == "z" else (0, math.radians(90), 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.data.materials.append(M[mat])
    parts.append(o)
    return o


# the case: 0.33 wide, 0.25 tall, 0.22 deep, sitting on a rubber foot ring
b("Case", -0.165, 0.165, 0.03, 0.26, -0.11, 0.11, "case", 0.018)
b("Foot", -0.175, 0.175, 0, 0.03, -0.12, 0.12, "rubber", 0.008)
for sx in (-1, 1):
    for sz in (-1, 1):
        b(f"Bumper{sx}{sz}", sx * 0.165 - 0.015, sx * 0.165 + 0.015, 0.01, 0.27, sz * 0.11 - 0.015, sz * 0.11 + 0.015, "rubber", 0.01)
# front: bezel with a recess for the screen, which the game draws 1 mm proud of the well
b("Bezel", -0.155, 0.155, 0.055, 0.255, 0.108, 0.118, "bezel", 0.004)
b("ScreenWell", -0.1375, 0.0675, 0.114, 0.236, 0.118, 0.121, "well", 0.001)
# speaker grille under the screen and a row of four soft keys
for i in range(6):
    b(f"Grille{i}", -0.05 + i * 0.012, -0.043 + i * 0.012, 0.062, 0.078, 0.118, 0.121, "grille", 0.001)
for i in range(4):
    b(f"Soft{i}", -0.128 + i * 0.05, -0.092 + i * 0.05, 0.082, 0.094, 0.118, 0.124, "key", 0.003)
# right of the screen: energy selector knob with a pointer, three keys, charge key, shock button, and the power key on the left
cyl("Knob", 0.105, 0.215, 0.121, 0.026, 0.026, "knob", verts=28)
b("KnobPointer", 0.1025, 0.1075, 0.222, 0.24, 0.132, 0.136, "well", 0.001)
for k, y in enumerate((0.165, 0.145, 0.125)):
    b(f"Key{k}", 0.085, 0.125, y - 0.007, y + 0.007, 0.118, 0.126, "key", 0.003)
b("Charge", 0.074, 0.096, 0.074, 0.096, 0.118, 0.126, "charge", 0.004)
cyl("Shock", 0.125, 0.085, 0.122, 0.014, 0.012, "shock")
cyl("Power", -0.13, 0.075, 0.122, 0.0085, 0.008, "power", verts=16)
# the carry handle across the top, on two posts
b("PostL", -0.1325, -0.1075, 0.26, 0.335, -0.015, 0.015, "case", 0.006)
b("PostR", 0.1075, 0.1325, 0.26, 0.335, -0.015, 0.015, "case", 0.006)
b("Handle", -0.135, 0.135, 0.322, 0.347, -0.0175, 0.0175, "well", 0.01)
# the printer door on the top front edge
b("Printer", -0.095, 0.025, 0.26, 0.268, 0.07, 0.1, "well", 0.002)
# left side: a spare-supplies pouch with a zip line and a flap; right side: housings around the cable ports
b("Pouch", -0.255, -0.165, 0.03, 0.23, -0.1, 0.1, "pouch", 0.012)
b("PouchFlap", -0.26, -0.165, 0.22, 0.25, -0.102, 0.102, "pouch", 0.01)
b("Zip", -0.2575, -0.2535, 0.04, 0.22, 0.045, 0.049, "bezel", 0.001)
for name, y, r in (("Ecg", 0.2, 0.017), ("Spo2", 0.15, 0.014), ("Nibp", 0.1, 0.013)):
    cyl(f"Housing{name}", 0.168, y, 0.05, r, 0.006, "bezel", axis="x", verts=20)
# a blank label panel on the back (no maker's text)
b("Label", -0.06, 0.06, 0.09, 0.15, -0.113, -0.11, "label", 0.001)

out = os.path.join(ROOT, "public", "models", "monitor.glb")
for o in parts:
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
export(out, "monitor")
if PREVIEW:
    preview(PREVIEW, "monitor", cam_loc=(-0.55, -0.7, 0.55), target=(0, 0, 0.17), lens=60)
