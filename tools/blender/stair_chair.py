# Tracked stair chair. Spec: src/assets/equipment/stair_chair.md
#   blender -b -P tools/blender/stair_chair.py -- [--preview out.png]
#   (or: python3 -I tools/blender/stair_chair.py)
# Writes public/models/stair_chair.glb.
#
# Original geometry, our own design. A folding tracked evacuation chair of the kind US EMS
# carries was the reference for shape and motion only; no third-party mesh, texture, brand or
# trade dress. The reference videos live outside the repo and are never shipped.
#
# Blender frame, as the vehicles and the cot: meters, Z up, -Y forward, ground at z = 0. The
# patient sits facing -Y, so the seat back is at +Y, the footrest at -Y, the two rear wheels
# behind the back and the front casters under the footrest. A chair placed in a scene built in
# the same frame faces the way the patient does with no extra turn.
#
# Built OPEN, the way the cot is built at its load height: the game folds it by driving the
# named nodes, so the open state is the one the geometry has to be right in.
#
# Seven nodes the game drives, each with its origin where its own motion starts:
#   ChairFrame      the whole frame; origin on the floor under the rear wheels, which is the
#                   tilt pivot the descent rules rotate the chair about
#   ChairSeat       rotates about the hinge at the seat back to swing down (open) or up (folded)
#   ChairFootrest   rotates about its own hinge at the front of the seat pan
#   ChairTopHandle  translates up the back frame, stowed to extended
#   ChairLiftBar    translates forward (-y) out of the front of the frame
#   ChairTracks     rotates about the hinge at the lower rear of the back frame, stowed flat
#                   against the frame running upward, deployed at TRACK_RAKE_DEG off it
#   ChairStraps     shown only while the patient is strapped in
#
# Two measured figures, both checked by src/scripts/verifyStairChair.mjs against the modules
# that already assume them, not against this file:
#   Track belt length 0.66 m. One tread of this building's stair is hypot(0.19, 0.25) = 0.314 m
#   of diagonal (RISE and RUN, world/walkUpPlan.js), so a belt has to be two of those to bridge
#   two nosings at once, which is what makes a tracked descent a slide rather than a drop at
#   every step. 0.66 leaves 16 mm of margin per end against TRACK_TOL_DEG's own slack.
#   Open width 0.52 m. The clear stair in this building is 0.95 m (STAIR_W), leaving 215 mm a
#   side for the operator's hands and knuckles on a flight.

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, init_materials, join, material, preview, reset_scene  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "stair_chair.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None

# ---- the figures, all from the spec unless noted ---------------------------------------------
HALF_W = 0.26          # open 0.52 m wide
TOP_Z = 0.95           # overall height with the top handle stowed
SEAT_Z = 0.48          # seat top above the floor
SEAT_T = 0.02          # seat pan thickness
BACK_Y = 0.21          # the plane of the back frame
SEAT_FRONT = -0.19     # the front edge of the seat pan
REAR_WHEEL_R = 0.075
CASTER_R = 0.040
TRACK_LEN = 0.66       # two tread diagonals of a 0.19 / 0.25 stair; see the header
TRACK_W = 0.09
TRACK_HINGE_Z = 0.22   # the hinge at the lower rear of the back frame (real tracked chair)
# The hinge sits low so the back frame stands about 17 degrees from vertical on a 37 degree
# flight (docs/design/animation_reference/stair_carry.md); the rails run up the frame from it.
UPRIGHT_X = 0.24       # the back frame uprights, inside the 0.52 m width

reset_scene()
init_materials()
M = {
    "frame": material("Chair_Frame", "#2B2E33"),
    "fabric": material("Chair_Fabric", "#1F3A5F"),
    "belt": material("Chair_Belt", "#17181A"),
    "tread": material("Chair_Tread", "#3A3C40"),
    "wheel": material("Chair_Wheel", "#1C1D1F"),
    "strap": material("Chair_Strap", "#3A3E45"),
    "buckle": material("Chair_Buckle", "#C8CCD1"),
    "pedal": material("Chair_Pedal", "#C8312B"),
}


def origin_at(obj, x, y, z):
    """Put the object's origin at a point, so the game can move it from there."""
    bpy.context.scene.cursor.location = (x, y, z)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return obj


def disc(name, x, y, z, r, width, mat):
    """A wheel or caster, lying in the x plane."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=r, depth=width,
                                        rotation=(0, math.pi / 2, 0), location=(x, y, z))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


# ---- the frame: back uprights, seat rails, front legs, wheels, pedal -------------------------
frame = []
for side, x in (("L", -UPRIGHT_X), ("R", UPRIGHT_X)):
    # Back upright, from above the wheel axle to the top of the frame.
    frame.append(box(f"Upright_{side}", x - 0.018, x + 0.018, BACK_Y - 0.018, BACK_Y + 0.018,
                     REAR_WHEEL_R, TOP_Z, M["frame"], 0.008))
    # Seat rail, from the back frame forward under the seat pan.
    frame.append(box(f"SeatRail_{side}", x - 0.016, x + 0.016, SEAT_FRONT, BACK_Y,
                     SEAT_Z - SEAT_T - 0.03, SEAT_Z - SEAT_T, M["frame"], 0.006))
    # Front leg down to the caster.
    frame.append(box(f"FrontLeg_{side}", x - 0.040, x - 0.040 + 0.030, SEAT_FRONT + 0.01, SEAT_FRONT + 0.04,
                     CASTER_R, SEAT_Z - SEAT_T - 0.03, M["frame"], 0.006))
    # Diagonal brace, back frame to front leg, as a flat plate.
    frame.append(box(f"Brace_{side}", x - 0.012, x + 0.012, SEAT_FRONT + 0.04, BACK_Y - 0.02,
                     0.20, 0.23, M["frame"], 0.006))
# Cross members: one under the seat at the back, one low across the front legs.
frame.append(box("CrossBack", -UPRIGHT_X, UPRIGHT_X, BACK_Y - 0.016, BACK_Y + 0.016,
                 SEAT_Z - SEAT_T - 0.03, SEAT_Z - SEAT_T, M["frame"], 0.006))
frame.append(box("CrossFront", -UPRIGHT_X + 0.02, UPRIGHT_X - 0.02, SEAT_FRONT + 0.01, SEAT_FRONT + 0.04,
                 0.16, 0.19, M["frame"], 0.006))
# The catch on the side frame that holds it open, and the red release pedal at the back.
frame.append(box("FrameCatch", UPRIGHT_X + 0.004, UPRIGHT_X + 0.026, 0.02, 0.07, 0.30, 0.34, M["frame"], 0.004))
frame.append(box("ReleasePedal", -0.10, 0.10, BACK_Y + 0.018, BACK_Y + 0.075, 0.13, 0.155, M["pedal"], 0.006))
# The back rest fabric, stretched between the uprights.
frame.append(box("BackRest", -UPRIGHT_X + 0.012, UPRIGHT_X - 0.012, BACK_Y - 0.012, BACK_Y + 0.004,
                 SEAT_Z + 0.02, TOP_Z - 0.10, M["fabric"], 0.004))
for side, x in (("L", -0.25), ("R", 0.25)):
    frame.append(disc(f"RearWheel_{side}", x, BACK_Y + 0.045, REAR_WHEEL_R, REAR_WHEEL_R, 0.034, M["wheel"]))
for side, x in (("L", -0.21), ("R", 0.21)):
    frame.append(disc(f"Caster_{side}", x, SEAT_FRONT + 0.025, CASTER_R, CASTER_R, 0.026, M["wheel"]))
# Origin on the floor between the rear wheels: the line the descent rules tilt the chair about.
origin_at(join("ChairFrame", frame), 0, BACK_Y + 0.045, 0)

# ---- the seat pan, hinged at the back ---------------------------------------------------------
seat = [box("SeatPan", -UPRIGHT_X + 0.012, UPRIGHT_X - 0.012, SEAT_FRONT, BACK_Y - 0.02,
            SEAT_Z - SEAT_T, SEAT_Z, M["fabric"], 0.006)]
origin_at(join("ChairSeat", seat), 0, BACK_Y - 0.02, SEAT_Z - SEAT_T)

# ---- the footrest, hinged at the front of the seat rails ---------------------------------------
foot = [box("FootPlate", -0.185, 0.185, SEAT_FRONT - 0.15, SEAT_FRONT, 0.105, 0.125, M["frame"], 0.006),
        box("FootLip", -0.185, 0.185, SEAT_FRONT - 0.16, SEAT_FRONT - 0.15, 0.105, 0.165, M["frame"], 0.004)]
origin_at(join("ChairFootrest", foot), 0, SEAT_FRONT, 0.115)

# ---- the top handle, stowed; it slides up the back frame ----------------------------------------
handle = [box("HandleBar", -UPRIGHT_X - 0.01, UPRIGHT_X + 0.01, BACK_Y - 0.014, BACK_Y + 0.030,
              TOP_Z - 0.035, TOP_Z, M["frame"], 0.012)]
for side, x in (("L", -UPRIGHT_X), ("R", UPRIGHT_X)):
    handle.append(box(f"HandleStem_{side}", x - 0.012, x + 0.012, BACK_Y - 0.012, BACK_Y + 0.012,
                      TOP_Z - 0.18, TOP_Z - 0.035, M["frame"], 0.006))
origin_at(join("ChairTopHandle", handle), 0, BACK_Y, TOP_Z - 0.035)

# ---- the foot lift bar, in; it pulls forward out of the frame ------------------------------------
lift = [box("LiftBarCross", -0.22, 0.22, SEAT_FRONT - 0.07, SEAT_FRONT - 0.04, 0.285, 0.315, M["frame"], 0.012)]
for side, x in (("L", -0.21), ("R", 0.21)):
    lift.append(box(f"LiftStem_{side}", x - 0.011, x + 0.011, SEAT_FRONT - 0.04, SEAT_FRONT + 0.05,
                    0.288, 0.312, M["frame"], 0.005))
origin_at(join("ChairLiftBar", lift), 0, SEAT_FRONT - 0.04, 0.30)

# ---- the belt tracks, stowed flat against the back frame ------------------------------------------
# Each belt runs up the back frame from the lower rear hinge, so swinging the pair out about that
# hinge lays them along the nosings. Built stowed, which is how the chair arrives.
tracks = []
for side, x in (("L", -0.20), ("R", 0.20)):
    tracks.append(box(f"Belt_{side}", x - TRACK_W / 2, x + TRACK_W / 2, BACK_Y + 0.020, BACK_Y + 0.044,
                      TRACK_HINGE_Z, TRACK_HINGE_Z + TRACK_LEN, M["belt"], 0.004))
    # A lighter tread edge each side of the belt, so the direction of travel reads at a glance.
    for edge, ex in ((0, x - TRACK_W / 2), (1, x + TRACK_W / 2 - 0.008)):
        tracks.append(box(f"Tread_{side}{edge}", ex, ex + 0.008, BACK_Y + 0.044, BACK_Y + 0.050,
                          TRACK_HINGE_Z, TRACK_HINGE_Z + TRACK_LEN, M["tread"], 0.002))
origin_at(join("ChairTracks", tracks), 0, BACK_Y + 0.030, TRACK_HINGE_Z)

# ---- the straps: two chest straps that cross, one leg strap ----------------------------------------
straps = []
for side, sx in (("L", -1), ("R", 1)):
    # From the shoulder down across the chest to the opposite hip, as a flat band.
    straps.append(box(f"ChestStrap_{side}", -0.015 + sx * 0.08, 0.015 + sx * 0.08,
                      BACK_Y - 0.030, BACK_Y - 0.014, SEAT_Z + 0.08, TOP_Z - 0.14, M["strap"], 0.0))
straps.append(box("ChestBuckle", -0.035, 0.035, BACK_Y - 0.036, BACK_Y - 0.014,
                  SEAT_Z + 0.22, SEAT_Z + 0.27, M["buckle"], 0.004))
straps.append(box("LegStrap", -0.20, 0.20, SEAT_FRONT + 0.02, SEAT_FRONT + 0.05,
                  SEAT_Z + 0.002, SEAT_Z + 0.016, M["strap"], 0.0))
origin_at(join("ChairStraps", straps), 0, 0, SEAT_Z)

export(OUT, "stair_chair")
if PREVIEW:
    preview(PREVIEW, "stair_chair", cam_loc=(-1.5, -1.7, 1.1), target=(0, 0, 0.45), lens=40)
