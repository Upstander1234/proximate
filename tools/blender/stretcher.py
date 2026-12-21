# Wheeled ambulance cot. Spec: src/assets/equipment/stretcher.md
#   blender -b -P tools/blender/stretcher.py -- [--preview out.png]
# Writes public/models/stretcher.glb.
#
# Blender frame, as the vehicles: meters, Z up, -Y forward. The cot's head end is
# at -Y, so it loads head first into a module built in the same frame with no extra
# turn. Built at the load height (deck top 0.83 m), the height the cot has to reach
# before it goes in (HEIGHTS and FLOOR_H in src/sim3d/equipment/stretcher.js).
#
# Four nodes the game drives, each with its origin where its motion starts:
#   CotDeck    translates in y for the height setting
#   CotLegs    scales in y from the ground for the same setting
#   CotRailL / CotRailR  rotate about their own hinge to fold down
#   CotStraps  shown only while the patient is strapped in

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, init_materials, join, material, preview, reset_scene  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "stretcher.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None

# Deck top at the load height; a US cot is about 2.0 m long over 0.58 m of track.
H = 0.83
HALF_W, HALF_L = 0.29, 0.95

scene = reset_scene()
init_materials()
M = {
    # Reference photographs of a US power cot: a safety-yellow frame and
    # undercarriage, black painted deck and rails, a black vinyl mattress, black
    # webbing on the restraints and red release handles.
    "frame": material("Cot_Frame", "#F2C300"),
    "deck": material("Cot_Deck", "#24262A"),
    "pad": material("Cot_Pad", "#17191C"),
    "strap": material("Cot_Strap", "#3A3E45"),
    "handle": material("Cot_Handle", "#C8312B"),
    "caster": material("Cot_Caster", "#1C1D1F"),
}


def origin_at(obj, x, y, z):
    """Put the object's origin at a point, so the game can move it from there."""
    bpy.context.scene.cursor.location = (x, y, z)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = (0, 0, 0)
    return obj


def caster(name, x, y):
    # 110 mm casters, the usual size on a cot; the axle runs across the cot.
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.055, depth=0.045,
                                        location=(x, y, 0.055), rotation=(0, math.radians(90), 0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(M["caster"])
    return o


# ---- deck: side rails, cross members, the deck panel and the mattress ----
deck = [
    box("DeckRailL", -HALF_W, -HALF_W + 0.04, -HALF_L, HALF_L, H - 0.06, H - 0.02, M["frame"], 0.01),
    box("DeckRailR", HALF_W - 0.04, HALF_W, -HALF_L, HALF_L, H - 0.06, H - 0.02, M["frame"], 0.01),
]
for i, y in enumerate((-0.80, 0.0, 0.80)):
    deck.append(box(f"DeckCross_{i}", -HALF_W, HALF_W, y - 0.025, y + 0.025, H - 0.06, H - 0.03, M["frame"], 0.0))
deck.append(box("DeckPanel", -0.27, 0.27, -HALF_L, 0.90, H - 0.03, H, M["deck"], 0.005))
# Mattress: a 70 mm vinyl pad, head end a little thicker where the backrest sits.
deck.append(box("Mattress", -0.27, 0.27, -0.93, 0.88, H, H + 0.07, M["pad"], 0.02))
# Push bar at the foot end and the load bar at the head end.
deck.append(box("PushBar", -HALF_W, HALF_W, HALF_L - 0.02, HALF_L + 0.06, H - 0.02, H + 0.02, M["frame"], 0.01))
deck.append(box("LoadBar", -HALF_W, HALF_W, -HALF_L - 0.06, -HALF_L + 0.02, H - 0.06, H - 0.01, M["frame"], 0.01))
# Red release handles, one each end, where the reference has them.
deck.append(box("HandleHead", -0.10, 0.10, -HALF_L - 0.10, -HALF_L - 0.06, H - 0.06, H - 0.01, M["handle"], 0.01))
deck.append(box("HandleFoot", -0.10, 0.10, HALF_L + 0.06, HALF_L + 0.10, H - 0.02, H + 0.02, M["handle"], 0.01))
origin_at(join("CotDeck", deck), 0, 0, 0)

# ---- undercarriage: four legs from the casters up to the deck ------------
legs = []
for i, (x, y) in enumerate(((-0.22, -0.72), (0.22, -0.72), (-0.22, 0.72), (0.22, 0.72))):
    legs.append(box(f"Leg_{i}", x - 0.025, x + 0.025, y - 0.025, y + 0.025, 0.10, H - 0.05, M["frame"], 0.008))
    legs.append(caster(f"Caster_{i}", x, y))
for i, x in enumerate((-0.22, 0.22)):
    legs.append(box(f"LegBrace_{i}", x - 0.02, x + 0.02, -0.72, 0.72, 0.30, 0.34, M["frame"], 0.006))
# Origin on the ground: the game scales this node in y to change the height, and a
# scale about the ground keeps the casters on it.
origin_at(join("CotLegs", legs), 0, 0, 0)

# ---- side rails, up; they fold down about their own hinge ----------------
for side, x in (("L", -HALF_W), ("R", HALF_W)):
    sign = 1 if x > 0 else -1
    rail = [box(f"RailTop_{side}", x - 0.02, x + 0.02, -0.60, 0.60, H + 0.32, H + 0.36, M["deck"], 0.01)]
    for i, y in enumerate((-0.58, 0.58)):
        rail.append(box(f"RailPost_{side}{i}", x - 0.018, x + 0.018, y - 0.018, y + 0.018, H + 0.02, H + 0.36, M["deck"], 0.008))
    rail.append(box(f"RailMid_{side}", x - 0.015, x + 0.015, -0.58, 0.58, H + 0.16, H + 0.19, M["deck"], 0.008))
    # Hinge at the deck edge: rotating about this line swings the rail down the side.
    origin_at(join(f"CotRail{side}", rail), x + sign * 0.01, 0, H)

# ---- restraint straps over the mattress ---------------------------------
straps = []
for i, y in enumerate((-0.55, -0.05, 0.50)):
    straps.append(box(f"Strap_{i}", -0.30, 0.30, y - 0.028, y + 0.028, H + 0.065, H + 0.08, M["strap"], 0.0))
straps.append(box("StrapShoulderL", -0.20, -0.14, -0.88, -0.55, H + 0.065, H + 0.08, M["strap"], 0.0))
straps.append(box("StrapShoulderR", 0.14, 0.20, -0.88, -0.55, H + 0.065, H + 0.08, M["strap"], 0.0))
origin_at(join("CotStraps", straps), 0, 0, 0)

export(OUT, "stretcher")
if PREVIEW:
    preview(PREVIEW, "stretcher", cam_loc=(-2.6, -2.9, 1.9), target=(0, 0, 0.75), lens=40)
