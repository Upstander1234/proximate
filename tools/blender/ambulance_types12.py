# Type I and Type II ambulances. Specs: src/assets/vehicles/ambulance_type1.md,
# src/assets/vehicles/ambulance_type2.md. Type III is tools/blender/ambulance_type3.py (same helpers).
#   blender -b -P tools/blender/ambulance_types12.py -- --type 1|2 [--preview out.png]
#   python3 tools/blender/ambulance_types12.py -- --type 1|2    (with pip bpy)
# Blender frame: meters, Z up, -Y forward, ground at z = 0 with the suspension at rest.
# Axles and overall size match AMBULANCE_TYPE_I / AMBULANCE_TYPE_II (raycastVehicle.js).
import math
import os
import sys

import bpy
import bmesh  # noqa: E402  (ships inside bpy, so it loads after it)

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import (M, add_interior, box, cab_doors, cube_cutter, cut_with, export,  # noqa: E402
                            hollow_cab, init_materials, join, preview, prism, rear_doors, reset_scene,
                            side_door, wheel)
from vehicle_detail import (arc_band, chevrons, compartment, cylinder, diamond_bumps, lettering,  # noqa: E402
                            side_lamp, strip, underbody)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None
TYPE = argv[argv.index("--type") + 1] if "--type" in argv else "1"
assert TYPE in ("1", "2"), "--type must be 1 or 2"
OUT = os.path.join(ROOT, "public", "models", f"ambulance_type{TYPE}.glb")

CHEVRON_W = 0.15

scene = reset_scene()
init_materials()
CHEVRON = (M["stripe"], M["lime"])
parts, lamps = [], []


def warning(name, face, u, v, w, h, mat, lens_name=None):
    """A lamp in a bezel. Warning and wig-wag lenses join the LightBar; named ones stay body."""
    bezel, lens = side_lamp(name, face, u, v, w, h, mat)
    parts.extend(bezel)
    if lens_name:
        lens.name = lens_name
        parts.append(lens)
    else:
        lamps.append(lens)


def arch(obj, axle_y, radius, wheel_r):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=2.6, location=(0, axle_y, wheel_r),
                                        rotation=(0, math.radians(90), 0))
    cut_with(obj, bpy.context.active_object)


def narrow_nose(obj, half_at, breaks):
    """Pull the nose in, in plan, ahead of the doors. The shell is split at the taper's ends
    first, so every side face stays flat for the door cuts that follow."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for y in breaks:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, y, 0), plane_no=(0, 1, 0))
    bm.to_mesh(obj.data)
    bm.free()
    for v in obj.data.vertices:
        v.co.x *= half_at(v.co.y) / half_at(0.0)


def windshield(top, base, half_w, wiper_x):
    """Seal, wipers and cowl on the glass line top -> base, both (y, z). Returns the glass."""
    (ty, tz), (by, bz) = top, base
    slope = math.atan2(tz - bz, ty - by)

    def on_glass(x, z, out):
        y = by + (z - bz) / math.tan(slope)
        return (x, y - math.sin(slope) * out, z + math.cos(slope) * out)

    lo, hi = bz + 0.04, tz - 0.02
    for a, b in (((-half_w, hi), (half_w, hi)), ((-half_w, lo), (half_w, lo)), ((-half_w, lo), (-half_w, hi)),
                 ((half_w, lo), (half_w, hi))):
        parts.append(cylinder(f"Seal_{a}_{b}", on_glass(*a, 0.0), on_glass(*b, 0.0), 0.016, M["rubber"], 8))
    for x0 in wiper_x:
        parts.append(cylinder(f"WiperArm_{x0}", on_glass(x0, lo - 0.015, 0.025), on_glass(x0 - 0.30, lo + 0.05, 0.025), 0.008, M["frame"], 6))
        parts.append(cylinder(f"WiperBlade_{x0}", on_glass(x0 - 0.02, lo + 0.02, 0.018), on_glass(x0 - 0.56, lo + 0.06, 0.018), 0.010, M["rubber"], 6))
    parts.append(box("Cowl", -half_w, half_w, by - 0.08, by + 0.02, bz - 0.04, bz + 0.005, M["frame"], 0.008))
    return prism("Windshield", [(ty, tz), (by, bz), (by - 0.02, bz), (ty - 0.02, tz)], -half_w, half_w, M["glass"], 0.0)


def nose(y, grille_half, grille_z, head_x, head_z, bumper_half, bumper_z):
    """Grille in a chrome surround, headlamps with turn lenses, bumper, fog lamps and plate."""
    g0, g1 = grille_z
    parts.append(box("GrilleBack", -grille_half + 0.03, grille_half - 0.03, y - 0.012, y + 0.04, g0 + 0.03, g1 - 0.03, M["frame"], 0.008))
    for nm, x0, x1, z0, z1 in (("T", -grille_half, grille_half, g1 - 0.05, g1), ("B", -grille_half, grille_half, g0, g0 + 0.05),
                               ("L", -grille_half, -grille_half + 0.05, g0, g1), ("R", grille_half - 0.05, grille_half, g0, g1)):
        parts.append(box(f"Grille_{nm}", x0, x1, y - 0.035, y, z0, z1, M["chrome"], 0.012))
    z = g0 + 0.085
    while z < g1 - 0.08:
        parts.append(box(f"GrilleBar_{z:.2f}", -grille_half + 0.04, grille_half - 0.04, y - 0.026, y - 0.01, z, z + 0.028, M["chrome"], 0.008))
        z += 0.082
    z0, z1 = head_z
    mid = z0 + (z1 - z0) * 0.45
    x0, x1 = head_x
    for sx in (-1, 1):
        parts.append(box(f"HeadBezel_{sx}", sx * x0, sx * x1, y - 0.022, y + 0.04, z0, z1, M["chrome"], 0.022))
        parts.append(box(f"HeadLens_{sx}", sx * (x0 + 0.02), sx * (x1 - 0.09), y - 0.040, y - 0.01, mid + 0.01, z1 - 0.025, M["clear"], 0.03))
        lamps.append(box(f"Lamp_Head_{sx}", sx * (x0 + 0.02), sx * (x1 - 0.09), y - 0.036, y - 0.01, z0 + 0.025, mid - 0.005, M["white"], 0.02))
        parts.append(box(f"TurnLens_F_{sx}", sx * (x1 - 0.075), sx * (x1 - 0.015), y - 0.036, y - 0.01, z0 + 0.025, z1 - 0.025, M["turn"], 0.02))
        lamps.append(box(f"Lamp_Grille_{sx}", sx * 0.16, sx * 0.40, y - 0.055, y - 0.02, g1 - 0.19, g1 - 0.10, M["red"], 0.012))
    b0, b1 = bumper_z
    parts.append(box("Bumper", -bumper_half, bumper_half, y - 0.14, y + 0.08, b0, b1, M["chrome"], 0.06))
    parts.append(box("Valance", -bumper_half + 0.12, bumper_half - 0.12, y - 0.06, y + 0.10, b0 - 0.12, b0 + 0.01, M["trim"], 0.035))
    for sx in (-1, 1):
        parts.append(box(f"Fog_{sx}", sx * (bumper_half - 0.36), sx * (bumper_half - 0.18), y - 0.152, y - 0.13, b0 + 0.06, b0 + 0.13, M["clear"], 0.008))
    parts.append(box("BumperSlot", -0.40, 0.40, y - 0.144, y - 0.13, b0 + 0.05, b0 + 0.12, M["frame"], 0.004))
    parts.append(box("FrontPlate", -0.17, 0.17, y - 0.156, y - 0.144, b0 + 0.03, b0 + 0.16, M["plate"], 0.003))
    parts.append(lettering("NW 4031", ("-y", y - 0.156), 0.0, b0 + 0.095, 0.055, M["letters"], out=0.002))


def mirrored_hood(y, z, pitch_deg, height):
    """AMBULANCE in mirror writing on the hood, for the driver ahead."""
    hood = lettering("AMBULANCE", ("-y", 0.0), 0.0, 0.0, height, M["stripe"], out=0.0, mirrored=True)
    bpy.ops.object.select_all(action="DESELECT")
    hood.select_set(True)
    bpy.context.view_layer.objects.active = hood
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    hood.rotation_euler = (math.radians(pitch_deg), 0, 0)  # flat text, tilted to the hood's slope
    hood.location = (0, y, z)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
    parts.append(hood)


def rear_end(rear_y, half_w, door_half, lamp_x, step_z):
    """Step bumper, dock bumpers, plate and tail lamps across the back."""
    parts.append(box("RearStep", -half_w + 0.02, half_w - 0.02, rear_y - 0.04, rear_y + 0.16, step_z, step_z + 0.07, M["diamond"], 0.012))
    parts.append(diamond_bumps("RearStepBumps", -door_half, door_half, rear_y + 0.02, rear_y + 0.14, step_z + 0.07))
    parts.append(box("RearStepFace", -half_w + 0.02, half_w - 0.02, rear_y + 0.11, rear_y + 0.16, step_z - 0.09, step_z + 0.02, M["alum"], 0.012))
    for sx in (-1, 1):
        parts.append(box(f"Dock_{sx}", sx * (half_w - 0.28), sx * (half_w - 0.05), rear_y + 0.15, rear_y + 0.19, step_z - 0.08, step_z + 0.05, M["rubber"], 0.012))
        parts.append(box(f"StepBracket_{sx}", sx * 0.36, sx * 0.48, rear_y - 0.30, rear_y + 0.12, step_z - 0.06, step_z + 0.01, M["frame"], 0.008))
    parts.append(box("RearPlate", 0.24, 0.56, rear_y + 0.16, rear_y + 0.168, step_z - 0.08, step_z + 0.05, M["plate"], 0.003))
    parts.append(lettering("NW 4031", ("+y", rear_y + 0.168), -0.40, step_z - 0.015, 0.055, M["letters"], out=0.002))
    for sx in (-1, 1):
        for nm, z, mat in (("Tail", step_z + 0.82, M["red"]), ("Turn", step_z + 0.62, M["turn"]), ("Reverse", step_z + 0.42, M["clear"])):
            warning(f"{nm}_{sx}", ("+y", rear_y), -sx * lamp_x, z, 0.13, 0.13, mat, None if nm == "Tail" else f"{nm}Lens_{sx}")


def light_bar(y0, y1, z, half_w):
    for x in (-half_w * 0.75, half_w * 0.75):
        parts.append(box(f"BarFoot_{x}", x - 0.05, x + 0.05, y0 + 0.04, y1 - 0.02, z - 0.02, z + 0.04, M["frame"], 0.008))
    parts.append(box("BarBase", -half_w, half_w, y0, y1, z + 0.03, z + 0.06, M["frame"], 0.008))
    step = 2 * half_w / 5
    for i, (name, mat) in enumerate((("BarL", "red"), ("BarLC", "red"), ("BarC", "white"), ("BarRC", "red"), ("BarR", "red"))):
        x0 = -half_w + i * step
        lamps.append(box(f"Lamp_{name}", x0 + 0.01, x0 + step - 0.01, y0 + 0.01, y1 - 0.01, z + 0.06, z + 0.16, M[mat], 0.04))


if TYPE == "1":
    # ==== Type I: box module on a heavy pickup chassis cab, dual rear wheels =================
    FRONT_AXLE, REAR_AXLE, WHEEL_R = -2.62, 1.70, 0.42
    # ---- module: 4.2 m long, 2.44 m wide, floor 0.96 m, roof 2.88 m ---------------------
    BOX_FRONT, BOX_REAR, HALF_W = -0.62, 3.62, 1.21
    FLOOR, ROOF, BAND = 0.96, 2.88, (1.30, 1.48)
    REAR_HALF, REAR_Z0, REAR_Z1 = 0.61, FLOOR - 0.08, 2.72
    CHEVRON_Z = (0.99, 1.78)
    module = box("Module", -HALF_W, HALF_W, BOX_FRONT, BOX_REAR, FLOOR, ROOF, M["body"], 0.07)
    cut_with(module, cube_cutter(-HALF_W + 0.04, HALF_W - 0.04, BOX_FRONT + 0.04, BOX_REAR - 0.04, FLOOR - 0.05, ROOF - 0.04))

    def rear_extra(sx, name):
        u0, u1 = sorted((-sx * 0.006, -sx * REAR_HALF))
        out = chevrons(f"{name}_Chevron", ("+y", BOX_REAR), u0, u1, *CHEVRON_Z, CHEVRON_W, CHEVRON, out=0.013)
        out.append(lettering("NORTHWOOD" if sx > 0 else "EMS", ("+y", BOX_REAR), -sx * 0.30, 1.918, 0.05, M["letters"]))
        return out

    rear_doors(module, BOX_REAR, REAR_HALF, REAR_Z0, REAR_Z1, BAND, (1.98, 2.45), extra=rear_extra)
    DOOR_Y0, DOOR_Y1 = -0.50, 0.42
    side_door(module, -HALF_W, DOOR_Y0, DOOR_Y1, 0.90, 2.60, (1.92, 2.37), BAND,
              extra=(cylinder("Door_Side_Rail", (-HALF_W - 0.05, DOOR_Y0 + 0.09, 1.55), (-HALF_W - 0.05, DOOR_Y0 + 0.09, 2.05), 0.018, M["chrome"]),
                     box("Door_Side_RailFoot0", -HALF_W - 0.05, -HALF_W, DOOR_Y0 + 0.075, DOOR_Y0 + 0.105, 1.55, 1.58, M["chrome"], 0.004),
                     box("Door_Side_RailFoot1", -HALF_W - 0.05, -HALF_W, DOOR_Y0 + 0.075, DOOR_Y0 + 0.105, 2.02, 2.05, M["chrome"], 0.004)))
    parts.append(module)
    parts.append(box("Roof_Cap", -HALF_W + 0.05, HALF_W - 0.05, BOX_FRONT + 0.05, BOX_REAR - 0.05, ROOF, ROOF + 0.05, M["body"], 0.025))
    for y in (0.7, 2.5):
        parts.append(box(f"RoofVent_{y}", -0.30, 0.30, y - 0.25, y + 0.25, ROOF + 0.05, ROOF + 0.11, M["alum"], 0.025))

    # Aluminum corner posts, roof rails and rub rails.
    for sx in (-1, 1):
        for y in (BOX_FRONT + 0.035, BOX_REAR - 0.035):
            parts.append(box(f"Post_{sx}_{y}", sx * (HALF_W - 0.055), sx * (HALF_W + 0.006), y - 0.041, y + 0.041, FLOOR + 0.03, ROOF - 0.03, M["alum"], 0.028))
        parts.append(box(f"RoofRail_{sx}", sx * (HALF_W - 0.055), sx * (HALF_W + 0.006), BOX_FRONT + 0.05, BOX_REAR - 0.05, ROOF - 0.065, ROOF + 0.002, M["alum"], 0.025))
        rails = ((BOX_FRONT + 0.05, BOX_REAR - 0.05),) if sx > 0 else ((BOX_FRONT + 0.05, DOOR_Y0 - 0.01), (DOOR_Y1 + 0.01, BOX_REAR - 0.05))
        for y0, y1 in rails:
            parts.append(box(f"RubRail_{sx}_{y0}", sx * (HALF_W - 0.01), sx * (HALF_W + 0.022), y0, y1, FLOOR + 0.005, FLOOR + 0.07, M["alum"], 0.012))
    for y in (BOX_FRONT + 0.035, BOX_REAR - 0.035):
        parts.append(box(f"RoofEnd_{y}", -HALF_W + 0.05, HALF_W - 0.05, y - 0.041, y + 0.041, ROOF - 0.06, ROOF + 0.006, M["alum"], 0.025))

    # Reflective band with gold pinstripes, and the service name.
    for sx, spans in ((1, ((BOX_FRONT + 0.07, BOX_REAR - 0.07),)),
                      (-1, ((BOX_FRONT + 0.07, DOOR_Y0), (DOOR_Y1, BOX_REAR - 0.07)))):
        face = ("+x", HALF_W) if sx > 0 else ("-x", -HALF_W)
        for y0, y1 in spans:
            u0, u1 = sorted((sx * y0, sx * y1))
            parts.append(strip(f"Band_{sx}_{y0}", face, u0, u1, *BAND, M["stripe"], out=0.011))
            for z in (BAND[0] - 0.055, BAND[1] + 0.025):
                parts.append(strip(f"Pin_{sx}_{y0}_{z}", face, u0, u1, z, z + 0.03, M["gold"], out=0.011))
        parts.append(lettering("NORTHWOOD EMS", face, sx * 1.30, 2.67, 0.17, M["letters"]))
        parts.append(lettering("AMBULANCE", face, sx * 1.70, 1.68, 0.13, M["stripe"]))
    for sx in (-1, 1):
        u0, u1 = sorted((-sx * (REAR_HALF + 0.035), -sx * (HALF_W - 0.075)))
        parts += chevrons(f"Chevron_{sx}", ("+y", BOX_REAR), u0, u1, *CHEVRON_Z, CHEVRON_W, CHEVRON, out=0.005)

    # Outside compartments: driver's side four, curb side three behind the entry door.
    for nm, y0, y1, z0, z1, back in (("Oxygen", -0.52, 0.24, 1.06, 2.48, True), ("Board", 0.30, 1.12, 1.06, 2.48, False),
                                     ("Wheelwell", 1.18, 2.24, 1.58, 2.24, True), ("Rear", 2.34, 3.48, 1.06, 2.48, False)):
        parts += compartment(f"Comp_L_{nm}", 1, HALF_W, y0, y1, z0, z1, back)
    for nm, y0, y1, z0, z1, back in (("Als", 0.50, 1.12, 1.58, 2.48, True), ("Wheelwell", 1.18, 2.24, 1.58, 2.24, True),
                                     ("Rear", 2.34, 3.48, 1.06, 2.48, False)):
        parts += compartment(f"Comp_R_{nm}", -1, -HALF_W, y0, y1, z0, z1, back)

    # Skirt compartments under the floor, leaving the dual-wheel arch open.
    SKIRT_Z0 = 0.52
    for sx in (-1, 1):
        spans = [(-0.58, 1.10), (2.32, 3.56)] if sx > 0 else [(0.46, 1.10), (2.32, 3.56)]
        for y0, y1 in spans:
            parts.append(box(f"Skirt_{sx}_{y0}", sx * 0.80, sx * (HALF_W - 0.01), y0, y1, SKIRT_Z0, 0.87, M["body"], 0.02))
            parts.append(box(f"SkirtLip_{sx}_{y0}", sx * (HALF_W - 0.035), sx * (HALF_W - 0.01), y0, y1, 0.84, FLOOR + 0.01, M["body"], 0.006))
            parts.append(box(f"Kick_{sx}_{y0}", sx * (HALF_W - 0.015), sx * (HALF_W + 0.004), y0 + 0.01, y1 - 0.01, SKIRT_Z0, SKIRT_Z0 + 0.13, M["diamond"], 0.004))
            parts += compartment(f"Comp_Skirt_{sx}_{y0}", sx, sx * (HALF_W - 0.01), y0 + 0.05, y1 - 0.05, SKIRT_Z0 + 0.15, 0.94)
        parts.append(arc_band(f"Fender_R_{sx}", *sorted((sx * (HALF_W - 0.06), sx * (HALF_W + 0.035))), REAR_AXLE, WHEEL_R, 0.50, 0.59, M["alum"], 2, 178))
        parts.append(box(f"Well_R_{sx}", sx * 0.66, sx * 0.72, REAR_AXLE - 0.58, REAR_AXLE + 0.58, 0.48, FLOOR - 0.04, M["frame"], 0))
        parts.append(box(f"Flap_R_{sx}", sx * 0.76, sx * 1.18, REAR_AXLE + 0.62, REAR_AXLE + 0.645, 0.16, 0.58, M["rubber"], 0.004))
    parts.append(box("SideStepWell", -1.05, -0.82, DOOR_Y0 - 0.05, DOOR_Y1 + 0.03, 0.54, 0.86, M["frame"], 0.01))
    for i, (x_out, z) in enumerate(((HALF_W + 0.05, 0.46), (HALF_W - 0.02, 0.72))):
        parts.append(box(f"SideStep_{i}", -x_out, -1.0, DOOR_Y0 - 0.03, DOOR_Y1 + 0.01, z, z + 0.04, M["diamond"], 0.006))
        parts.append(diamond_bumps(f"SideStepBumps_{i}", -x_out, -1.04, DOOR_Y0 - 0.01, DOOR_Y1 - 0.01, z + 0.04))

    rear_end(BOX_REAR, HALF_W, REAR_HALF, 0.96, 0.58)
    for sx in (-1, 1):
        parts.append(box(f"RearDoorFrame_{sx}", sx * REAR_HALF, sx * (REAR_HALF + 0.025), BOX_REAR - 0.002, BOX_REAR + 0.016, REAR_Z0, REAR_Z1, M["alum"], 0))
        x = sx * (REAR_HALF + 0.085)
        parts.append(cylinder(f"RearRail_{sx}", (x, BOX_REAR + 0.06, 1.55), (x, BOX_REAR + 0.06, 2.35), 0.018, M["chrome"]))
        for z in (1.56, 2.34):
            parts.append(cylinder(f"RearRailFoot_{sx}_{z}", (x, BOX_REAR - 0.01, z), (x, BOX_REAR + 0.06, z), 0.016, M["chrome"]))
    parts.append(box("RearHeader", -REAR_HALF - 0.025, REAR_HALF + 0.025, BOX_REAR - 0.002, BOX_REAR + 0.016, REAR_Z1, REAR_Z1 + 0.025, M["alum"], 0))

    # Warning lamps high on every face, white scene lamps on the sides.
    for sx in (-1, 1):
        warning(f"CornerBack_{sx}", ("+y", BOX_REAR), -sx * 0.95, 2.69, 0.30, 0.17, M["red"])
        warning(f"CornerFront_{sx}", ("-y", BOX_FRONT), sx * 0.98, 2.69, 0.30, 0.17, M["red"])
        face = ("+x", HALF_W) if sx > 0 else ("-x", -HALF_W)
        warning(f"SideFront_{sx}", face, sx * -0.24, 2.68, 0.28, 0.15, M["red"])
        warning(f"SideBack_{sx}", face, sx * 3.28, 2.68, 0.28, 0.15, M["red"])
        warning(f"Scene_{sx}", face, sx * 2.62, 2.67, 0.30, 0.15, M["clear"], f"SceneLens_{sx}")
    warning("RearCenter", ("+y", BOX_REAR), 0.0, 2.80, 0.40, 0.07, M["amber"])
    warning("FrontCenter", ("-y", BOX_FRONT), 0.0, 2.71, 0.46, 0.14, M["white"])

    # ---- cab: regular chassis cab with a tall, long hood ---------------------------------
    CAB_HALF = 1.02
    cab = prism("Cab", [(-0.80, 0.66), (-0.80, 2.05), (-0.98, 2.09), (-1.52, 2.09), (-1.68, 2.02), (-2.14, 1.55),
                        (-2.30, 1.50), (-3.30, 1.43), (-3.50, 1.37), (-3.59, 1.22), (-3.60, 0.66)],
                -CAB_HALF, CAB_HALF, M["body"], 0.08)
    narrow_nose(cab, lambda y: CAB_HALF - 0.09 * min(1.0, max(0.0, (-2.30 - y) / 1.0)), (-2.30, -3.30))
    arch(cab, FRONT_AXLE, WHEEL_R + 0.13, WHEEL_R)
    hollow_cab(cab, (-0.96, 0.96, -2.10, -0.86, 0.72, 2.01), (-1.68, 2.02), (-2.14, 1.55), 0.91,
               [(-0.90, 1.55), (-0.90, 1.96), (-1.62, 1.96), (-2.02, 1.57), (-2.02, 1.55)], CAB_HALF)
    cab_doors(cab, [(-0.86, 0.72), (-0.86, 1.99), (-1.64, 1.99), (-2.09, 1.54), (-2.04, 0.72)],
              [(-0.90, 1.55), (-0.90, 1.96), (-1.62, 1.96), (-2.02, 1.57), (-2.02, 1.55)], CAB_HALF, band_z=BAND)
    parts.append(cab)
    glass = windshield((-1.68, 2.02), (-2.14, 1.55), 0.92, (0.62, -0.05))
    parts.append(box("CabBackWindow", -0.60, 0.60, -0.795, -0.775, 1.62, 1.95, M["glass"], 0))

    for sx in (-1, 1):
        parts.append(box(f"Rocker_{sx}", sx * 0.92, sx * CAB_HALF, -2.04, -0.84, 0.56, 0.72, M["body"], 0.02))
        parts.append(box(f"Board_{sx}", sx * 0.88, sx * 1.14, -2.00, -0.84, 0.46, 0.52, M["diamond"], 0.012))
        parts.append(diamond_bumps(f"BoardBumps_{sx}", *sorted((sx * 0.96, sx * 1.12)), -1.98, -0.86, 0.52))
        parts.append(arc_band(f"Fender_F_{sx}", *sorted((sx * 0.90, sx * 1.10)), FRONT_AXLE, WHEEL_R, 0.54, 0.67, M["trim"], 0, 180))
        parts.append(box(f"Flap_F_{sx}", sx * 0.82, sx * 1.04, -2.08, -2.05, 0.22, 0.62, M["rubber"], 0.004))
        x = 0.945
        lamps.append(box(f"Lamp_Fender_{sx}", sx * (x - 0.02), sx * (x + 0.012), -3.42, -3.26, 1.14, 1.21, M["red"], 0.008))
    nose(-3.60, 0.60, (0.78, 1.34), (0.64, 0.91), (0.94, 1.28), 1.05, (0.52, 0.76))
    mirrored_hood(-2.86, 1.474, 4.0, 0.13)

    for x in (-0.66, -0.33, 0.0, 0.33, 0.66):
        parts.append(box(f"Marker_{x}", x - 0.045, x + 0.045, -1.66, -1.58, 2.02, 2.085, M["turn"], 0.015))
    light_bar(-1.42, -1.10, 2.09, 0.86)
    parts.append(cylinder("Antenna", (-0.55, -0.96, 2.08), (-0.55, -0.90, 2.72), 0.008, M["frame"], 6))

    parts += underbody(FRONT_AXLE, REAR_AXLE, WHEEL_R, -3.30, BOX_REAR - 0.10, 0.92)
    add_interior(parts, dict(dash=(-2.10, -1.78, 1.14, 1.47), wheel=(-1.67, 1.46), seat_y=(-1.00, -0.86), floor=0.66,
                             half_w=CAB_HALF, roof=2.04, back_y=-0.86, ws_top_y=-1.68, sill_z=1.55))
    WHEELS = [("Wheel_FL", 0.93, FRONT_AXLE, [0.0], 0.26), ("Wheel_FR", -0.93, FRONT_AXLE, [0.0], 0.26),
              ("Wheel_RL", 0.975, REAR_AXLE, [-0.125, 0.125], 0.23), ("Wheel_RR", -0.975, REAR_AXLE, [-0.125, 0.125], 0.23)]
else:
    # ==== Type II: one high-roof van shell, single rear wheels, curb-side sliding door =========
    FRONT_AXLE, REAR_AXLE, WHEEL_R = -1.95, 1.71, 0.36
    HALF_W, REAR, ROOF, BAND = 1.01, 2.98, 2.70, (1.20, 1.38)
    REAR_HALF, REAR_Z0, REAR_Z1 = 0.77, 0.62, 2.45
    van = prism("Van", [(REAR, 0.50), (REAR, ROOF - 0.12), (REAR - 0.10, ROOF), (-0.60, ROOF), (-1.00, ROOF - 0.06),
                        (-1.30, 2.44), (-1.42, 2.22), (-2.20, 1.42), (-2.42, 1.34), (-2.74, 1.22), (-2.91, 1.06),
                        (-2.97, 0.84), (-2.97, 0.48)], -HALF_W, HALF_W, M["body"], 0.11)

    def van_half(y):
        return HALF_W - 0.11 * min(1.0, max(0.0, (-2.10 - y) / 0.76))

    narrow_nose(van, van_half, (-2.10, -2.97 + 0.11))
    for axle in (FRONT_AXLE, REAR_AXLE):
        arch(van, axle, WHEEL_R + 0.09, WHEEL_R)
    # The cab cavity stops under the windshield header; the patient box behind it runs to the roof.
    hollow_cab(van, (-0.95, 0.95, -2.05, -0.90, 0.56, 2.16), (-1.42, 2.22), (-2.20, 1.42), 0.89,
               [(-0.80, 1.48), (-0.80, 2.08), (-1.34, 2.08), (-1.92, 1.50), (-1.92, 1.48)], HALF_W)
    cut_with(van, cube_cutter(-0.95, 0.95, -0.91, REAR - 0.06, 0.56, ROOF - 0.07))
    cab_doors(van, [(-0.76, 0.60), (-0.76, 2.11), (-1.36, 2.11), (-1.97, 1.50), (-1.97, 0.60)],
              [(-0.80, 1.48), (-0.80, 2.08), (-1.34, 2.08), (-1.92, 1.50), (-1.92, 1.48)], HALF_W, BAND, mirror_reach=-0.10)

    def rear_extra(sx, name):
        u0, u1 = sorted((-sx * 0.006, -sx * REAR_HALF))
        out = chevrons(f"{name}_Chevron", ("+y", REAR), u0, u1, 0.64, 1.18, CHEVRON_W, CHEVRON, out=0.013)
        out.append(lettering("NORTHWOOD" if sx > 0 else "EMS", ("+y", REAR), -sx * 0.40, 1.52, 0.07, M["letters"]))
        return out

    rear_doors(van, REAR, REAR_HALF, REAR_Z0, REAR_Z1, BAND, (1.72, 2.25), extra=rear_extra)
    parts.append(van)
    glass = windshield((-1.42, 2.22), (-2.20, 1.42), 0.90, (0.62, -0.05))

    # Side band, pinstripes and lettering. The driver's side band starts behind the cab door.
    for sx in (-1, 1):
        face = ("+x", HALF_W) if sx > 0 else ("-x", -HALF_W)
        u0, u1 = sorted((sx * -0.74, sx * (REAR - 0.10)))
        parts.append(strip(f"Band_{sx}", face, u0, u1, *BAND, M["stripe"], out=0.009))
        for z in (BAND[0] - 0.055, BAND[1] + 0.025):
            parts.append(strip(f"Pin_{sx}_{z}", face, u0, u1, z, z + 0.03, M["gold"], out=0.009))
        parts.append(lettering("NORTHWOOD EMS", face, sx * 1.05, 2.45, 0.15, M["letters"]))
        parts.append(lettering("AMBULANCE", face, sx * 1.30, 1.56, 0.12, M["stripe"]))
        parts.append(box(f"RubStrip_{sx}", sx * (HALF_W - 0.005), sx * (HALF_W + 0.022), -1.40, 1.18, 0.74, 0.86, M["trim"], 0.01))
        parts.append(box(f"RubStripR_{sx}", sx * (HALF_W - 0.005), sx * (HALF_W + 0.022), 2.24, REAR - 0.10, 0.74, 0.86, M["trim"], 0.01))
        parts.append(box(f"Rocker_{sx}", sx * 0.93, sx * (HALF_W + 0.006), -1.46, 1.20, 0.50, 0.64, M["trim"], 0.02))
        for nm, axle in (("F", FRONT_AXLE), ("R", REAR_AXLE)):
            half = van_half(axle)
            parts.append(arc_band(f"Fender_{nm}_{sx}", *sorted((sx * (half - 0.05), sx * (half + 0.028))), axle, WHEEL_R, 0.44, 0.53, M["trim"], 2, 178))
            parts.append(box(f"Flap_{nm}_{sx}", sx * 0.76, sx * 0.99, axle + 0.50, axle + 0.525, 0.18, 0.52, M["rubber"], 0.004))
            parts.append(box(f"Well_{nm}_{sx}", sx * 0.64, sx * 0.70, axle - 0.46, axle + 0.46, 0.44, 0.84, M["frame"], 0))

    # Driver's side: oxygen and equipment compartment doors in the van skin. Curb side: the slider.
    for nm, y0, y1, z0, z1 in (("Oxygen", -0.66, 0.10, 0.88, 2.20), ("Equip", 2.24, 2.84, 1.46, 2.20)):
        parts += compartment(f"Comp_L_{nm}", 1, HALF_W, y0, y1, z0, z1)
    for nm, y0, y1, z0, z1 in (("F", -0.66, -0.645, 0.64, 2.34), ("R", 0.60, 0.615, 0.64, 2.34), ("T", -0.66, 0.615, 2.32, 2.34)):
        parts.append(box(f"Slide_Seam{nm}", -HALF_W - 0.006, -HALF_W, y0, y1, z0, z1, M["seam"], 0))
    parts.append(box("SlideTrack", -HALF_W - 0.020, -HALF_W, 0.62, 2.30, 1.66, 1.70, M["trim"], 0.006))
    parts.append(box("SlideHandle", -HALF_W - 0.035, -HALF_W - 0.008, -0.56, -0.42, 1.42, 1.47, M["chrome"], 0.008))
    parts.append(box("SlideWindowGasket", -HALF_W - 0.008, -HALF_W, -0.46, 0.42, 1.76, 2.20, M["rubber"], 0))
    parts.append(box("SideStepWell", -0.99, -0.82, -0.66, 0.60, 0.42, 0.62, M["frame"], 0.01))
    parts.append(box("SideStep", -HALF_W - 0.09, -0.92, -0.62, 0.56, 0.36, 0.40, M["diamond"], 0.006))
    parts.append(diamond_bumps("SideStepBumps", -HALF_W - 0.08, -1.03, -0.60, 0.54, 0.40))
    slide_glass = box("SlideWindow", -HALF_W - 0.014, -HALF_W - 0.008, -0.42, 0.38, 1.80, 2.16, M["glass"], 0)

    rear_end(REAR, HALF_W, REAR_HALF, 0.89, 0.46)
    for sx in (-1, 1):
        parts.append(box(f"RearDoorFrame_{sx}", sx * REAR_HALF, sx * (REAR_HALF + 0.022), REAR - 0.002, REAR + 0.014, REAR_Z0, REAR_Z1, M["alum"], 0))
    parts.append(box("RearHeader", -REAR_HALF - 0.022, REAR_HALF + 0.022, REAR - 0.002, REAR + 0.014, REAR_Z1, REAR_Z1 + 0.022, M["alum"], 0))

    for sx in (-1, 1):
        warning(f"CornerBack_{sx}", ("+y", REAR), -sx * 0.76, 2.53, 0.24, 0.11, M["red"])
        face = ("+x", HALF_W) if sx > 0 else ("-x", -HALF_W)
        warning(f"SideFront_{sx}", face, sx * -0.36, 2.55, 0.26, 0.12, M["red"])
        warning(f"SideBack_{sx}", face, sx * 2.60, 2.55, 0.26, 0.12, M["red"])
        warning(f"Scene_{sx}", face, sx * 2.05, 2.55, 0.26, 0.12, M["clear"], f"SceneLens_{sx}")
        lamps.append(box(f"Lamp_Fender_{sx}", sx * (van_half(-2.62) - 0.02), sx * (van_half(-2.62) + 0.014), -2.70, -2.54, 0.98, 1.05, M["red"], 0.008))
    warning("RearCenter", ("+y", REAR), 0.0, 2.55, 0.38, 0.09, M["amber"])

    nose(-2.97, 0.50, (0.68, 1.00), (0.55, 0.82), (0.82, 1.08), 0.93, (0.46, 0.64))
    mirrored_hood(-2.58, 1.285, 20.6, 0.10)
    for x in (-0.60, 0.0, 0.60):
        parts.append(box(f"Marker_{x}", x - 0.045, x + 0.045, -1.10, -1.02, ROOF - 0.07, ROOF - 0.01, M["turn"], 0.015))
    light_bar(-0.92, -0.60, ROOF - 0.01, 0.80)
    parts.append(box("RoofVent", -0.30, 0.30, 1.0, 1.5, ROOF - 0.01, ROOF + 0.06, M["alum"], 0.025))
    parts.append(cylinder("Antenna", (-0.55, -0.30, ROOF - 0.02), (-0.55, -0.24, ROOF + 0.20), 0.008, M["frame"], 6))

    parts += underbody(FRONT_AXLE, REAR_AXLE, WHEEL_R, -2.60, REAR - 0.10, 0.66)
    add_interior(parts, dict(dash=(-2.06, -1.73, 1.05, 1.38), wheel=(-1.63, 1.36), seat_y=(-0.98, -0.84), floor=0.55,
                             half_w=1.0, roof=2.15, back_y=-0.80, ws_top_y=-1.40, sill_z=1.48, bulkhead=True, pass_through=True))
    WHEELS = [("Wheel_FL", 0.87, FRONT_AXLE, [0.0], 0.24), ("Wheel_FR", -0.87, FRONT_AXLE, [0.0], 0.24),
              ("Wheel_RL", 0.87, REAR_AXLE, [0.0], 0.24), ("Wheel_RR", -0.87, REAR_AXLE, [0.0], 0.24)]

join("Body", parts)
join("Glass", [glass] + ([slide_glass] if TYPE == "2" else []))
join("LightBar", lamps)

for w in WHEELS:
    wheel(*w, WHEEL_R)

export(OUT, f"ambulance type {TYPE}")
if PREVIEW:
    preview(PREVIEW, "ambulance")
