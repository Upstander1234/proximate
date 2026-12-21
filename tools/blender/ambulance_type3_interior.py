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

import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, init_materials, join, material, preview, reset_scene  # noqa: E402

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
M = {
    "panel": material("Int_Panel", "#E8E6DF"),
    "floor": material("Int_Floor", "#3C423F"),
    "seat": material("Int_Upholstery", "#27313D"),
    "cabinet": material("Int_Cabinet", "#CDD2D4"),
    "seam": material("Int_Seam", "#2B2F33"),
    "counter": material("Int_Counter", "#9BA2A6"),
    "dome": material("Int_Dome", "#FFFDF4", emit=1.0),
    # Reference photographs of a Type II module: the ceiling grab rail and the
    # rear door sill plate are safety yellow, the cabinet door faces and the
    # switch panel are near black, and the suction jar is clear blue.
    "yellow": material("Int_Yellow", "#F2C300"),
    "door": material("Int_CabinetDoor", "#2A2C30"),
    "o2": material("Int_O2", "#1F7A45"),
    "jar": material("Int_Jar", "#8FB8D8"),
    "red": material("Int_Switch", "#B5312B"),
}


def disc(name, x, y, z, r, depth, mat):
    """A round fitting on the ceiling or a wall panel: axis up, face at z."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=r, depth=depth, location=(x, y, z))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


def upright(name, x, y, z, r, depth, mat):
    """A round fitting standing on a shelf: axis up, centered at z."""
    return disc(name, x, y, z, r, depth, mat)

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

# ---- squad bench, curb side (-X) ----------------------------------------
# Seat 0.46 m above the floor, the usual bench height, 1.85 m of it.
bench = [
    box("BenchBase", -1.13, -0.58, 0.35, 2.20, FLOOR, FLOOR + 0.56, M["panel"], 0.01),
    box("BenchCushion", -1.13, -0.58, 0.35, 2.20, FLOOR + 0.56, FLOOR + 0.62, M["seat"], 0.02),
    box("BenchBack", -1.08, -1.04, 0.35, 2.20, FLOOR + 0.62, FLOOR + 1.09, M["seat"], 0.02),
]
join("Bench", bench)

# ---- cot mount, street side (+X) ----------------------------------------
# Two floor rails 0.38 m apart put the cot's centerline at x = 0.43, and the
# antler bracket at the head end takes the cot's own head frame.
rails = [
    box("RailCurbSide", 0.19, 0.28, 0.25, 3.30, FLOOR, FLOOR + 0.03, M["seam"], 0.0),
    box("RailStreetSide", 0.57, 0.66, 0.25, 3.30, FLOOR, FLOOR + 0.03, M["seam"], 0.0),
]
join("CotRails", rails)
box("CotHeadBracket", 0.16, 0.70, 0.10, 0.28, FLOOR, FLOOR + 0.20, M["seam"], 0.01)

# ---- CPR seat at the head of the cot, facing the rear --------------------
cpr = [
    box("CprSeatPan", 0.15, 0.75, -0.67, -0.17, FLOOR + 0.58, FLOOR + 0.64, M["seat"], 0.02),
    box("CprSeatBase", 0.15, 0.75, -0.67, -0.17, FLOOR, FLOOR + 0.58, M["panel"], 0.01),
    box("CprSeatBack", 0.15, 0.75, -0.72, -0.64, FLOOR + 0.64, FLOOR + 1.24, M["seat"], 0.02),
]
join("CprSeat", cpr)

# ---- action area over the cot, street side ------------------------------
# The cabinet run is broken by an open bay for the suction unit, the way the
# reference leaves its regulator and jar out where a gloved hand can reach them.
street = [box("CabStreetBody", 0.82, 1.13, 0.30, 1.90, 1.85, 2.55, M["cabinet"], 0.01),
          box("CabStreetBodyRear", 0.82, 1.13, 2.25, 2.60, 1.85, 2.55, M["cabinet"], 0.01),
          box("CabStreetBayBack", 1.08, 1.13, 1.90, 2.25, 1.85, 2.55, M["cabinet"], 0.0),
          box("CabStreetBayTop", 0.82, 1.13, 1.90, 2.25, 2.50, 2.55, M["cabinet"], 0.0),
          box("CabStreetLedge", 0.78, 1.13, 0.30, 2.60, 1.72, 1.85, M["counter"], 0.01)]
# Three doors, each a dark inset face with a latch at its lower outboard corner.
for i, (y0, y1) in enumerate(((0.33, 0.86), (0.90, 1.43), (1.47, 1.86), (2.29, 2.56))):
    street.append(box(f"CabStreetDoor_{i}", 0.795, 0.82, y0, y1, 1.89, 2.51, M["door"], 0.004))
    street.append(box(f"CabStreetLatch_{i}", 0.785, 0.80, y1 - 0.13, y1 - 0.05, 2.38, 2.46, M["seam"], 0.004))
join("CabinetsStreet", street)

# ---- the action area, street side: what the attendant reaches for -------
# Reference: a near-black panel between the ledge and the cabinets carrying the
# oxygen outlets, the suction regulator and jar, a gauge and a bank of rockers.
act = [box("ActionPanel", 0.80, 0.825, 0.95, 2.55, 1.18, 1.72, M["door"], 0.004)]
for i, y in enumerate((1.12, 1.40)):
    act.append(box(f"O2Outlet_{i}", 0.775, 0.805, y - 0.08, y + 0.08, 1.30, 1.46, M["o2"], 0.006))
act.append(box("SwitchPanel", 0.775, 0.805, 1.74, 2.42, 1.32, 1.58, M["seam"], 0.006))
for i in range(12):
    y = 1.80 + (i % 6) * 0.09
    z = 1.36 if i < 6 else 1.46
    act.append(box(f"Switch_{i}", 0.770, 0.779, y, y + 0.03, z, z + 0.022, M["red"] if i % 3 == 0 else M["panel"], 0.002))
join("ActionArea", act)
# The suction jar stands on the ledge within the attendant's reach from the seat.
upright("SuctionJar", 0.96, 2.07, 1.97, 0.075, 0.24, M["jar"])
upright("SuctionLid", 0.96, 2.07, 2.10, 0.078, 0.03, M["seam"])
box("O2Gauge", 0.770, 0.790, 2.46, 2.56, 1.40, 1.50, M["counter"], 0.01)

# ---- overhead cabinets over the bench, curb side ------------------------
curb = [box("CabCurbBody", -1.13, -0.82, 0.35, 2.20, 2.15, 2.62, M["cabinet"], 0.01)]
for i, (y0, y1) in enumerate(((0.39, 0.95), (0.99, 1.55), (1.59, 2.16))):
    curb.append(box(f"CabCurbDoor_{i}", -0.82, -0.795, y0, y1, 2.19, 2.58, M["door"], 0.004))
    curb.append(box(f"CabCurbLatch_{i}", -0.80, -0.785, y0 + 0.05, y0 + 0.13, 2.46, 2.54, M["seam"], 0.004))
join("CabinetsCurb", curb)

# ---- dome lights and the grab rail over the cot -------------------------
# Round 220 mm dome lights, three a side, the pattern in the reference photo.
n = 0
for x in (-0.45, 0.45):
    for y in (0.45, 1.35, 2.25):
        n += 1
        disc(f"Dome_{n}", x, y, CEIL - 0.01, 0.11, 0.02, M["dome"])
# The grab rail is safety yellow and drops to the ceiling on two stanchions.
box("GrabRail", 0.405, 0.455, 0.40, 3.10, CEIL - 0.12, CEIL - 0.07, M["yellow"], 0.01)
for i, y in enumerate((0.45, 3.05)):
    box(f"GrabRailStanchion_{i}", 0.405, 0.455, y - 0.025, y + 0.025, CEIL - 0.07, CEIL, M["yellow"], 0.005)

# ---- rear door sill and step -------------------------------------------
# The sill plate across the door opening is safety yellow in the reference.
box("SillPlate", -DOOR_HALF, DOOR_HALF, Y1 - 0.18, Y1, FLOOR, FLOOR + 0.012, M["yellow"], 0.0)
box("RearStep_In", -DOOR_HALF, DOOR_HALF, Y1, 3.60, 0.67, 0.72, M["floor"], 0.0)

export(OUT, "ambulance type III interior")
if PREVIEW:
    if INSIDE:
        preview(PREVIEW, "interior", cam_loc=(0.0, 3.30, 2.30), target=(0.0, 0.2, 1.55), lens=18)
    else:
        preview(PREVIEW, "interior")
