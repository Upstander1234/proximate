# Type I and Type II ambulances, first exterior pass. Specs: src/assets/vehicles/ambulance_type1.md,
# src/assets/vehicles/ambulance_type2.md. Type III is tools/blender/ambulance_type3.py (same helpers).
#   blender -b -P tools/blender/ambulance_types12.py -- --type 1|2 [--preview out.png]
# Blender frame: meters, Z up, -Y forward, ground at z = 0 with the suspension at rest.
import math
import os
import sys

import bpy  # noqa: F401

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import (M, add_interior, arch_cut, box, export, finish, hollow_cab, init_materials,  # noqa: E402
                            join, preview, prism, reset_scene, wheel, cab_doors, cube_cutter, cut_with, rear_doors, side_door)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None
TYPE = argv[argv.index("--type") + 1] if "--type" in argv else "1"
assert TYPE in ("1", "2"), "--type must be 1 or 2"
OUT = os.path.join(ROOT, "public", "models", f"ambulance_type{TYPE}.glb")

# Type I: box module on a conventional heavy pickup chassis (cab with a long hood, a gap behind the
# cab), 4.32 m (170 in) wheelbase, dual rear wheels. Type II: high-roof van, 3.66 m (144 in)
# wheelbase, single rear wheels. Axles are placed so mid-wheelbase sits near the origin.
if TYPE == "1":
    FRONT_AXLE, REAR_AXLE, WHEEL_R = -2.62, 1.70, 0.42
else:
    FRONT_AXLE, REAR_AXLE, WHEEL_R = -1.95, 1.71, 0.36


scene = reset_scene()
init_materials()

parts, glass, lamps = [], [], []

if TYPE == "1":
    # ---- Type I body: conventional cab, separate module, visible frame ------------------
    BOX_FRONT, BOX_REAR, HALF_W, FLOOR, ROOF = -0.55, 3.70, 1.22, 1.05, 2.95
    module = box("Module", -HALF_W, HALF_W, BOX_FRONT, BOX_REAR, FLOOR, ROOF, M["body"], 0.06)
    cut_with(module, cube_cutter(-HALF_W + 0.04, HALF_W - 0.04, BOX_FRONT + 0.04, BOX_REAR - 0.04, FLOOR + 0.04, ROOF - 0.04))
    rear_doors(module, BOX_REAR, 0.66, FLOOR + 0.05, 2.80, (1.42, 1.64), (2.05, 2.55))
    side_door(module, -HALF_W, 0.10, 1.12, 1.10, 2.65, (2.00, 2.45), (1.42, 1.64))
    parts.append(module)
    parts.append(box("Roof_Cap", -HALF_W + 0.04, HALF_W - 0.04, BOX_FRONT + 0.04, BOX_REAR - 0.04, ROOF, ROOF + 0.05, M["body"], 0.02))
    for sx in (-1, 1):
        for y0, y1 in ((BOX_FRONT + 0.05, 0.10), (1.12, BOX_REAR - 0.05)) if sx < 0 else ((BOX_FRONT + 0.05, BOX_REAR - 0.05),):
            parts.append(box(f"Band_{sx}_{y0}", sx * HALF_W - 0.01, sx * HALF_W + 0.01, y0, y1, 1.42, 1.64, M["stripe"], 0))
        parts.append(box(f"Band_Back_{sx}", sx * 0.66, sx * (HALF_W - 0.05), BOX_REAR - 0.01, BOX_REAR + 0.01, 1.42, 1.64, M["stripe"], 0))
    # Cab: rear wall at y = -0.75 (0.2 m gap to the module), long hood, upright windshield.
    cab_profile = [(-0.75, 0.62), (-0.75, 2.08), (-1.32, 2.08), (-1.82, 1.56), (-3.42, 1.42),
                   (-3.70, 1.26), (-3.70, 0.62)]
    cab = arch_cut(prism("Cab", cab_profile, -1.02, 1.02, M["body"], 0.05), FRONT_AXLE, WHEEL_R + 0.13, WHEEL_R)
    hollow_cab(cab, (-0.96, 0.96, -1.76, -0.81, 0.70, 2.02), (-1.34, 2.03), (-1.79, 1.58), 0.92,
               [(-0.85, 1.52), (-0.85, 2.02), (-1.30, 2.02), (-1.74, 1.58), (-1.74, 1.52)], 1.02)
    cab_doors(cab, [(-0.82, 0.72), (-0.82, 2.04), (-1.33, 2.04), (-1.78, 1.58), (-1.78, 0.72)],
              [(-0.85, 1.52), (-0.85, 2.02), (-1.30, 2.02), (-1.74, 1.58), (-1.74, 1.52)], 1.02)
    parts.append(cab)
    for sx in (-1, 1):
        parts.append(box(f"Headlamp_{sx}", sx * 0.70, sx * 0.96, -3.73, -3.69, 1.02, 1.20, M["white"], 0.01))
        parts.append(box(f"Step_{sx}", sx * 0.88, sx * 1.02, -1.78, -0.80, 0.50, 0.66, M["trim"], 0.02))
        parts.append(box(f"Rail_{sx}", sx * 0.38, sx * 0.52, -0.80, BOX_REAR - 0.15, 0.62, 0.86, M["trim"], 0.01))
        parts.append(box(f"Housing_R_{sx}", sx * 0.66, sx * 1.20, REAR_AXLE - 0.58, REAR_AXLE + 0.58, 0.86, FLOOR, M["trim"], 0.02))
        parts.append(box(f"RearDoorFrame_{sx}", sx * 0.66, sx * 0.68, BOX_REAR, BOX_REAR + 0.012, FLOOR + 0.05, 2.80, M["trim"], 0))
    parts.append(box("Grille", -0.66, 0.66, -3.73, -3.69, 0.72, 1.30, M["trim"], 0.01))
    parts.append(box("Bumper", -1.08, 1.08, -3.88, -3.66, 0.40, 0.68, M["trim"], 0.04))
    parts.append(box("RearStep", -1.08, 1.08, BOX_REAR - 0.10, BOX_REAR + 0.18, 0.60, 0.76, M["trim"], 0.03))
    ws = [(-1.34, 2.03), (-1.79, 1.58), (-1.81, 1.58), (-1.36, 2.03)]
    glass.append(prism("Windshield", ws, -0.94, 0.94, M["glass"], 0.0))
    glass.append(box("CabBackWindow", -0.60, 0.60, -0.765, -0.745, 1.62, 1.95, M["glass"], 0.0))
    LAMP_Z0, LAMP_Z1 = ROOF - 0.27, ROOF - 0.07
    for sx in (-1, 1):
        for nm, y in (("Front", BOX_FRONT), ("Back", BOX_REAR)):
            lamps.append(box(f"Lamp_Corner{nm}_{sx}", sx * 0.80, sx * 1.16, y - 0.02, y + 0.02, LAMP_Z0, LAMP_Z1, M["red"], 0.02))
        lamps.append(box(f"Lamp_Side_{sx}", sx * HALF_W - 0.02, sx * HALF_W + 0.02, 2.40, 2.75, LAMP_Z0, LAMP_Z1, M["red"], 0.02))
        lamps.append(box(f"Lamp_Tail_{sx}", sx * 0.97, sx * 1.16, BOX_REAR - 0.01, BOX_REAR + 0.03, 1.10, 1.35, M["red"], 0.01))
        lamps.append(box(f"Lamp_Grille_{sx}", sx * 0.30, sx * 0.55, -3.74, -3.70, 0.88, 1.00, M["red"], 0.01))
    lamps.append(box("Lamp_FrontCenter", -0.30, 0.30, BOX_FRONT - 0.02, BOX_FRONT + 0.02, LAMP_Z0, LAMP_Z1, M["white"], 0.02))
    lamps.append(box("Lamp_RearCenter", -0.30, 0.30, BOX_REAR - 0.02, BOX_REAR + 0.02, LAMP_Z0, LAMP_Z1, M["amber"], 0.02))
    for nm, x0, x1, mat in (("BarL", -0.85, -0.30, "red"), ("BarC", -0.30, 0.30, "white"), ("BarR", 0.30, 0.85, "red")):
        lamps.append(box(f"Lamp_{nm}", x0, x1, -1.25, -0.98, 2.08, 2.20, M[mat], 0.03))
    # Facing -Y, the driver's left is +X.
    add_interior(parts, dict(dash=(-1.78, -1.45, 1.20, 1.50), wheel=(-1.36, 1.50), seat_y=(-0.92, -0.80), floor=0.66,
                             half_w=1.02, roof=2.02, back_y=-0.81, ws_top_y=-1.34, sill_z=1.52))
    WHEELS = [("Wheel_FL", 0.95, FRONT_AXLE, [0.0], 0.26), ("Wheel_FR", -0.95, FRONT_AXLE, [0.0], 0.26),
              ("Wheel_RL", 1.00, REAR_AXLE, [-0.13, 0.13], 0.23), ("Wheel_RR", -1.00, REAR_AXLE, [-0.13, 0.13], 0.23)]
else:
    # ---- Type II body: one high-roof van shell ------------------------------------------
    HALF_W, REAR, ROOF = 1.00, 3.02, 2.72
    van_profile = [(REAR, 0.50), (REAR, ROOF), (-0.95, ROOF), (-1.30, 2.22), (-2.10, 1.42),
                   (-2.78, 1.20), (-2.98, 1.00), (-2.98, 0.50)]
    van = prism("Van", van_profile, -HALF_W, HALF_W, M["body"], 0.07)
    arch_cut(van, FRONT_AXLE, WHEEL_R + 0.10, WHEEL_R)
    arch_cut(van, REAR_AXLE, WHEEL_R + 0.10, WHEEL_R)
    hollow_cab(van, (-0.94, 0.94, -2.05, REAR - 0.06, 0.56, ROOF - 0.06), (-1.32, 2.17), (-2.07, 1.45), 0.88,
               [(-0.80, 1.50), (-0.80, 2.10), (-1.28, 2.10), (-1.90, 1.52), (-1.90, 1.50)], HALF_W)
    cab_doors(van, [(-0.76, 0.62), (-0.76, 2.12), (-1.29, 2.12), (-1.93, 1.52), (-1.93, 0.62)],
              [(-0.80, 1.50), (-0.80, 2.10), (-1.28, 2.10), (-1.90, 1.52), (-1.90, 1.50)], HALF_W, (1.22, 1.40))
    rear_doors(van, REAR, 0.82, 0.62, 2.55, (1.22, 1.40), (1.75, 2.30))
    parts.append(van)
    for sx in (-1, 1):
        parts.append(box(f"Band_{sx}", sx * HALF_W - 0.01, sx * HALF_W + 0.01, -0.75, REAR - 0.05, 1.22, 1.40, M["stripe"], 0))
        parts.append(box(f"Headlamp_{sx}", sx * 0.62, sx * 0.92, -2.96, -2.86, 1.00, 1.15, M["white"], 0.01))
        parts.append(box(f"RearDoorFrame_{sx}", sx * 0.82, sx * 0.84, REAR, REAR + 0.012, 0.62, 2.55, M["trim"], 0))
    parts.append(box("Band_Back_R", 0.82, HALF_W - 0.05, REAR - 0.01, REAR + 0.01, 1.22, 1.40, M["stripe"], 0))
    parts.append(box("Band_Back_L", -HALF_W + 0.05, -0.82, REAR - 0.01, REAR + 0.01, 1.22, 1.40, M["stripe"], 0))
    parts.append(box("Grille", -0.55, 0.55, -3.00, -2.96, 0.68, 0.98, M["trim"], 0.01))
    parts.append(box("Bumper", -1.02, 1.02, -3.12, -2.92, 0.38, 0.62, M["trim"], 0.04))
    parts.append(box("RearBumper", -1.02, 1.02, REAR - 0.05, REAR + 0.16, 0.42, 0.62, M["trim"], 0.03))
    # Curb-side sliding door (-X): seams and a track line.
    parts.append(box("SlideTrack", -HALF_W - 0.012, -HALF_W, 0.75, 2.40, 1.80, 1.83, M["trim"], 0))
    ws = [(-1.32, 2.17), (-2.07, 1.45), (-2.09, 1.45), (-1.34, 2.17)]
    glass.append(prism("Windshield", ws, -0.90, 0.90, M["glass"], 0.0))
    glass.append(box("SlideWindow", -HALF_W - 0.015, -HALF_W, -0.40, 0.60, 1.85, 2.30, M["glass"], 0.0))
    LAMP_Z0, LAMP_Z1 = ROOF - 0.18, ROOF - 0.04
    for sx in (-1, 1):
        lamps.append(box(f"Lamp_CornerBack_{sx}", sx * 0.62, sx * 0.94, REAR - 0.02, REAR + 0.02, LAMP_Z0, LAMP_Z1, M["red"], 0.02))
        lamps.append(box(f"Lamp_Side_{sx}", sx * HALF_W - 0.02, sx * HALF_W + 0.02, 2.30, 2.65, LAMP_Z0, LAMP_Z1, M["red"], 0.02))
        lamps.append(box(f"Lamp_Tail_{sx}", sx * 0.86, sx * 1.00, REAR - 0.01, REAR + 0.03, 0.75, 1.35, M["red"], 0.01))
        lamps.append(box(f"Lamp_Grille_{sx}", sx * 0.25, sx * 0.48, -3.01, -2.97, 0.80, 0.90, M["red"], 0.01))
    lamps.append(box("Lamp_RearCenter", -0.25, 0.25, REAR - 0.02, REAR + 0.02, LAMP_Z0, LAMP_Z1, M["amber"], 0.02))
    for nm, x0, x1, mat in (("BarL", -0.80, -0.28, "red"), ("BarC", -0.28, 0.28, "white"), ("BarR", 0.28, 0.80, "red")):
        lamps.append(box(f"Lamp_{nm}", x0, x1, -0.90, -0.62, ROOF, ROOF + 0.12, M[mat], 0.03))
    add_interior(parts, dict(dash=(-2.05, -1.72, 1.05, 1.38), wheel=(-1.62, 1.34), seat_y=(-0.95, -0.80), floor=0.55,
                             half_w=1.0, roof=2.66, back_y=-0.50, ws_top_y=-1.32, sill_z=1.50, bulkhead=True, pass_through=True))
    WHEELS = [("Wheel_FL", 0.88, FRONT_AXLE, [0.0], 0.24), ("Wheel_FR", -0.88, FRONT_AXLE, [0.0], 0.24),
              ("Wheel_RL", 0.88, REAR_AXLE, [0.0], 0.24), ("Wheel_RR", -0.88, REAR_AXLE, [0.0], 0.24)]

join("Body", parts)
join("Glass", glass)
join("LightBar", lamps)

for w in WHEELS:
    wheel(*w, WHEEL_R)

export(OUT, f"ambulance type {TYPE}")
if PREVIEW:
    preview(PREVIEW, "ambulance")
