# Type III patient compartment. Spec: src/assets/vehicles/ambulance_type3_interior.md
#   blender -b -P tools/blender/ambulance_type3_interior.py -- [--preview out.png]
# Writes public/models/ambulance_type3_interior.glb.
#
# Blender frame, same as ambulance_type3.py: meters, Z up, -Y forward, ground at
# z = 0 with the suspension at rest. Facing -Y the driver's left is +X, so in the
# United States the curb side is -X and the street side is +X: the squad bench is
# at -X and the cot at +X.
#
# It is built to fit inside that script's module shell, which runs y -0.80 to 3.50,
# x -1.18 to 1.18 and z 0.95 to 2.85.

import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, finish, init_materials, join, material, preview, reset_scene  # noqa: E402
from vehicle_detail import cylinder, lettering  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "ambulance_type3_interior.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None
# --inside renders from the rear doors looking forward, which is the only view
# that shows an interior; the default outside view just shows the shell.
INSIDE = "--inside" in argv

# Interior envelope. FLOOR is the finished floor: 0.86 m above the ground, which is
# the load height the cot has to meet (src/sim3d/equipment/stretcher.js, FLOOR_H).
FLOOR, CEIL = 0.86, 2.78
X0, X1 = -1.13, 1.13          # 2.26 m clear width (89 in)
Y0, Y1 = -0.72, 3.42          # 4.14 m front wall to rear doors
DOOR_HALF = 0.61              # 1.22 m rear door opening

scene = reset_scene()
init_materials()
# Walls and floor are kept below paper white: under the game's sky light a brighter shell washes out.
M = {
    "panel": material("Int_Panel", "#C4C3BD", rough=0.55),
    "floor": material("Int_Floor", "#454B4D", rough=0.6),
    "fleck": material("Int_FloorFleck", "#7C8486", rough=0.6),
    "seat": material("Int_Upholstery", "#2B4A68", rough=0.5),
    "piping": material("Int_Piping", "#16283A", rough=0.45),
    "cabinet": material("Int_Cabinet", "#B4B9BC", rough=0.4),
    "seam": material("Int_Seam", "#2B2F33", rough=0.5),
    "counter": material("Int_Counter", "#7F878B", rough=0.25, metal=0.6),
    "chrome": material("Int_Chrome", "#D5D8DB", rough=0.18, metal=1.0),
    "dome": material("Int_Dome", "#FFF8E4", emit=0.9),
    # Reference photographs of a Type II module: the ceiling grab rail and the
    # rear door sill plate are safety yellow, the cabinet door faces and the
    # switch panel are near black, and the suction jar is clear blue.
    "yellow": material("Int_Yellow", "#E9B800", rough=0.3),
    "door": material("Int_CabinetDoor", "#2A2C30", rough=0.4),
    "glass": material("Int_Glass", "#BFD6DE", rough=0.04),  # "Glass": the game makes it see-through
    "o2": material("Int_O2", "#1F7A45", rough=0.35),
    "jar": material("Int_Jar", "#8FB8D8", rough=0.08),
    "red": material("Int_Switch", "#B5312B", rough=0.35),
    "belt": material("Int_Belt", "#101114", rough=0.8),
    "white": material("Int_Supply", "#E4E2DA", rough=0.6),
    "blue": material("Int_SupplyBlue", "#3D6FB0", rough=0.5),
    "green": material("Int_SupplyGreen", "#3E8A5C", rough=0.5),
    "orange": material("Int_SupplyOrange", "#D9772B", rough=0.5),
    "purple": material("Int_Glove", "#6A4FA3", rough=0.5),
    "ink": material("Int_Ink", "#1B1D22", rough=0.6),
}
rng = random.Random(7)


def disc(name, x, y, z, r, depth, mat):
    """A round fitting: axis up, centered at z."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=r, depth=depth, location=(x, y, z))
    o = bpy.context.active_object
    o.name = name
    return finish(o, mat)


def ring(name, loc, major, minor, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot,
                                     major_segments=20, minor_segments=6)
    o = bpy.context.active_object
    o.name = name
    return finish(o, mat)


def supplies(name, x0, x1, y0, y1, z):
    """What sits on a shelf: boxed dressings, gauze rolls, fluid bags and wrapped kits."""
    out, y, i = [], y0, 0
    colors = (M["white"], M["white"], M["blue"], M["green"], M["orange"], M["red"])
    while y < y1 - 0.07:
        kind, w = rng.choice(("box", "box", "roll", "bag")), rng.uniform(0.07, 0.13)
        w = min(w, y1 - y)
        xa, xb = x0 + rng.uniform(0.0, 0.03), x1 - rng.uniform(0.0, 0.05)
        if kind == "roll":
            for k in range(2):
                out.append(cylinder(f"{name}_Roll{i}_{k}", (xa, y + w / 2, z + 0.045 + k * 0.088),
                                    (xb, y + w / 2, z + 0.045 + k * 0.088), 0.043, M["white"], 12))
        elif kind == "bag":
            out.append(box(f"{name}_Bag{i}", xa + 0.05, xb, y + 0.01, y + w - 0.01, z, z + 0.22, M["jar"], 0.02))
            out.append(box(f"{name}_BagLabel{i}", xa + 0.045, xa + 0.05, y + 0.02, y + w - 0.02, z + 0.07, z + 0.15, M["white"], 0))
        else:
            h, mat = rng.uniform(0.06, 0.2), rng.choice(colors)
            out.append(box(f"{name}_Box{i}", xa, xb, y + 0.005, y + w - 0.005, z, z + h, mat, 0.006))
        y += w + rng.uniform(0.008, 0.02)
        i += 1
    return out


def cabinet(name, side, x_wall, depth, y0, y1, z0, z1, doors, shelves=1):
    """An open carcass against a wall with stocked shelves and sliding clear doors.
    side: +1 for the street wall (doors face -X), -1 for the curb wall."""
    front = x_wall - side * depth

    def xs(a, b):
        return (min(a, b), max(a, b))

    t = 0.022
    out = [box(f"{name}_Back", *xs(x_wall, x_wall - side * t), y0, y1, z0, z1, M["panel"], 0),
           box(f"{name}_Top", *xs(x_wall, front), y0, y1, z1 - t, z1, M["cabinet"], 0.004),
           box(f"{name}_Bottom", *xs(x_wall, front), y0, y1, z0, z0 + t, M["cabinet"], 0.004)]
    edges = [y0 + (y1 - y0) * i / doors for i in range(doors + 1)]
    for i, y in enumerate(edges):
        ya, yb = (y, y + t) if i == 0 else (y - t, y) if i == doors else (y - t / 2, y + t / 2)
        out.append(box(f"{name}_Side{i}", *xs(x_wall, front), ya, yb, z0, z1, M["cabinet"], 0.004))
    heights = [z0 + t + (z1 - z0 - t) * i / (shelves + 1) for i in range(shelves + 1)]
    for k, z in enumerate(heights):
        if k:
            out.append(box(f"{name}_Shelf{k}", *xs(x_wall - side * t, front + side * 0.03), y0 + t, y1 - t, z - 0.012, z, M["cabinet"], 0))
        for i in range(doors):
            out += supplies(f"{name}_{k}_{i}", *xs(front + side * 0.045, x_wall - side * 0.04), edges[i] + 0.025, edges[i + 1] - 0.025, z)
    for i in range(doors):
        ya, yb = edges[i] + 0.015, edges[i + 1] - 0.015
        x = front + side * (0.008 if i % 2 else 0.018)  # neighbors pass each other
        out.append(box(f"{name}_Pane{i}", *xs(x, x + side * 0.004), ya, yb, z0 + 0.03, z1 - 0.03, M["glass"], 0))
        for nm, a, b, c, d in (("T", ya, yb, z1 - 0.05, z1 - 0.025), ("B", ya, yb, z0 + 0.025, z0 + 0.05),
                               ("F", ya, ya + 0.014, z0 + 0.03, z1 - 0.03), ("R", yb - 0.014, yb, z0 + 0.03, z1 - 0.03)):
            out.append(box(f"{name}_Frame{nm}{i}", *xs(x - side * 0.004, x + side * 0.006), a, b, c, d, M["chrome"], 0.002))
        out.append(box(f"{name}_Pull{i}", *xs(x - side * 0.02, x - side * 0.004), ya + 0.03, ya + 0.05,
                       (z0 + z1) / 2 - 0.07, (z0 + z1) / 2 + 0.07, M["seam"], 0.005))
    return out


def belt(name, x, y, z0, z1, along="z"):
    """A lap or shoulder belt with its release buckle."""
    out = [box(f"{name}_Web", x, x + 0.008, y - 0.025, y + 0.025, z0, z1, M["belt"], 0.003)]
    out.append(box(f"{name}_Buckle", x - 0.008, x + 0.012, y - 0.034, y + 0.034, z0 + 0.03, z0 + 0.11, M["red"], 0.008))
    return out


# ---- shell ---------------------------------------------------------------
shell = [
    box("Floor", X0, X1, Y0, Y1, FLOOR - 0.05, FLOOR, M["floor"], 0.0),
    box("Ceiling", X0, X1, Y0, Y1, CEIL, CEIL + 0.05, M["panel"], 0.0),
    box("WallFront", X0, X1, Y0, Y0 + 0.05, FLOOR, CEIL, M["panel"], 0.0),
    box("WallCurb", X0, X0 + 0.05, Y0, Y1, FLOOR, CEIL, M["panel"], 0.0),
    box("WallStreet", X1 - 0.05, X1, Y0, Y1, FLOOR, CEIL, M["panel"], 0.0),
    # Rear wall either side of the door opening.
    box("WallRearCurb", X0, -DOOR_HALF, Y1 - 0.05, Y1, FLOOR, CEIL, M["panel"], 0.0),
    box("WallRearStreet", DOOR_HALF, X1, Y1 - 0.05, Y1, FLOOR, CEIL, M["panel"], 0.0),
]
interior = join("Interior", shell)
# The curb-side entry door's opening, matching the exterior (ambulance_type3.py).
cutter = box("SideCut", X0 - 0.10, X0 + 0.10, -0.65, 0.30, FLOOR, 2.55, M["floor"], 0.0)
mod = interior.modifiers.new("Door", "BOOLEAN")
mod.operation, mod.object, mod.solver = "DIFFERENCE", cutter, "EXACT"
bpy.context.view_layer.objects.active = interior
bpy.ops.object.modifier_apply(modifier=mod.name)
bpy.data.objects.remove(cutter, do_unlink=True)

# Speckled sheet vinyl, coved up the walls, aluminum edge trims and wall panel joints.
trim = []
for i in range(420):
    x, y = rng.uniform(X0 + 0.08, X1 - 0.08), rng.uniform(Y0 + 0.08, Y1 - 0.2)
    r = rng.uniform(0.004, 0.009)
    trim.append(box(f"Fleck_{i}", x - r, x + r, y - r, y + r, FLOOR, FLOOR + 0.0015, M["fleck"], 0))
for nm, x0, x1, y0, y1 in (("Curb", X0 + 0.05, X0 + 0.07, 0.30, Y1 - 0.05), ("Street", X1 - 0.07, X1 - 0.05, Y0 + 0.05, Y1 - 0.05),
                           ("Front", X0 + 0.05, X1 - 0.05, Y0 + 0.05, Y0 + 0.07)):
    trim.append(box(f"Cove_{nm}", x0, x1, y0, y1, FLOOR, FLOOR + 0.10, M["floor"], 0.008))
    trim.append(box(f"CoveTrim_{nm}", x0, x1, y0, y1, FLOOR + 0.10, FLOOR + 0.115, M["chrome"], 0))
    trim.append(box(f"CeilTrim_{nm}", x0, x1, y0, y1, CEIL - 0.025, CEIL, M["chrome"], 0.004))
for y in (0.34, 1.90, 2.62):
    trim.append(box(f"Joint_Street_{y}", X1 - 0.053, X1 - 0.05, y, y + 0.006, FLOOR + 0.12, CEIL - 0.03, M["seam"], 0))
    trim.append(box(f"Joint_Ceil_{y}", X0 + 0.07, X1 - 0.07, y, y + 0.006, CEIL - 0.003, CEIL, M["seam"], 0))
join("Trim", trim)

# ---- squad bench, curb side (-X) ----------------------------------------
# Seat 0.46 m above the floor, the usual bench height, 1.85 m of it: three places with
# their own cushions, back pads, head pads and belts.
bench = [box("BenchBase", -1.13, -0.60, 0.35, 2.20, FLOOR, FLOOR + 0.50, M["cabinet"], 0.015),
         box("BenchLidTrim", -0.601, -0.592, 0.35, 2.20, FLOOR + 0.485, FLOOR + 0.50, M["chrome"], 0),
         box("BenchKick", -0.605, -0.594, 0.36, 2.19, FLOOR + 0.0, FLOOR + 0.08, M["seam"], 0)]
for i, y0 in enumerate((0.35, 0.967, 1.583)):
    y1 = y0 + 0.611
    bench += [box(f"Cushion_{i}", -1.11, -0.57, y0 + 0.006, y1, FLOOR + 0.50, FLOOR + 0.62, M["seat"], 0.04),
              box(f"Pipe_{i}", -0.575, -0.568, y0 + 0.04, y1 - 0.034, FLOOR + 0.555, FLOOR + 0.567, M["piping"], 0),
              box(f"Back_{i}", -1.09, -1.00, y0 + 0.012, y1 - 0.006, FLOOR + 0.66, FLOOR + 1.06, M["seat"], 0.035),
              box(f"Head_{i}", -1.09, -1.02, y0 + 0.14, y1 - 0.14, FLOOR + 1.09, FLOOR + 1.24, M["seat"], 0.03),
              box(f"BenchLatch_{i}", -0.60, -0.588, y0 + 0.27, y0 + 0.34, FLOOR + 0.40, FLOOR + 0.44, M["chrome"], 0.004)]
    bench += [box(f"LapBelt_{i}", -1.00, -0.66, y0 + 0.12, y0 + 0.17, FLOOR + 0.62, FLOOR + 0.628, M["belt"], 0.002),
              box(f"LapBuckle_{i}", -0.80, -0.73, y0 + 0.11, y0 + 0.18, FLOOR + 0.625, FLOOR + 0.648, M["red"], 0.006)]
    bench += belt(f"Shoulder_{i}", -1.00, y0 + 0.46, FLOOR + 0.62, FLOOR + 1.06)
# The end rail that keeps a seated crew member from sliding rearward.
for nm, a, b in (("Top", (-1.05, 2.25, FLOOR + 0.98), (-0.66, 2.25, FLOOR + 0.98)),
                 ("Post", (-0.66, 2.25, FLOOR + 0.50), (-0.66, 2.25, FLOOR + 0.98))):
    bench.append(cylinder(f"EndRail_{nm}", a, b, 0.018, M["chrome"]))
join("Bench", bench)

# Sharps container and a red bag bin at the head of the bench.
waste = [box("Sharps", -1.08, -0.90, 2.34, 2.56, FLOOR + 0.80, FLOOR + 1.06, M["red"], 0.03),
         box("SharpsLid", -1.08, -0.90, 2.34, 2.56, FLOOR + 1.06, FLOOR + 1.11, M["white"], 0.02),
         box("SharpsSlot", -0.93, -0.898, 2.40, 2.50, FLOOR + 1.08, FLOOR + 1.095, M["seam"], 0),
         box("Bin", -1.08, -0.78, 2.66, 2.96, FLOOR, FLOOR + 0.55, M["cabinet"], 0.03),
         box("BinLiner", -1.06, -0.80, 2.68, 2.94, FLOOR + 0.55, FLOOR + 0.59, M["red"], 0.02)]
join("Waste", waste)

# ---- cot mount, street side (+X) ----------------------------------------
# Two floor rails 0.38 m apart put the cot's centerline at x = 0.43, and the
# antler bracket at the head end takes the cot's own head frame.
rails = [
    box("RailCurbSide", 0.19, 0.28, 0.25, 3.30, FLOOR, FLOOR + 0.03, M["counter"], 0.006),
    box("RailStreetSide", 0.57, 0.66, 0.25, 3.30, FLOOR, FLOOR + 0.03, M["counter"], 0.006),
]
join("CotRails", rails)
box("CotHeadBracket", 0.16, 0.70, 0.10, 0.28, FLOOR, FLOOR + 0.20, M["seam"], 0.01)

# ---- attendant seat at the head of the cot, facing the rear --------------
cpr = [
    box("CprSeatBase", 0.24, 0.66, -0.60, -0.24, FLOOR, FLOOR + 0.52, M["cabinet"], 0.03),
    box("CprSeatPan", 0.19, 0.71, -0.67, -0.17, FLOOR + 0.52, FLOOR + 0.64, M["seat"], 0.04),
    box("CprSeatBack", 0.20, 0.70, -0.72, -0.63, FLOOR + 0.68, FLOOR + 1.24, M["seat"], 0.04),
    box("CprSeatHead", 0.31, 0.59, -0.72, -0.63, FLOOR + 1.27, FLOOR + 1.46, M["seat"], 0.035),
]
for x in (0.30, 0.56):
    cpr.append(box(f"CprHarness_{x}", x, x + 0.045, -0.631, -0.622, FLOOR + 0.66, FLOOR + 1.22, M["belt"], 0.002))
cpr.append(box("CprHarnessBuckle", 0.41, 0.49, -0.45, -0.37, FLOOR + 0.64, FLOOR + 0.665, M["red"], 0.008))
join("CprSeat", cpr)

# ---- front wall: walk-through window to the cab, cabinet and glove boxes --
front = [box("PassFrame", -0.32, 0.32, Y0 + 0.05, Y0 + 0.062, 1.70, 2.24, M["chrome"], 0.004),
         box("PassPane", -0.29, 0.29, Y0 + 0.062, Y0 + 0.066, 1.73, 2.21, M["door"], 0),
         box("PassMullion", -0.006, 0.006, Y0 + 0.066, Y0 + 0.072, 1.73, 2.21, M["chrome"], 0)]
for i, (mat, size) in enumerate(((M["blue"], "M"), (M["purple"], "L"), (M["green"], "XL"))):
    x = -1.00 + i * 0.22
    front += [box(f"Glove_{i}", x, x + 0.20, Y0 + 0.05, Y0 + 0.15, 2.36, 2.48, mat, 0.008),
              box(f"GloveHole_{i}", x + 0.05, x + 0.15, Y0 + 0.15, Y0 + 0.152, 2.39, 2.45, M["ink"], 0.0),
              box(f"GloveTip_{i}", x + 0.08, x + 0.12, Y0 + 0.152, Y0 + 0.17, 2.405, 2.45, mat, 0.01),
              lettering(size, ("+y", Y0 + 0.152), -(x + 0.175), 2.375, 0.018, M["white"], out=0.001)]
    front.append(box(f"GloveRack_{i}", x - 0.005, x + 0.205, Y0 + 0.05, Y0 + 0.158, 2.35, 2.36, M["chrome"], 0))
join("FrontWall", front)

# ---- action area over the cot, street side ------------------------------
# The cabinet run is broken by an open bay for the suction unit, the way the
# reference leaves its regulator and jar out where a gloved hand can reach them.
street = cabinet("StreetA", 1, 1.085, 0.29, 0.30, 1.90, 1.85, 2.55, 3)
street += cabinet("StreetB", 1, 1.085, 0.29, 2.25, 2.60, 1.85, 2.55, 1)
street += [box("CabStreetBayBack", 1.06, 1.08, 1.90, 2.25, 1.85, 2.55, M["cabinet"], 0.0),
           box("CabStreetBayTop", 0.80, 1.08, 1.90, 2.25, 2.53, 2.55, M["cabinet"], 0.0),
           box("CabStreetLedge", 0.74, 1.08, 0.30, 2.60, 1.76, 1.85, M["counter"], 0.015),
           box("LedgeLip", 0.74, 0.755, 0.30, 2.60, 1.85, 1.872, M["chrome"], 0.004),
           box("CounterBase", 0.86, 1.08, 0.30, 2.60, FLOOR, 1.14, M["cabinet"], 0.012)]
for i, y in enumerate((0.33, 0.90, 1.47, 2.04)):
    street += [box(f"BaseDrawer_{i}", 0.852, 0.862, y, y + 0.53, FLOOR + 0.04, 1.11, M["panel"], 0.004),
               box(f"BasePull_{i}", 0.835, 0.855, y + 0.17, y + 0.36, 1.04, 1.065, M["chrome"], 0.006)]
join("CabinetsStreet", street)

# ---- the action area, street side: what the attendant reaches for -------
# Reference: a near-black panel between the ledge and the cabinets carrying the
# oxygen outlets, the suction regulator and jar, a gauge and a bank of rockers.
act = [box("ActionPanel", 1.02, 1.08, 0.34, 2.56, 1.14, 1.76, M["door"], 0.006)]
for i, y in enumerate((1.12, 1.40)):
    act.append(box(f"O2Plate_{i}", 1.005, 1.022, y - 0.08, y + 0.08, 1.30, 1.50, M["chrome"], 0.006))
    act.append(cylinder(f"O2Outlet_{i}", (0.98, y, 1.41), (1.02, y, 1.41), 0.042, M["o2"], 20))
    act.append(cylinder(f"O2Port_{i}", (0.975, y, 1.41), (0.982, y, 1.41), 0.016, M["ink"], 12))
    act.append(lettering("O2", ("-x", 1.005), -y, 1.33, 0.028, M["ink"], out=0.002))
act.append(box("SwitchPanel", 1.005, 1.022, 1.74, 2.42, 1.30, 1.62, M["seam"], 0.006))
for i in range(12):
    y = 1.80 + (i % 6) * 0.095
    z = 1.36 if i < 6 else 1.50
    act.append(box(f"Switch_{i}", 0.99, 1.008, y, y + 0.045, z, z + 0.06, M["red"] if i % 3 == 0 else M["panel"], 0.006))
# Radio handset on its hook, with a coiled cord.
act.append(box("RadioBase", 0.975, 1.022, 0.52, 0.66, 1.30, 1.60, M["ink"], 0.01))
act.append(box("Handset", 0.935, 0.975, 0.55, 0.63, 1.38, 1.56, M["seam"], 0.02))
for k in range(9):
    act.append(ring(f"Cord_{k}", (0.97, 0.59 + 0.002 * k, 1.37 - 0.016 * k), 0.018, 0.0045, M["ink"]))
act.append(box("O2Gauge", 1.0, 1.022, 2.46, 2.56, 1.38, 1.52, M["chrome"], 0.01))
act.append(cylinder("GaugeFace", (0.988, 2.51, 1.45), (1.001, 2.51, 1.45), 0.038, M["white"], 20))
act.append(box("GaugeNeedle", 0.985, 0.988, 2.508, 2.512, 1.45, 1.48, M["red"], 0))
join("ActionArea", act)
# The suction jar stands on the ledge within the attendant's reach from the seat.
jar = [disc("SuctionJarBody", 0.93, 2.07, 1.97, 0.075, 0.24, M["jar"]),
       disc("SuctionLid", 0.93, 2.07, 2.10, 0.078, 0.03, M["seam"]),
       box("SuctionRegulator", 0.99, 1.06, 1.93, 2.21, 1.87, 2.02, M["ink"], 0.012),
       cylinder("SuctionDial", (0.975, 2.17, 1.945), (0.992, 2.17, 1.945), 0.035, M["white"], 16)]
for k, (a, b) in enumerate((((0.93, 2.07, 2.115), (0.93, 2.02, 2.20)), ((0.93, 2.02, 2.20), (0.90, 1.93, 2.12)),
                            ((0.90, 1.93, 2.12), (0.84, 1.90, 1.88)))):
    jar.append(cylinder(f"Tube_{k}", a, b, 0.009, M["jar"], 8))
join("SuctionJar", jar)

# ---- overhead cabinets over the bench, curb side ------------------------
join("CabinetsCurb", cabinet("Curb", -1, -1.085, 0.29, 0.35, 2.20, 2.12, 2.64, 3, shelves=0))

# Fire extinguisher by the rear doors, street side.
ext = [cylinder("ExtBody", (0.90, 3.22, FLOOR + 0.08), (0.90, 3.22, FLOOR + 0.50), 0.075, M["red"], 20),
       cylinder("ExtNeck", (0.90, 3.22, FLOOR + 0.50), (0.90, 3.22, FLOOR + 0.56), 0.028, M["chrome"], 12),
       box("ExtHandle", 0.86, 0.95, 3.205, 3.235, FLOOR + 0.55, FLOOR + 0.585, M["ink"], 0.006),
       box("ExtLabel", 0.815, 0.828, 3.18, 3.26, FLOOR + 0.22, FLOOR + 0.38, M["white"], 0),
       box("ExtStrap", 0.815, 1.08, 3.145, 3.30, FLOOR + 0.40, FLOOR + 0.43, M["chrome"], 0)]
join("Extinguisher", ext)

# ---- ceiling: dome lights, air vent, grab rails and fluid hooks ----------
# Round 220 mm dome lights, three a side, the pattern in the reference photo.
ceil = []
n = 0
for x in (-0.55, 0.62):
    for y in (0.45, 1.35, 2.25):
        n += 1
        ceil.append(ring(f"DomeRim_{n}", (x, y, CEIL - 0.008), 0.115, 0.012, M["chrome"]))
        disc(f"Dome_{n}", x, y, CEIL - 0.01, 0.11, 0.02, M["dome"])
ceil.append(box("Vent", -0.28, 0.28, 2.75, 3.10, CEIL - 0.015, CEIL, M["cabinet"], 0.006))
for k in range(7):
    ceil.append(box(f"VentSlot_{k}", -0.24, 0.24, 2.785 + k * 0.045, 2.80 + k * 0.045, CEIL - 0.018, CEIL - 0.015, M["seam"], 0))
# The grab rails are safety yellow and drop to the ceiling on stanchions.
for nm, x in (("Cot", 0.30), ("Bench", -0.42)):
    ceil.append(cylinder(f"GrabRail_{nm}", (x, 0.35, CEIL - 0.095), (x, 3.10, CEIL - 0.095), 0.019, M["yellow"], 16))
    for i, y in enumerate((0.38, 1.72, 3.07)):
        ceil.append(cylinder(f"GrabStanchion_{nm}_{i}", (x, y, CEIL - 0.095), (x, y, CEIL), 0.015, M["chrome"], 10))
for i, y in enumerate((0.95, 1.75)):
    ceil.append(box(f"IvPlate_{i}", 0.48, 0.56, y - 0.04, y + 0.04, CEIL - 0.008, CEIL, M["chrome"], 0.002))
    ceil.append(ring(f"IvHook_{i}", (0.52, y, CEIL - 0.045), 0.028, 0.0055, M["chrome"], (math.pi / 2, 0, 0)))
join("CeilingFittings", ceil)

# Grab handles at the side door and across the rear opening's posts.
grab = []
for nm, x, y in (("Side", X0 + 0.10, 0.36), ("RearL", -DOOR_HALF - 0.08, Y1 - 0.10), ("RearR", DOOR_HALF + 0.08, Y1 - 0.10)):
    grab.append(cylinder(f"Grab_{nm}", (x, y, FLOOR + 0.55), (x, y, FLOOR + 1.35), 0.018, M["yellow"], 12))
    for z in (FLOOR + 0.57, FLOOR + 1.33):
        off = (x - 0.06, y, z) if nm == "Side" else (x, y + 0.06, z)
        grab.append(cylinder(f"GrabFoot_{nm}_{z}", (x, y, z), off, 0.013, M["chrome"], 8))
join("GrabHandles", grab)

# ---- rear door sill and step -------------------------------------------
# The sill plate across the door opening is safety yellow in the reference.
box("SillPlate", -DOOR_HALF, DOOR_HALF, Y1 - 0.18, Y1, FLOOR, FLOOR + 0.012, M["yellow"], 0.0)
box("RearStep_In", -DOOR_HALF, DOOR_HALF, Y1, 3.56, 0.67, 0.72, M["floor"], 0.0)

export(OUT, "ambulance type III interior")
if PREVIEW:
    if INSIDE:
        preview(PREVIEW, "interior", cam_loc=(0.0, 3.30, 2.30), target=(0.0, 0.2, 1.55), lens=18)
    else:
        preview(PREVIEW, "interior")
