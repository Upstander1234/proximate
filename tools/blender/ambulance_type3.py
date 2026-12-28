# Type III ambulance exterior and cab. Spec: src/assets/vehicles/ambulance_type3.md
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
from vehicle_detail import (arc_band, chevrons, compartment, cylinder, diamond_bumps, lettering,  # noqa: E402
                            side_lamp, strip, underbody)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "ambulance_type3.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None

FRONT_AXLE, REAR_AXLE, WHEEL_R = -2.46, 1.55, 0.40

scene = reset_scene()
init_materials()

# ---- module ---------------------------------------------------------------
parts, lamps = [], []
# Module box: 4.3 m long, 2.36 m wide, floor line 0.95 m, roof 2.85 m.
BOX_FRONT, BOX_REAR, HALF_W = -0.80, 3.50, 1.18
BAND = (1.30, 1.48)
module = box("Module", -HALF_W, HALF_W, BOX_FRONT, BOX_REAR, 0.95, 2.85, M["body"], 0.07)
# A shell, outside the interior body's walls, with the rear doorway cut through (the interior
# spec's 1.22 m opening).
REAR_HALF, REAR_Z0, REAR_Z1 = 0.61, 0.87, 2.70
cut_with(module, cube_cutter(-HALF_W + 0.04, HALF_W - 0.04, BOX_FRONT + 0.04, BOX_REAR - 0.04, 0.90, 2.81))
CHEVRON = (M["stripe"], M["lime"])
CHEVRON_Z = (0.98, 1.78)


def rear_extra(sx, name):
    """What rides on a rear door leaf: its chevrons and half the service name."""
    u0, u1 = sorted((-sx * 0.006, -sx * REAR_HALF))
    out = chevrons(f"{name}_Chevron", ("+y", BOX_REAR), u0, u1, *CHEVRON_Z, 0.15, CHEVRON, out=0.013)
    out.append(lettering("NORTHWOOD" if sx > 0 else "EMS", ("+y", BOX_REAR), -sx * 0.30, 1.918, 0.05, M["letters"]))
    return out


rear_doors(module, BOX_REAR, REAR_HALF, REAR_Z0, REAR_Z1, BAND, (1.98, 2.45), extra=rear_extra)
# Curb-side door, forward of the squad bench (the interior spec's opening), with its chrome grab rail.
side_door(module, -HALF_W, -0.65, 0.30, 0.87, 2.55, (1.90, 2.35), BAND,
          extra=(cylinder("Door_Side_Rail", (-HALF_W - 0.05, -0.56, 1.55), (-HALF_W - 0.05, -0.56, 2.05), 0.018, M["chrome"]),
                 box("Door_Side_RailFoot0", -HALF_W - 0.05, -HALF_W, -0.575, -0.545, 1.55, 1.58, M["chrome"], 0.004),
                 box("Door_Side_RailFoot1", -HALF_W - 0.05, -HALF_W, -0.575, -0.545, 2.02, 2.05, M["chrome"], 0.004)))
parts.append(module)
parts.append(box("Roof_Cap", -HALF_W + 0.05, HALF_W - 0.05, BOX_FRONT + 0.05, BOX_REAR - 0.05, 2.85, 2.90, M["body"], 0.025))
for y in (0.6, 2.4):  # roof vents
    parts.append(box(f"RoofVent_{y}", -0.30, 0.30, y - 0.25, y + 0.25, 2.90, 2.96, M["alum"], 0.025))

# Aluminum extrusions: corner posts, roof rails and the side rub rails.
for sx in (-1, 1):
    for y in (BOX_FRONT + 0.035, BOX_REAR - 0.035):
        parts.append(box(f"Post_{sx}_{y}", sx * (HALF_W - 0.055), sx * (HALF_W + 0.006), y - 0.041, y + 0.041, 0.98, 2.82, M["alum"], 0.028))
    parts.append(box(f"RoofRail_{sx}", sx * (HALF_W - 0.055), sx * (HALF_W + 0.006), BOX_FRONT + 0.05, BOX_REAR - 0.05, 2.785, 2.852, M["alum"], 0.025))
    rails = ((BOX_FRONT + 0.05, BOX_REAR - 0.05),) if sx > 0 else ((BOX_FRONT + 0.05, -0.66), (0.31, BOX_REAR - 0.05))
    for y0, y1 in rails:
        parts.append(box(f"RubRail_{sx}_{y0}", sx * (HALF_W - 0.01), sx * (HALF_W + 0.022), y0, y1, 0.955, 1.02, M["alum"], 0.012))
for y in (BOX_FRONT + 0.035, BOX_REAR - 0.035):
    parts.append(box(f"RoofEnd_{y}", -HALF_W + 0.05, HALF_W - 0.05, y - 0.041, y + 0.041, 2.79, 2.856, M["alum"], 0.025))

# Reflective striping: the red band with a gold pinstripe above and below, around the sides.
for sx, spans in ((1, ((BOX_FRONT + 0.07, BOX_REAR - 0.07),)), (-1, ((BOX_FRONT + 0.07, -0.65), (0.30, BOX_REAR - 0.07)))):
    face = ("+x", HALF_W) if sx > 0 else ("-x", -HALF_W)
    for y0, y1 in spans:
        u0, u1 = sorted((sx * y0, sx * y1))
        parts.append(strip(f"Band_{sx}_{y0}", face, u0, u1, *BAND, M["stripe"], out=0.011))
        for z in (BAND[0] - 0.055, BAND[1] + 0.025):
            parts.append(strip(f"Pin_{sx}_{y0}_{z}", face, u0, u1, z, z + 0.03, M["gold"], out=0.011))
    parts.append(lettering("NORTHWOOD EMS", face, sx * 1.12, 2.64, 0.17, M["letters"]))
    parts.append(lettering("AMBULANCE", face, sx * 1.55, 1.68, 0.13, M["stripe"]))
# Rear chevrons on the panels either side of the doors.
for sx in (-1, 1):
    u0, u1 = sorted((-sx * (REAR_HALF + 0.035), -sx * (HALF_W - 0.075)))
    parts += chevrons(f"Chevron_{sx}", ("+y", BOX_REAR), u0, u1, *CHEVRON_Z, 0.15, CHEVRON, out=0.005)

# Outside compartment doors. Driver's side has four; the curb side keeps two behind the entry door.
for nm, y0, y1, z0, z1, back in (("Oxygen", -0.70, 0.04, 1.06, 2.45, True), ("Board", 0.10, 0.96, 1.06, 2.45, False),
                                 ("Wheelwell", 1.04, 2.12, 1.56, 2.20, True), ("Rear", 2.22, 3.38, 1.06, 2.45, False)):
    parts += compartment(f"Comp_L_{nm}", 1, HALF_W, y0, y1, z0, z1, back)
for nm, y0, y1, z0, z1, back in (("Wheelwell", 1.04, 2.12, 1.56, 2.20, True), ("Rear", 2.22, 3.38, 1.06, 2.45, False)):
    parts += compartment(f"Comp_R_{nm}", -1, -HALF_W, y0, y1, z0, z1, back)

# Skirt compartments under the floor line, leaving the rear wheel arch open.
SKIRT_Z0 = 0.52
for sx in (-1, 1):
    spans = [(-0.76, 0.98), (2.12, 3.44)] if sx > 0 else [(0.34, 0.98), (2.12, 3.44)]
    for y0, y1 in spans:
        parts.append(box(f"Skirt_{sx}_{y0}", sx * 0.80, sx * (HALF_W - 0.01), y0, y1, SKIRT_Z0, 0.85, M["body"], 0.02))
        parts.append(box(f"SkirtLip_{sx}_{y0}", sx * (HALF_W - 0.035), sx * (HALF_W - 0.01), y0, y1, 0.82, 0.96, M["body"], 0.006))
        parts.append(box(f"Kick_{sx}_{y0}", sx * (HALF_W - 0.015), sx * (HALF_W + 0.004), y0 + 0.01, y1 - 0.01, SKIRT_Z0, SKIRT_Z0 + 0.13, M["diamond"], 0.004))
        parts += compartment(f"Comp_Skirt_{sx}_{y0}", sx, sx * (HALF_W - 0.01), y0 + 0.05, y1 - 0.05, SKIRT_Z0 + 0.15, 0.93)
    parts.append(arc_band(f"Fender_R_{sx}", *sorted((sx * (HALF_W - 0.06), sx * (HALF_W + 0.035))), REAR_AXLE, WHEEL_R, 0.47, 0.56, M["alum"], 2, 178))
    parts.append(box(f"Well_R_{sx}", sx * 0.66, sx * 0.72, REAR_AXLE - 0.55, REAR_AXLE + 0.55, 0.45, 0.84, M["frame"], 0))
    parts.append(box(f"Flap_R_{sx}", sx * 0.74, sx * 1.16, REAR_AXLE + 0.60, REAR_AXLE + 0.625, 0.14, 0.56, M["rubber"], 0.004))
# Step well under the curb-side door.
parts.append(box("SideStepWell", -1.02, -0.80, -0.70, 0.33, 0.52, 0.84, M["frame"], 0.01))
for i, (x_out, z) in enumerate(((HALF_W + 0.05, 0.46), (HALF_W - 0.02, 0.72))):
    parts.append(box(f"SideStep_{i}", -x_out, -0.98, -0.68, 0.31, z, z + 0.04, M["diamond"], 0.006))
    parts.append(diamond_bumps(f"SideStepBumps_{i}", -x_out, -1.02, -0.66, 0.29, z + 0.04))

# Rear step bumper, dock bumpers, plate and grab rails.
parts.append(box("RearStep", -1.16, 1.16, BOX_REAR - 0.04, BOX_REAR + 0.26, 0.58, 0.66, M["diamond"], 0.012))
parts.append(diamond_bumps("RearStepBumps", -0.96, 0.96, BOX_REAR + 0.02, BOX_REAR + 0.24, 0.66))
parts.append(box("RearStepFace", -1.16, 1.16, BOX_REAR + 0.20, BOX_REAR + 0.26, 0.48, 0.60, M["alum"], 0.012))
for sx in (-1, 1):
    parts.append(box(f"Dock_{sx}", sx * 0.90, sx * 1.14, BOX_REAR + 0.25, BOX_REAR + 0.31, 0.49, 0.64, M["rubber"], 0.015))
    parts.append(box(f"StepBracket_{sx}", sx * 0.36, sx * 0.48, BOX_REAR - 0.30, BOX_REAR + 0.20, 0.52, 0.60, M["frame"], 0.008))
    parts.append(box(f"RearDoorFrame_{sx}", sx * REAR_HALF, sx * (REAR_HALF + 0.025), BOX_REAR - 0.002, BOX_REAR + 0.016, REAR_Z0, REAR_Z1, M["alum"], 0))
    x = sx * (REAR_HALF + 0.085)
    parts.append(cylinder(f"RearRail_{sx}", (x, BOX_REAR + 0.06, 1.55), (x, BOX_REAR + 0.06, 2.35), 0.018, M["chrome"]))
    for z in (1.56, 2.34):
        parts.append(cylinder(f"RearRailFoot_{sx}_{z}", (x, BOX_REAR - 0.01, z), (x, BOX_REAR + 0.06, z), 0.016, M["chrome"]))
parts.append(box("RearHeader", -REAR_HALF - 0.025, REAR_HALF + 0.025, BOX_REAR - 0.002, BOX_REAR + 0.016, REAR_Z1, REAR_Z1 + 0.025, M["alum"], 0))
parts.append(box("RearPlate", 0.30, 0.62, BOX_REAR + 0.26, BOX_REAR + 0.268, 0.49, 0.62, M["plate"], 0.003))
parts.append(lettering("NW 4031", ("+y", BOX_REAR + 0.268), -0.46, 0.555, 0.055, M["letters"], out=0.002))

# Tail lamps (stop, turn, reverse), stacked in chrome bezels on each rear corner.
for sx in (-1, 1):
    face, u = ("+y", BOX_REAR), -sx * 0.96
    bezel, lens = side_lamp(f"Tail_{sx}", face, u, 1.56, 0.19, 0.13, M["red"])
    parts += bezel
    lamps.append(lens)
    for nm, z, mat in (("Turn", 1.36, M["turn"]), ("Reverse", 1.16, M["clear"])):
        bezel, lens = side_lamp(f"{nm}_{sx}", face, u, z, 0.19, 0.13, mat)
        lens.name = f"{nm}Lens_{sx}"
        parts += bezel + [lens]

# Warning lamps high on every face, and white scene lamps on the sides.
for sx in (-1, 1):
    for nm, face, u in (("CornerBack", ("+y", BOX_REAR), -sx * 0.93), ("CornerFront", ("-y", BOX_FRONT), sx * 0.95)):
        bezel, lens = side_lamp(f"{nm}_{sx}", face, u, 2.66, 0.30, 0.17, M["red"])
        parts += bezel
        lamps.append(lens)
    face = ("+x", HALF_W) if sx > 0 else ("-x", -HALF_W)
    for nm, y in (("SideFront", -0.45), ("SideBack", 3.15)):
        bezel, lens = side_lamp(f"{nm}_{sx}", face, sx * y, 2.64, 0.28, 0.15, M["red"])
        parts += bezel
        lamps.append(lens)
    bezel, lens = side_lamp(f"Scene_{sx}", face, sx * 2.55, 2.63, 0.30, 0.15, M["clear"])
    lens.name = f"SceneLens_{sx}"
    parts += bezel + [lens]
for nm, face, mat in (("RearCenter", ("+y", BOX_REAR), M["amber"]), ("FrontCenter", ("-y", BOX_FRONT), M["white"])):
    bezel, lens = side_lamp(nm, face, 0.0, 2.68 if nm == "FrontCenter" else 2.77, 0.46 if nm == "FrontCenter" else 0.40,
                            0.14 if nm == "FrontCenter" else 0.07, mat)
    parts += bezel
    lamps.append(lens)

# ---- cab ------------------------------------------------------------------
# Cutaway van cab: side profile extruded across its 2.0 m width, the nose narrowing in plan.
cab_profile = [(-0.80, 0.78), (-0.80, 2.23), (-1.28, 2.265), (-1.56, 2.24), (-1.67, 2.17), (-2.12, 1.48),
               (-2.45, 1.43), (-2.95, 1.35), (-3.22, 1.28), (-3.35, 1.19), (-3.41, 1.02), (-3.42, 0.62),
               (-1.97, 0.62), (-1.97, 0.78)]
cab = prism("Cab", cab_profile, -1.0, 1.0, M["body"], 0.07)


def nose_half(y):
    """Half width of the cab at y."""
    return 1.0 - 0.09 * min(1.0, max(0.0, (-2.45 - y) / 0.95))


for v in cab.data.vertices:
    v.co.x *= nose_half(v.co.y)
# Front wheel arches: subtract a cylinder (radius = tire + 0.12 m clearance) at the front axle.
bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=WHEEL_R + 0.12, depth=2.4, location=(0, FRONT_AXLE, WHEEL_R),
                                    rotation=(0, math.radians(90), 0))
cut_with(cab, bpy.context.active_object)
hollow_cab(cab, (-0.94, 0.94, -2.02, -0.86, 0.84, 2.16), (-1.62, 2.16), (-2.08, 1.50), 0.90,
           [(-0.92, 1.48), (-0.92, 2.12), (-1.56, 2.12), (-1.98, 1.52), (-1.98, 1.48)], 1.0)
CAB_WINDOW = [(-0.92, 1.48), (-0.92, 2.12), (-1.56, 2.12), (-1.98, 1.52), (-1.98, 1.48)]
CAB_DOOR = [(-0.88, 0.84), (-0.88, 2.14), (-1.58, 2.14), (-2.02, 1.50), (-1.97, 0.84)]
cab_doors(cab, CAB_DOOR, CAB_WINDOW, 1.0, band_z=BAND)
parts.append(cab)

# Windshield seal, cowl and wipers.
slope = math.atan2(2.17 - 1.48, 2.12 - 1.67)


def on_glass(x, z, out):
    """A point on the windshield's outer surface at height z, pushed out along its normal."""
    y = -2.12 + (z - 1.48) / math.tan(slope)
    return (x, y - math.sin(slope) * out, z + math.cos(slope) * out)


for a, b in (((-0.92, 2.14), (0.92, 2.14)), ((-0.92, 1.52), (0.92, 1.52)), ((-0.92, 1.52), (-0.92, 2.14)),
             ((0.92, 1.52), (0.92, 2.14))):
    parts.append(cylinder(f"Seal_{a}_{b}", on_glass(*a, 0.0), on_glass(*b, 0.0), 0.016, M["rubber"], 8))
for x0 in (0.62, -0.05):
    parts.append(cylinder(f"WiperArm_{x0}", on_glass(x0, 1.505, 0.025), on_glass(x0 - 0.30, 1.57, 0.025), 0.008, M["frame"], 6))
    parts.append(cylinder(f"WiperBlade_{x0}", on_glass(x0 - 0.02, 1.535, 0.018), on_glass(x0 - 0.56, 1.575, 0.018), 0.010, M["rubber"], 6))
parts.append(box("Cowl", -0.90, 0.90, -2.20, -2.10, 1.44, 1.485, M["frame"], 0.008))

# Running boards, rocker panels and the front fender arches.
for sx in (-1, 1):
    parts.append(box(f"Rocker_{sx}", sx * 0.90, sx * 1.0, -1.92, -0.82, 0.62, 0.84, M["body"], 0.02))
    parts.append(box(f"Board_{sx}", sx * 0.86, sx * 1.12, -1.90, -0.84, 0.50, 0.56, M["diamond"], 0.012))
    parts.append(diamond_bumps(f"BoardBumps_{sx}", *sorted((sx * 0.94, sx * 1.10)), -1.88, -0.86, 0.56))
    parts.append(arc_band(f"Fender_F_{sx}", *sorted((sx * 0.90, sx * 1.045)), FRONT_AXLE, WHEEL_R, 0.50, 0.60, M["trim"], 0, 180))
    parts.append(box(f"Flap_F_{sx}", sx * 0.80, sx * 1.02, -1.96, -1.93, 0.22, 0.60, M["rubber"], 0.004))

# Nose: grille in a chrome surround, headlamp housings, turn lamps, chrome bumper and fog lamps.
NOSE = -3.42
parts.append(box("GrilleBack", -0.58, 0.58, NOSE - 0.012, NOSE + 0.03, 0.72, 1.10, M["frame"], 0.008))
for nm, x0, x1, z0, z1 in (("T", -0.61, 0.61, 1.08, 1.13), ("B", -0.61, 0.61, 0.69, 0.74), ("L", -0.61, -0.56, 0.69, 1.13),
                           ("R", 0.56, 0.61, 0.69, 1.13), ("Spine", -0.03, 0.03, 0.72, 1.10)):
    parts.append(box(f"Grille_{nm}", x0, x1, NOSE - 0.035, NOSE, z0, z1, M["chrome"], 0.012))
for i in range(4):
    z = 0.78 + i * 0.082
    parts.append(box(f"GrilleBar_{i}", -0.57, 0.57, NOSE - 0.026, NOSE - 0.01, z, z + 0.028, M["chrome"], 0.008))
for sx in (-1, 1):
    parts.append(box(f"HeadBezel_{sx}", sx * 0.63, sx * 0.90, NOSE - 0.022, NOSE + 0.03, 0.80, 1.09, M["chrome"], 0.022))
    parts.append(box(f"HeadLens_{sx}", sx * 0.65, sx * 0.80, NOSE - 0.040, NOSE - 0.01, 0.93, 1.06, M["clear"], 0.035))
    lamps.append(box(f"Lamp_Head_{sx}", sx * 0.65, sx * 0.80, NOSE - 0.036, NOSE - 0.01, 0.83, 0.915, M["white"], 0.02))
    parts.append(box(f"TurnLens_F_{sx}", sx * 0.815, sx * 0.885, NOSE - 0.036, NOSE - 0.01, 0.83, 1.06, M["turn"], 0.02))
    lamps.append(box(f"Lamp_Grille_{sx}", sx * 0.20, sx * 0.44, NOSE - 0.055, NOSE - 0.02, 0.95, 1.035, M["red"], 0.012))
    lamps.append(box(f"Lamp_Fender_{sx}", sx * (nose_half(-3.15) - 0.01), sx * (nose_half(-3.15) + 0.022), -3.24, -3.08, 1.04, 1.11, M["red"], 0.008))
parts.append(box("Bumper", -1.02, 1.02, -3.60, -3.38, 0.48, 0.68, M["chrome"], 0.07))
parts.append(box("Valance", -0.92, 0.92, -3.52, -3.36, 0.36, 0.49, M["trim"], 0.035))
for sx in (-1, 1):
    parts.append(box(f"Fog_{sx}", sx * 0.66, sx * 0.84, -3.612, -3.59, 0.54, 0.62, M["clear"], 0.008))
parts.append(box("BumperSlot", -0.42, 0.42, -3.604, -3.59, 0.53, 0.60, M["frame"], 0.004))
parts.append(box("FrontPlate", -0.17, 0.17, -3.616, -3.604, 0.505, 0.635, M["plate"], 0.003))
parts.append(lettering("NW 4031", ("-y", -3.616), 0.0, 0.57, 0.055, M["letters"], out=0.002))
# AMBULANCE in mirror writing on the hood, for the driver ahead.
hood = lettering("AMBULANCE", ("-y", 0.0), 0.0, 0.0, 0.12, M["stripe"], out=0.0, mirrored=True)
bpy.ops.object.select_all(action="DESELECT")
hood.select_set(True)
bpy.context.view_layer.objects.active = hood
bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
hood.rotation_euler = (math.radians(15.4), 0, 0)  # flat text, tilted to the hood's slope
hood.location = (0, -3.085, 1.322)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
parts.append(hood)

# Cab roof: marker lamps, light bar feet, antenna and the siren speaker behind the bumper.
for x in (-0.66, -0.33, 0.0, 0.33, 0.66):
    parts.append(box(f"Marker_{x}", x - 0.045, x + 0.045, -1.64, -1.56, 2.20, 2.255, M["turn"], 0.015))
for x in (-0.66, 0.66):
    parts.append(box(f"BarFoot_{x}", x - 0.05, x + 0.05, -1.36, -1.10, 2.23, 2.30, M["frame"], 0.008))
parts.append(box("BarBase", -0.88, 0.88, -1.40, -1.08, 2.285, 2.32, M["frame"], 0.008))
for name, x0, x1, mat in (("BarL", -0.86, -0.52, "red"), ("BarLC", -0.50, -0.19, "red"), ("BarC", -0.17, 0.17, "white"),
                          ("BarRC", 0.19, 0.50, "red"), ("BarR", 0.52, 0.86, "red")):
    lamps.append(box(f"Lamp_{name}", x0, x1, -1.39, -1.09, 2.32, 2.43, M[mat], 0.045))
parts.append(cylinder("Antenna", (-0.55, -0.98, 2.23), (-0.55, -0.92, 2.85), 0.008, M["frame"], 6))

parts += underbody(FRONT_AXLE, REAR_AXLE, WHEEL_R, -3.20, BOX_REAR - 0.10, 0.88)
add_interior(parts, dict(dash=(-2.05, -1.72, 1.10, 1.42), wheel=(-1.62, 1.40), seat_y=(-0.98, -0.82), floor=0.78,
                         half_w=1.0, roof=2.16, back_y=-0.86, ws_top_y=-1.62, sill_z=1.48, bulkhead=True, pass_through=True))
body = join("Body", parts)

# ---- glass ---------------------------------------------------------------
# Windshield follows the cab slant.
ws = [(-1.62, 2.16), (-2.08, 1.50), (-2.10, 1.50), (-1.64, 2.16)]
join("Glass", [prism("Windshield", ws, -0.92, 0.92, M["glass"], 0.0)])

# ---- lamps ---------------------------------------------------------------
join("LightBar", lamps)

# ---- wheels (origin at the wheel center; the game spins and steers them) --
# Facing -Y, the driver's left is +X: left wheels at +X, right (curb side) at -X.


wheel("Wheel_FL", 0.90, FRONT_AXLE, [0.0], 0.24, WHEEL_R)
wheel("Wheel_FR", -0.90, FRONT_AXLE, [0.0], 0.24, WHEEL_R)
wheel("Wheel_RL", 0.945, REAR_AXLE, [-0.12, 0.12], 0.22, WHEEL_R)
wheel("Wheel_RR", -0.945, REAR_AXLE, [-0.12, 0.12], 0.22, WHEEL_R)
# Glass, lamps and body keep their origin at the world origin (ground, mid-wheelbase).

export(OUT, "ambulance type III")
if PREVIEW:
    preview(PREVIEW, "ambulance")
