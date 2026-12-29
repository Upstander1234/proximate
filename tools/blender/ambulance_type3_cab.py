# The Type III's cab, seen from the driver's seat (ambulance_type3.py builds it into Body).
# Blender frame as vehicle_common.py: meters, Z up, -Y forward, the driver at +X. Shape and
# sizes follow a US cutaway van cab; nothing is copied from a maker. Uses only materials the
# body already has. Each part the game moves is its own node with its origin at the pivot:
# "SteeringWheel" (local Z is the column axis), "SpeedoNeedle" and "TachNeedle" (about the face
# normal), "GasPedal", "BrakePedal" and "ParkPedal" (hung from the arm's top), "Shifter" (the
# column lever) and "GearMark" (the marker on the gear letters, modeled at P). The fuel and
# temperature needles have no value behind them in the game, so they stay part of Body.
#
# The driving view is the limit: nothing here rises above the dash top (DASH_TOP) ahead of the
# driver except the instrument hood, which stays below the windshield's lower edge.

import math
from functools import partial

import bpy

import vehicle_common
from vehicle_common import CONTROL_BUTTONS, M, cube_cutter, cut_with, finish, join, label, material, prism
from vehicle_detail import cylinder, lettering

box = partial(vehicle_common.box, segments=1)   # one chamfer per edge keeps the cab light

FLOOR = 0.84                   # the hollowed cab's inside floor
ROOF = 2.16
HALF_W = 0.94                  # inside half width, 1.88 m clear
BACK_Y, FRONT_Y = -0.86, -2.02
DASH_TOP = 1.42
DASH_FACE = -1.75              # the upright face of the dash, toward the seats
DRIVER_X = 0.45
WHEEL_AT = (DRIVER_X, -1.62, 1.37)   # low enough to read the dials over the hub
WHEEL_TILT = -65.0             # degrees about X: the column axis points back and up
WHEEL_R = 0.185                # 16 in outside diameter with the rim


def disc(name, x, y, z, r, depth, mat, sides=20):
    """A flat round fitting facing the seats (+Y)."""
    return cylinder(name, (x, y - depth / 2, z), (x, y + depth / 2, z), r, mat, sides)


def torus(name, loc, major, minor, mat, rot=(0.0, 0.0, 0.0), segments=20, sides=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot,
                                     major_segments=segments, minor_segments=sides)
    o = bpy.context.active_object
    o.name = name
    return finish(o, mat)


def coil(name, a, b, turns, r, mat):
    """A coiled cord from a to b."""
    out = []
    for i in range(turns):
        t = (i + 0.5) / turns
        p = tuple(a[k] + (b[k] - a[k]) * t for k in range(3))
        out.append(torus(f"{name}_{i}", p, r, 0.0035, mat, segments=8, sides=4))
    return out


def gauge(name, x, z, r, marks, numbers=(), title=None, live=False):
    """A dial on the cluster face: chrome bezel, black face, tick marks and a red needle.
    The scale sweeps 240 degrees, low end at the driver's left. A live needle is its own node
    ("<name>Needle", origin at the hub) for the game to turn from zero."""
    y = DASH_FACE + 0.022
    out = [torus(f"{name}_Bezel", (x, y + 0.006, z), r, 0.0045, M["chrome"], (math.pi / 2, 0, 0), 24, 6),
           disc(f"{name}_Face", x, y, z, r, 0.006, M["frame"], 24)]

    def at(t, rad):
        a = math.radians(210 - 240 * t)          # 0 at lower left, 1 at lower right
        return x - math.cos(a) * rad, z + math.sin(a) * rad

    for i in range(marks):
        t = i / (marks - 1)
        (xa, za), (xb, zb) = at(t, r * 0.74), at(t, r * 0.90)
        out.append(cylinder(f"{name}_Tick{i}", (xa, y + 0.004, za), (xb, y + 0.004, zb), 0.0016, M["label"], 4))
    for i, text in enumerate(numbers):
        u, v = at(i / (len(numbers) - 1), r * 0.54)
        out.append(lettering(text, ("+y", y + 0.003), -u, v, r * 0.15, M["label"], out=0.001))
    if title:
        out.append(lettering(title, ("+y", y + 0.003), -x, z - r * 0.40, r * 0.13, M["label"], out=0.001))
    nx, nz = at(0.0 if live else 0.08, r * 0.80)     # parked, engine idling
    needle = cylinder(f"{name}Needle", (x, y + 0.008, z), (nx, y + 0.008, nz), 0.0022, M["stripe"], 4)
    if live:
        bpy.context.scene.cursor.location = (x, y + 0.008, z)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        bpy.context.scene.cursor.location = (0, 0, 0)
    else:
        out.append(needle)
    out.append(disc(f"{name}_Hub", x, y + 0.009, z, r * 0.12, 0.008, M["trim"], 10))
    return out


def pivot_at(o, at):
    """Move an object's origin to the point it turns about."""
    bpy.context.scene.cursor.location = at
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = (0, 0, 0)
    return o


def vent(name, x, z, w, h):
    y = DASH_FACE
    out = [box(f"{name}_Frame", x - w / 2, x + w / 2, y - 0.01, y + 0.012, z - h / 2, z + h / 2, M["frame"], 0.008)]
    for k in range(4):
        zz = z - h / 2 + h * (k + 1) / 5
        out.append(box(f"{name}_Slat{k}", x - w / 2 + 0.008, x + w / 2 - 0.008, y + 0.012, y + 0.018,
                       zz - 0.0025, zz + 0.0025, M["seam"], 0))
    out.append(box(f"{name}_Tab", x - 0.008, x + 0.008, y + 0.016, y + 0.028, z - 0.006, z + 0.006, M["chrome"], 0))
    return out


def dash():
    pad = [(-2.04, 1.33), (-1.75, 1.33), (-1.705, 1.365), (-1.70, 1.395), (-1.73, DASH_TOP), (-2.04, DASH_TOP)]
    # Cut back over the instrument cluster, so nothing overhangs the dials.
    recess = [(-2.04, 1.33), (-1.77, 1.33), (-1.755, 1.38), (-1.76, DASH_TOP), (-2.04, DASH_TOP)]
    out = [
        # Soft top pad running to the windshield, its rear edge rounded over.
        prism("DashPad_R", pad, -HALF_W + 0.01, 0.25, M["trim"], 0.008),
        prism("DashPad_Cluster", recess, 0.25, 0.65, M["trim"], 0.006),
        prism("DashPad_L", pad, 0.65, HALF_W - 0.01, M["trim"], 0.008),
        box("DashFace", -HALF_W + 0.01, HALF_W - 0.01, FRONT_Y, DASH_FACE, 1.14, 1.34, M["dash"], 0.02),
        box("Firewall", -HALF_W, HALF_W, FRONT_Y - 0.01, FRONT_Y + 0.012, FLOOR, 1.16, M["frame"], 0),
    ]
    for sx in (-1, 1):
        out.append(box(f"Kick_{sx}", min(sx * 0.86, sx * HALF_W), max(sx * 0.86, sx * HALF_W), FRONT_Y, -1.74,
                       FLOOR, 1.15, M["dash"], 0.02))
        # Defroster slots at the base of the glass and a round vent at each end.
        for k in range(9):
            x = sx * (0.14 + k * 0.035)
            out.append(box(f"Defrost_{sx}_{k}", x - 0.012, x + 0.012, -1.99, -1.93, DASH_TOP - 0.002, DASH_TOP + 0.002,
                           M["frame"], 0))
        out += [torus(f"VentRing_{sx}", (sx * 0.82, DASH_FACE + 0.012, 1.285), 0.045, 0.009, M["frame"],
                      (math.pi / 2, 0, 0), 16, 6),
                disc(f"VentBack_{sx}", sx * 0.82, DASH_FACE + 0.002, 1.285, 0.043, 0.008, M["rubber"], 16),
                box(f"VentVane_{sx}", sx * 0.82 - 0.04, sx * 0.82 + 0.04, DASH_FACE + 0.006, DASH_FACE + 0.014,
                    1.281, 1.289, M["seam"], 0)]

    # Instrument cluster behind the wheel, under its own hood.
    out += [
        box("ClusterHood", 0.24, 0.66, -1.79, -1.70, DASH_TOP, DASH_TOP + 0.045, M["trim"], 0.022),
        box("ClusterPanel", 0.26, 0.64, DASH_FACE - 0.005, DASH_FACE + 0.02, 1.20, 1.412, M["frame"], 0.012),
    ]
    out += gauge("Speedo", 0.54, 1.332, 0.062, 13, ("0", "20", "40", "60", "80", "100", "120"), "MPH", live=True)
    out += gauge("Tach", 0.36, 1.332, 0.062, 11, ("0", "1", "2", "3", "4", "5"), "RPM", live=True)
    out += gauge("Fuel", 0.45, 1.362, 0.024, 5)
    out += gauge("Temp", 0.45, 1.305, 0.024, 5)
    y = DASH_FACE + 0.02
    out += [lettering("E    F", ("+y", y), -0.45, 1.348, 0.007, M["label"], out=0.012),
            lettering("P R N D 2 1", ("+y", y), -0.45, 1.248, 0.011, M["label"], out=0.002)]
    pivot_at(box("GearMark", 0.4822, 0.4922, y, y + 0.003, 1.232, 1.236, M["stripe"], 0), (0.4872, y, 1.234))
    for i, mat in enumerate(("stripe", "gold", "lime")):
        out.append(disc(f"Telltale_{i}", 0.425 + i * 0.025, y + 0.002, 1.272, 0.006, 0.004, M[mat], 8))

    # Left of the wheel: lamp knob, parking brake release. Right of it: ignition and key.
    out += [disc("LampKnob", 0.73, DASH_FACE + 0.015, 1.245, 0.022, 0.03, M["frame"], 16),
            disc("LampKnobCap", 0.73, DASH_FACE + 0.032, 1.245, 0.014, 0.004, M["chrome"], 12),
            box("BrakeRelease", 0.74, 0.83, DASH_FACE - 0.005, DASH_FACE + 0.015, 1.145, 1.17, M["frame"], 0.008),
            disc("Ignition", 0.21, DASH_FACE + 0.008, 1.24, 0.019, 0.016, M["chrome"], 14),
            box("Key", 0.207, 0.213, DASH_FACE + 0.012, DASH_FACE + 0.05, 1.228, 1.252, M["alum"], 0),
            box("KeyFob", 0.203, 0.217, DASH_FACE + 0.04, DASH_FACE + 0.052, 1.18, 1.23, M["rubber"], 0.004)]

    # Center stack: two vents over the fleet radio and the heater controls.
    out.append(box("Stack", -0.18, 0.16, DASH_FACE - 0.005, DASH_FACE + 0.02, 1.13, 1.40, M["dash"], 0.012))
    out += vent("VentL", 0.075, 1.36, 0.12, 0.06) + vent("VentR", -0.095, 1.36, 0.12, 0.06)
    y = DASH_FACE + 0.02
    out += [box("Radio", -0.15, 0.13, y, y + 0.014, 1.242, 1.315, M["frame"], 0.006),
            box("RadioLcd", -0.075, 0.055, y + 0.014, y + 0.016, 1.268, 1.302, M["gauge"], 0),
            lettering("NW FLEET 1", ("+y", y + 0.016), 0.01, 1.285, 0.011, M["frame"], out=0.001)]
    for i, x in enumerate((0.102, -0.122)):
        out.append(disc(f"RadioKnob_{i}", x, y + 0.028, 1.285, 0.017, 0.028, M["trim"], 12))
    for i in range(5):
        x = -0.07 + i * 0.03
        out.append(box(f"Preset_{i}", x - 0.01, x + 0.01, y + 0.014, y + 0.02, 1.248, 1.26, M["seam"], 0))
    out.append(box("Heater", -0.15, 0.13, y, y + 0.01, 1.15, 1.228, M["frame"], 0.006))
    for i, x in enumerate((0.075, -0.01, -0.095)):
        out += [disc(f"HeatKnob_{i}", x, y + 0.022, 1.192, 0.024, 0.028, M["trim"], 14),
                box(f"HeatMark_{i}", x - 0.002, x + 0.002, y + 0.036, y + 0.038, 1.196, 1.214, M["label"], 0)]

    # Passenger side: glove box with its latch, airbag cover above it.
    out += [box("AirbagCover", -0.72, -0.30, DASH_FACE - 0.004, DASH_FACE + 0.006, 1.29, 1.335, M["dash"], 0.008),
            box("GloveGap", -0.74, -0.28, DASH_FACE - 0.004, DASH_FACE + 0.004, 1.148, 1.282, M["frame"], 0),
            box("GloveDoor", -0.732, -0.288, DASH_FACE, DASH_FACE + 0.016, 1.156, 1.274, M["dash"], 0.012),
            box("GloveLatch", -0.55, -0.47, DASH_FACE + 0.016, DASH_FACE + 0.024, 1.244, 1.262, M["chrome"], 0.004)]
    return out


def data_terminal():
    """The mobile data terminal on its pole, angled toward the driver. The game paints its map on
    the Int_Screen face, so the screen's size and place stay put."""
    out = [box("MdtArm", -0.10, -0.06, -1.72, -1.52, 1.37, 1.44, M["frame"], 0.01),
           cylinder("MdtPole", (-0.15, -1.60, 1.04), (-0.24, -1.56, 1.45), 0.018, M["frame"], 10),
           disc("MdtPoleFoot", -0.15, -1.60, 1.055, 0.034, 0.02, M["trim"], 12)]
    for name, x0, x1, y0, y1, z0, z1, mat, bevel in (
            ("Mdt", -0.42, -0.08, -1.55, -1.52, 1.42, 1.64, M["trim"], 0.01),
            ("MdtScreen", -0.40, -0.10, -1.516, -1.514, 1.44, 1.62, M["screen"], 0)):
        o = box(name, x0, x1, y0, y1, z0, z1, mat, bevel)
        o.rotation_euler = (math.radians(-12), 0, math.radians(-14))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        out.append(o)
    # Keyboard tray under the screen.
    out.append(box("Keyboard", -0.40, -0.12, -1.53, -1.40, 1.385, 1.402, M["frame"], 0.006))
    for row in range(4):
        for col in range(10):
            x, y = -0.385 + col * 0.0265, -1.512 + row * 0.027
            out.append(box(f"Key_{row}_{col}", x, x + 0.019, y, y + 0.018, 1.402, 1.406, M["seam"], 0))
    return out


def column():
    """What holds the wheel: the shrouded column, column shifter and turn signal stalk. The
    shifter is left as its own node."""
    wx, wy, wz = WHEEL_AT
    a = math.radians(-WHEEL_TILT)
    ay, az = math.sin(a), math.cos(a)                       # toward the driver along the column

    def on_axis(d):
        return (wx, wy + ay * d, wz + az * d)

    root = (wx - 0.05, wy - 0.10, wz - 0.045)
    lever = join("Shifter", [cylinder("ShiftRod", root, (0.28, -1.60, 1.352), 0.009, M["chrome"], 8),
                             cylinder("ShiftKnob", (0.285, -1.603, 1.353), (0.245, -1.58, 1.35), 0.017, M["chrome"], 10)])
    pivot_at(lever, root)

    return [cylinder("ColumnShaft", on_axis(-0.02), on_axis(-0.09), 0.028, M["trim"], 12),
            cylinder("ColumnShroud", on_axis(-0.07), on_axis(-0.19), 0.058, M["trim"], 14),
            cylinder("Stalk", (wx + 0.05, wy - 0.09, wz - 0.04), (0.64, -1.645, 1.375), 0.009, M["frame"], 8),
            cylinder("StalkTip", (0.625, -1.648, 1.373), (0.668, -1.637, 1.378), 0.015, M["trim"], 10)]


def steering_wheel():
    """The wheel as its own node, flat in its local XY plane; tilted into place, +Y local is its
    six o'clock."""
    r, out = WHEEL_R, []
    out.append(torus("Rim", (0, 0, 0), r, 0.019, M["trim"], segments=36, sides=10))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.062, depth=0.04, location=(0, 0, -0.012))
    hub = finish(bpy.context.active_object, M["trim"], 0.012)
    out.append(hub)
    out.append(box("HornPad", -0.075, 0.075, -0.038, 0.052, -0.006, 0.022, M["trim"], 0.018))
    for sx in (-1, 1):                                       # spokes at a quarter to three
        x0, x1 = sorted((sx * 0.05, sx * (r - 0.008)))
        out.append(box(f"Spoke_{sx}", x0, x1, -0.020, 0.018, -0.016, 0.004, M["trim"], 0.008))
        out.append(box(f"ThumbGrip_{sx}", sx * r - 0.024, sx * r + 0.024, -0.055, -0.012, -0.014, 0.016, M["trim"], 0.012))
    out.append(box("SpokeLow", -0.028, 0.028, 0.045, r - 0.006, -0.016, 0.004, M["trim"], 0.008))
    wheel = join("SteeringWheel", out)
    wheel.location = WHEEL_AT
    wheel.rotation_euler = (math.radians(WHEEL_TILT), 0, 0)
    return wheel


def pedals():
    """The three pedals, each one node (one material, so one draw call) left out of Body."""
    for name, x, w, h, z in (("Gas", 0.33, 0.055, 0.15, 0.96), ("Brake", 0.50, 0.12, 0.085, 1.01),
                             ("Park", 0.78, 0.07, 0.06, 1.05)):
        out = [cylinder(f"{name}_Arm", (x, -1.98, 1.14), (x, -1.86, z + 0.02), 0.012, M["rubber"], 8),
               box(f"{name}_Pad", x - w / 2, x + w / 2, -1.87, -1.845, z - h / 2, z + h / 2, M["rubber"], 0.008)]
        for k in range(3):
            zz = z - h / 2 + h * (k + 1) / 4
            out.append(box(f"{name}_Rib{k}", x - w / 2 + 0.008, x + w / 2 - 0.008, -1.845, -1.841,
                           zz - 0.004, zz + 0.004, M["rubber"], 0))
        pivot_at(join(f"{name}Pedal", out), (x, -1.98, 1.14))


def console():
    """The engine cover between the seats and the console on it, with the light and siren head.
    The buttons keep their places; the game picks them by name. Returns (parts, controls)."""
    top = 1.07                                                # the console's top face
    out = [box("Doghouse", -0.19, 0.19, FRONT_Y, -1.14, FLOOR, 1.03, M["trim"], 0.07),
           box("Console", -0.17, 0.17, -1.72, -1.13, 0.98, top, M["dash"], 0.018),
           box("ControlHead", -0.15, 0.15, -1.68, -1.37, top, top + 0.02, M["frame"], 0.006)]
    controls = []
    for i, (key, text) in enumerate(CONTROL_BUTTONS):
        row, col = divmod(i, 4)
        cx, cy = 0.105 - col * 0.07, -1.62 + row * 0.16
        btn = box(f"Ctl_{key}", cx - 0.028, cx + 0.028, cy - 0.035, cy + 0.035, top + 0.02, top + 0.035,
                  material(f"Btn_{key}", "#3B4148"), 0.004)
        controls.append(btn)
        label(text, cx, cy + 0.058, top + 0.022, 0.016, out)
    # Behind the head: two cups and the radio microphone on its clip.
    for i, x in enumerate((0.07, -0.07)):
        out += [torus(f"Cup_{i}", (x, -1.28, top + 0.004), 0.043, 0.006, M["chrome"], segments=16),
                cylinder(f"CupWell_{i}", (x, -1.28, top - 0.002), (x, -1.28, top + 0.002), 0.042, M["rubber"], 16)]
    out += [box("MicClip", 0.02, 0.10, -1.205, -1.15, top, top + 0.014, M["frame"], 0.004),
            box("Mic", 0.028, 0.092, -1.215, -1.14, top + 0.014, top + 0.048, M["rubber"], 0.014),
            box("MicKey", 0.090, 0.099, -1.20, -1.16, top + 0.024, top + 0.040, M["stripe"], 0.003)]
    out += coil("MicCord", (0.03, -1.17, top + 0.02), (-0.13, -1.20, top + 0.012), 14, 0.011, M["rubber"])
    return out, controls


def seats():
    out = []
    for sx in (-1, 1):
        def xs(a, b):
            return (min(sx * a, sx * b), max(sx * a, sx * b))

        out += [
            box(f"Pedestal_{sx}", *xs(0.28, 0.64), -1.36, -0.90, FLOOR, 1.05, M["trim"], 0.02),
            box(f"SeatBase_{sx}", *xs(0.21, 0.71), -1.44, -0.83, 1.03, 1.17, M["seat"], 0.04),
            box(f"Cushion_{sx}", *xs(0.29, 0.63), -1.46, -0.97, 1.14, 1.23, M["seat"], 0.035),
            box(f"SeatBack_{sx}", *xs(0.22, 0.70), -0.95, -0.87, 1.20, 1.90, M["seat"], 0.035),
            box(f"Lumbar_{sx}", *xs(0.30, 0.62), -0.98, -0.93, 1.25, 1.88, M["seat"], 0.02),
            box(f"Headrest_{sx}", *xs(0.33, 0.59), -0.985, -0.865, 1.97, 2.13, M["seat"], 0.05),
            box(f"Buckle_{sx}", *xs(0.175, 0.20), -1.08, -1.03, 1.16, 1.27, M["frame"], 0.006),
            box(f"BuckleKey_{sx}", *xs(0.172, 0.203), -1.07, -1.04, 1.27, 1.285, M["stripe"], 0.003),
        ]
        for x0, x1 in ((0.21, 0.29), (0.63, 0.71)):
            out += [box(f"Bolster_{sx}_{x0}", *xs(x0, x1), -1.45, -0.93, 1.14, 1.245, M["seat"], 0.035),
                    box(f"Wing_{sx}_{x0}", *xs(x0, x1), -0.99, -0.87, 1.22, 1.78, M["seat"], 0.035)]
        for i, x in enumerate((0.40, 0.52)):
            out.append(cylinder(f"Post_{sx}_{i}", (sx * x, -0.91, 1.88), (sx * x, -0.91, 1.99), 0.009, M["chrome"], 8))
        for k, y in enumerate((-1.33, -1.21, -1.09)):
            out.append(box(f"Stitch_{sx}_{k}", *xs(0.30, 0.62), y, y + 0.006, 1.229, 1.232, M["frame"], 0))
        # The shoulder belt stowed down the pillar, with its guide ring at the top.
        out += [box(f"Belt_{sx}", *xs(0.905, 0.915), -0.945, -0.895, 1.02, 1.86, M["frame"], 0.002),
                box(f"BeltRing_{sx}", *xs(0.89, 0.935), -0.955, -0.885, 1.85, 1.91, M["trim"], 0.01),
                box(f"BeltReel_{sx}", *xs(0.87, 0.935), -0.97, -0.88, 0.92, 1.04, M["trim"], 0.015)]
    return out


def doors():
    out = []
    for sx in (-1, 1):
        def xs(a, b):
            return (min(sx * a, sx * b), max(sx * a, sx * b))

        out += [
            box(f"DoorPanel_{sx}", *xs(0.93, 0.965), -1.72, -0.92, 0.90, 1.47, M["door"], 0.01),
            box(f"SillCap_{sx}", *xs(0.915, 0.97), -1.72, -0.92, 1.465, 1.495, M["trim"], 0.01),
            box(f"Armrest_{sx}", *xs(0.86, 0.935), -1.45, -1.02, 1.33, 1.385, M["trim"], 0.022),
            box(f"SwitchPod_{sx}", *xs(0.865, 0.925), -1.46, -1.34, 1.385, 1.397, M["frame"], 0.004),
            box(f"Latch_{sx}", *xs(0.91, 0.932), -1.60, -1.50, 1.39, 1.43, M["frame"], 0.006),
            box(f"LatchLever_{sx}", *xs(0.90, 0.915), -1.585, -1.525, 1.402, 1.418, M["chrome"], 0.004),
            box(f"MapPocket_{sx}", *xs(0.885, 0.935), -1.42, -0.98, 0.95, 1.12, M["dash"], 0.015),
        ]
        for k in range(3):
            y = -1.43 + k * 0.028
            out.append(box(f"Switch_{sx}_{k}", *xs(0.875, 0.905), y, y + 0.018, 1.397, 1.405, M["chrome"], 0))
        out.append(torus(f"Speaker_{sx}", (sx * 0.928, -1.60, 1.05), 0.075, 0.008, M["frame"], (0, math.pi / 2, 0), 20, 6))
        for k in range(5):
            z = 1.05 - 0.048 + k * 0.024
            half = math.sqrt(max(0.0, 0.07 ** 2 - (z - 1.05) ** 2))
            out.append(box(f"Grille_{sx}_{k}", *xs(0.925, 0.933), -1.60 - half, -1.60 + half, z - 0.005, z + 0.005,
                           M["frame"], 0))
        # Trim over the windshield pillar.
        out.append(cylinder(f"APillar_{sx}", (sx * 0.928, -2.03, 1.46), (sx * 0.928, -1.60, 2.10), 0.024, M["headliner"], 10))
    # The passenger's grab handle on that pillar.
    a, b = (-0.875, -1.87, 1.70), (-0.875, -1.72, 1.92)
    out += [cylinder("GrabBar", a, b, 0.015, M["trim"], 10),
            cylinder("GrabFootLow", a, (-0.925, a[1], a[2]), 0.012, M["trim"], 8),
            cylinder("GrabFootHigh", b, (-0.925, b[1], b[2]), 0.012, M["trim"], 8)]
    return out


def overhead():
    wt = -1.62                                               # top edge of the windshield
    out = [box("Headliner", -HALF_W + 0.01, HALF_W - 0.01, wt, BACK_Y, ROOF - 0.04, ROOF, M["headliner"], 0.01)]
    for vx0, vx1 in ((0.10, 0.66), (-0.66, -0.10)):
        out += [box(f"Visor_{vx0}", vx0, vx1, wt + 0.02, wt + 0.20, ROOF - 0.068, ROOF - 0.045, M["headliner"], 0.01),
                cylinder(f"VisorRod_{vx0}", (vx0, wt + 0.03, ROOF - 0.05), (vx1, wt + 0.03, ROOF - 0.05), 0.006,
                         M["chrome"], 6)]
    out += [box("MirrorStem", -0.01, 0.01, wt + 0.05, wt + 0.07, ROOF - 0.12, ROOF - 0.04, M["trim"], 0),
            box("Mirror", -0.13, 0.13, wt + 0.055, wt + 0.09, ROOF - 0.18, ROOF - 0.11, M["trim"], 0.012),
            box("MirrorGlass", -0.118, 0.118, wt + 0.09, wt + 0.092, ROOF - 0.172, ROOF - 0.118, M["chrome"], 0),
            # Overhead switch console: a rocker bank and two map lamps.
            box("Overhead", -0.28, 0.28, -1.34, -1.08, ROOF - 0.085, ROOF - 0.03, M["dash"], 0.015),
            box("OverheadPanel", -0.19, 0.19, -1.30, -1.14, ROOF - 0.091, ROOF - 0.085, M["frame"], 0)]
    for i, text in enumerate(("SCENE L", "SCENE R", "LOAD", "BOX LT", "MODULE")):
        x = 0.14 - i * 0.07
        out.append(box(f"Rocker_{i}", x - 0.022, x + 0.022, -1.26, -1.20, ROOF - 0.102, ROOF - 0.091, M["seam"], 0.003))
        out.append(box(f"RockerLed_{i}", x - 0.007, x + 0.007, -1.212, -1.204, ROOF - 0.104, ROOF - 0.102,
                       M["gold" if i == 4 else "label"], 0))
        t = lettering(text, ("-y", 0.0), 0.0, 0.0, 0.009, M["label"], out=0.0)
        t.rotation_euler = (math.radians(180), 0, math.pi)   # lies on the underside, read looking up
        t.location = (x, -1.165, ROOF - 0.092)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
        out.append(t)
    for sx in (-1, 1):
        out.append(cylinder(f"MapLamp_{sx}", (sx * 0.235, -1.21, ROOF - 0.092), (sx * 0.235, -1.21, ROOF - 0.085),
                            0.028, M["gauge"], 14))
    return out


def bulkhead():
    """The wall to the patient compartment with its pass-through, and what hangs on it."""
    face = BACK_Y - 0.04
    wall = box("Bulkhead", -HALF_W, HALF_W, face, BACK_Y, FLOOR, ROOF, M["door"], 0)
    cut_with(wall, cube_cutter(-0.28, 0.28, BACK_Y - 0.1, BACK_Y + 0.05, 1.63, 2.01))
    out = [wall]
    for name, x0, x1, z0, z1 in (("T", -0.30, 0.30, 2.01, 2.03), ("B", -0.30, 0.30, 1.61, 1.63),
                                 ("L", 0.28, 0.30, 1.63, 2.01), ("R", -0.30, -0.28, 1.63, 2.01),
                                 ("Mid", -0.008, 0.008, 1.63, 2.01)):
        out.append(box(f"Pass_{name}", x0, x1, face - 0.012, face, z0, z1, M["alum"], 0))
    # Exam gloves over the window, where either seat can reach.
    for i, size in enumerate(("M", "L", "XL")):
        x = 0.19 - i * 0.19
        out += [box(f"Gloves_{i}", x - 0.085, x + 0.085, face - 0.055, face, 2.035, 2.11, M["gauge"], 0.006),
                box(f"GlovesBand_{i}", x - 0.086, x + 0.086, face - 0.056, face - 0.04, 2.035, 2.052, M["letters"], 0),
                box(f"GlovesSlot_{i}", x - 0.04, x + 0.04, face - 0.057, face - 0.055, 2.065, 2.09, M["frame"], 0),
                lettering(size, ("-y", face - 0.056), x + 0.065, 2.075, 0.018, M["frame"], out=0.001)]
    # Portable radios in their charger behind the driver.
    out.append(box("Charger", 0.73, 0.91, face - 0.06, face, 1.55, 1.63, M["frame"], 0.008))
    for i, x in enumerate((0.775, 0.865)):
        out += [box(f"Portable_{i}", x - 0.03, x + 0.03, face - 0.05, face - 0.008, 1.60, 1.73, M["rubber"], 0.01),
                box(f"PortableLcd_{i}", x - 0.018, x + 0.018, face - 0.052, face - 0.05, 1.665, 1.70, M["gauge"], 0),
                cylinder(f"PortableAnt_{i}", (x - 0.012, face - 0.03, 1.73), (x - 0.012, face - 0.03, 1.86), 0.007, M["rubber"], 8),
                box(f"ChargeLed_{i}", x - 0.008, x + 0.008, face - 0.062, face - 0.06, 1.575, 1.59, M["lime"], 0)]
    # Extinguisher in its bracket behind the passenger seat.
    x, y = -0.85, face - 0.07
    out += [cylinder("CabExt", (x, y, 0.92), (x, y, 1.30), 0.062, M["stripe"], 16),
            cylinder("CabExtNeck", (x, y, 1.30), (x, y, 1.35), 0.022, M["chrome"], 10),
            box("CabExtValve", x - 0.045, x + 0.035, y - 0.014, y + 0.014, 1.34, 1.368, M["frame"], 0.004),
            box("CabExtStrap", x - 0.068, x + 0.068, y - 0.068, face, 1.14, 1.17, M["frame"], 0.004)]
    return out


def floor_mat():
    out = [box("FloorMat", -HALF_W, HALF_W, FRONT_Y, BACK_Y, FLOOR - 0.008, FLOOR + 0.006, M["rubber"], 0)]
    for sx in (-1, 1):
        for k in range(8):
            x = sx * (0.28 + k * 0.07)
            out.append(box(f"MatRib_{sx}_{k}", x - 0.008, x + 0.008, -1.82, -1.48, FLOOR + 0.006, FLOOR + 0.010, M["frame"], 0))
    return out


def add_cab(parts):
    """Append the cab to Body's parts. Returns the control buttons (kept separate from Body)."""
    console_parts, controls = console()
    parts += (floor_mat() + dash() + data_terminal() + column() + console_parts + seats() + doors()
              + overhead() + bulkhead())
    steering_wheel()
    pedals()
    return controls
