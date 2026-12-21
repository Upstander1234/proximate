# Type III ambulance, first exterior pass. Spec: src/assets/vehicles/ambulance_type3.md
#   blender -b -P tools/blender/ambulance_type3.py -- [--preview out.png]
# Writes public/models/ambulance_type3.glb (and an optional Workbench preview).
#
# Blender frame: meters, Z up, -Y forward, ground at z = 0 with the suspension
# at rest. Axles match AMBULANCE_TYPE_III (raycastVehicle.js): front axle
# y = -2.46, rear axle y = +1.55, overall -3.50 .. +3.50.

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import (M, add_interior, box, cab_doors, cube_cutter, cut_with, export, finish,  # noqa: E402
                            hollow_cab, init_materials, join, preview, prism, rear_doors, reset_scene,
                            side_door, wheel)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "ambulance_type3.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None

FRONT_AXLE, REAR_AXLE, WHEEL_R = -2.46, 1.55, 0.40

scene = reset_scene()
init_materials()

# ---- body ----------------------------------------------------------------
parts = []
# Module box: 4.3 m long, 2.36 m wide, floor line 0.95 m, roof 2.85 m.
BOX_FRONT, BOX_REAR, HALF_W = -0.80, 3.50, 1.18
module = box("Module", -HALF_W, HALF_W, BOX_FRONT, BOX_REAR, 0.95, 2.85, M["body"], 0.06)
# A shell, outside the interior body's walls, with the rear doorway cut through (the interior
# spec's 1.22 m opening).
REAR_HALF, REAR_Z0, REAR_Z1 = 0.61, 0.95, 2.70
cut_with(module, cube_cutter(-HALF_W + 0.04, HALF_W - 0.04, BOX_FRONT + 0.04, BOX_REAR - 0.04, 0.99, 2.81))
rear_doors(module, BOX_REAR, REAR_HALF, REAR_Z0, REAR_Z1, (1.30, 1.52), (1.95, 2.45))
# Curb-side door, forward of the squad bench (the interior spec's opening).
side_door(module, -HALF_W, -0.65, 0.30, 1.0, 2.55, (1.90, 2.35), (1.30, 1.52))
parts.append(module)
# Red band around the module and a thinner one on the cab.
for y0, y1 in ((BOX_FRONT + 0.05, -0.65), (0.30, BOX_REAR - 0.05)):
    parts.append(box(f"Band_L_{y0}", -HALF_W - 0.01, -HALF_W + 0.01, y0, y1, 1.30, 1.52, M["stripe"], 0))
parts.append(box("Band_R", HALF_W - 0.01, HALF_W + 0.01, BOX_FRONT + 0.05, BOX_REAR - 0.05, 1.30, 1.52, M["stripe"], 0))
for sx in (-1, 1):
    parts.append(box(f"Band_Back_{sx}", sx * REAR_HALF, sx * (HALF_W - 0.05), BOX_REAR - 0.01, BOX_REAR + 0.01, 1.30, 1.52, M["stripe"], 0))
parts.append(box("Roof_Cap", -HALF_W + 0.04, HALF_W - 0.04, BOX_FRONT + 0.04, BOX_REAR - 0.04, 2.85, 2.90, M["body"], 0.02))

# Cab (cutaway van): side profile extruded across its 2.0 m width.
cab_profile = [(-0.80, 0.78), (-0.80, 2.22), (-1.60, 2.22), (-2.12, 1.46), (-3.28, 1.26),
               (-3.40, 1.08), (-3.40, 0.62), (-1.97, 0.62), (-1.97, 0.78)]
cab = prism("Cab", cab_profile, -1.0, 1.0, M["body"], 0.05)
# Front wheel arches: subtract a cylinder (radius = tire + 0.12 m clearance) at the front axle.
bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=WHEEL_R + 0.12, depth=2.4, location=(0, FRONT_AXLE, WHEEL_R),
                                    rotation=(0, math.radians(90), 0))
cutter = bpy.context.active_object
cut = cab.modifiers.new("Arch", "BOOLEAN")
cut.operation, cut.object, cut.solver = "DIFFERENCE", cutter, "EXACT"
bpy.context.view_layer.objects.active = cab
bpy.ops.object.modifier_apply(modifier=cut.name)
bpy.data.objects.remove(cutter, do_unlink=True)
hollow_cab(cab, (-0.94, 0.94, -2.02, -0.86, 0.84, 2.16), (-1.62, 2.16), (-2.08, 1.50), 0.90,
           [(-0.92, 1.48), (-0.92, 2.12), (-1.56, 2.12), (-1.98, 1.52), (-1.98, 1.48)], 1.0)
CAB_WINDOW = [(-0.92, 1.48), (-0.92, 2.12), (-1.56, 2.12), (-1.98, 1.52), (-1.98, 1.48)]
CAB_DOOR = [(-0.88, 0.84), (-0.88, 2.14), (-1.58, 2.14), (-2.02, 1.50), (-1.97, 0.84)]
cab_doors(cab, CAB_DOOR, CAB_WINDOW, 1.0)
parts.append(cab)
for sx in (-1, 1):
    parts.append(box(f"CabBand_{sx}", sx * 0.99, sx * 1.01, -0.88, -0.82, 1.30, 1.42, M["stripe"], 0))
# Front: generic grille, bumper, fender flares, headlamps.
parts.append(box("Grille", -0.62, 0.62, -3.42, -3.38, 0.70, 1.02, M["trim"], 0.01))
parts.append(box("Bumper", -1.06, 1.06, -3.56, -3.36, 0.42, 0.68, M["trim"], 0.04))
for sx in (-1, 1):
    parts.append(box(f"Headlamp_{sx}", sx * 0.66, sx * 0.94, -3.43, -3.39, 0.82, 0.98, M["white"], 0.01))
    # Lower body: rocker and step under the cab door.
    parts.append(box(f"Step_{sx}", sx * 0.86, sx * 1.00, -1.90, -0.85, 0.55, 0.78, M["trim"], 0.02))
# Rear step, rear door seams and the curb-side door seam (right side = -X when facing -Y).
parts.append(box("RearStep", -1.05, 1.05, BOX_REAR - 0.10, BOX_REAR + 0.18, 0.55, 0.72, M["trim"], 0.03))
for sx in (-1, 1):
    parts.append(box(f"RearDoorFrame_{sx}", sx * REAR_HALF, sx * (REAR_HALF + 0.02), BOX_REAR, BOX_REAR + 0.012, REAR_Z0, REAR_Z1, M["trim"], 0))
# Wheel housings under the module (dark), so the dual wheels read as tucked in.
for sx in (-1, 1):
    parts.append(box(f"Housing_R_{sx}", sx * 0.70, sx * 1.16, REAR_AXLE - 0.55, REAR_AXLE + 0.55, 0.80, 0.95, M["trim"], 0.02))
add_interior(parts, dict(dash=(-2.05, -1.72, 1.10, 1.42), wheel=(-1.62, 1.40), seat_y=(-0.98, -0.82), floor=0.78,
                         half_w=1.0, roof=2.16, back_y=-0.86, ws_top_y=-1.62, sill_z=1.48, bulkhead=True, pass_through=True))
body = join("Body", parts)

# ---- glass ---------------------------------------------------------------
glass = []
# Windshield follows the cab slant, set 1 cm proud of the surface.
ws = [(-1.62, 2.16), (-2.08, 1.50), (-2.10, 1.50), (-1.64, 2.16)]
glass.append(prism("Windshield", ws, -0.92, 0.92, M["glass"], 0.0))
for sx in (-1, 1):
    side = [(-0.92, 1.48), (-0.92, 2.12), (-1.56, 2.12), (-1.98, 1.52), (-1.98, 1.48)]
join("Glass", glass)

# ---- lamps ---------------------------------------------------------------
lamps = []
for sx in (-1, 1):
    for name, y0, y1 in (("Front", BOX_FRONT - 0.02, BOX_FRONT + 0.02), ("Back", BOX_REAR - 0.02, BOX_REAR + 0.02)):
        lamps.append(box(f"Lamp_Corner{name}_{sx}", sx * 0.78, sx * 1.12, y0, y1, 2.58, 2.78, M["red"], 0.02))
    lamps.append(box(f"Lamp_Tail_{sx}", sx * 0.95, sx * 1.12, BOX_REAR - 0.01, BOX_REAR + 0.03, 1.00, 1.25, M["red"], 0.01))
    lamps.append(box(f"Lamp_Side_{sx}", sx * HALF_W - 0.02, sx * HALF_W + 0.02, 2.20, 2.55, 2.58, 2.78, M["red"], 0.02))
lamps.append(box("Lamp_FrontCenter", -0.30, 0.30, BOX_FRONT - 0.02, BOX_FRONT + 0.02, 2.58, 2.78, M["white"], 0.02))
lamps.append(box("Lamp_RearCenter", -0.30, 0.30, BOX_REAR - 0.02, BOX_REAR + 0.02, 2.58, 2.78, M["amber"], 0.02))
for name, x0, x1, mat in (("BarL", -0.85, -0.30, "red"), ("BarC", -0.30, 0.30, "white"), ("BarR", 0.30, 0.85, "red")):
    lamps.append(box(f"Lamp_{name}", x0, x1, -1.38, -1.10, 2.22, 2.34, M[mat], 0.03))
join("LightBar", lamps)

# ---- wheels (origin at the wheel center; the game spins and steers them) --
# Facing -Y, the driver's left is +X: left wheels at +X, right (curb side) at -X.


wheel("Wheel_FL", 0.90, FRONT_AXLE, [0.0], 0.24, WHEEL_R)
wheel("Wheel_FR", -0.90, FRONT_AXLE, [0.0], 0.24, WHEEL_R)
wheel("Wheel_RL", 0.98, REAR_AXLE, [-0.12, 0.12], 0.22, WHEEL_R)
wheel("Wheel_RR", -0.98, REAR_AXLE, [-0.12, 0.12], 0.22, WHEEL_R)
# Glass, lamps and body keep their origin at the world origin (ground, mid-wheelbase).

export(OUT, "ambulance type III")
if PREVIEW:
    preview(PREVIEW, "ambulance")
