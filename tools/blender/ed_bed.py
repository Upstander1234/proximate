# Hospital emergency-department stretcher. Spec: src/assets/equipment/ed_bed.md
#   blender -b -P tools/blender/ed_bed.py -- [--preview out.png]
# Writes public/models/ed_bed.glb.
#
# Same frame as stretcher.py: meters, Z up, head end at -Y. Built with the mattress top at the
# height a bay that was expecting us leaves it (BED_READY_H in src/sim3d/call/edBay.js).
#
# Nodes the game drives, each with its origin where its motion starts:
#   BedDeck  translates in y for the height     BedBase  scales in y from the ground
#   BedRailL / BedRailR  rotate about their own hinge to fold down

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, init_materials, join, material, preview, reset_scene  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "ed_bed.glb")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None

H = 0.66                      # mattress top, BED_READY_H
HALF_W, HALF_L = 0.38, 1.02   # 0.76 m of mattress, 2.05 m over the ends

scene = reset_scene()
init_materials()
M = {
    "frame": material("Bed_Frame", "#B9BEC4"),
    "shroud": material("Bed_Shroud", "#4A5058"),
    "pad": material("Bed_Pad", "#8FB4C9"),
    "rail": material("Bed_Rail", "#9AA0A7"),
    "caster": material("Bed_Caster", "#1C1D1F"),
    "pedal": material("Bed_Pedal", "#C8312B"),
}


def origin_at(obj, x, y, z):
    bpy.context.scene.cursor.location = (x, y, z)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    bpy.context.scene.cursor.location = (0, 0, 0)
    return obj


def caster(name, x, y):
    # 125 mm hospital caster, axle across the bed.
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0625, depth=0.05,
                                        location=(x, y, 0.0625), rotation=(0, math.radians(90), 0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(M["caster"])
    return o


# ---- deck: frame, the mattress platform, head and foot boards -------------
deck = [
    box("DeckRailL", -HALF_W, -HALF_W + 0.05, -HALF_L, HALF_L, H - 0.12, H - 0.06, M["frame"], 0.01),
    box("DeckRailR", HALF_W - 0.05, HALF_W, -HALF_L, HALF_L, H - 0.12, H - 0.06, M["frame"], 0.01),
    box("DeckPanel", -HALF_W + 0.03, HALF_W - 0.03, -HALF_L + 0.02, HALF_L - 0.02, H - 0.08, H - 0.07 + 0.0, M["frame"], 0.004),
    # a 10 cm vinyl mattress, a little shorter than the deck so the boards stand proud of it
    box("Mattress", -HALF_W + 0.02, HALF_W - 0.02, -HALF_L + 0.08, HALF_L - 0.08, H - 0.10, H, M["pad"], 0.035),
    box("HeadBoard", -HALF_W + 0.04, HALF_W - 0.04, -HALF_L, -HALF_L + 0.05, H - 0.10, H + 0.22, M["shroud"], 0.02),
    box("FootBoard", -HALF_W + 0.04, HALF_W - 0.04, HALF_L - 0.05, HALF_L, H - 0.10, H + 0.16, M["shroud"], 0.02),
]
# push handles at the foot end
for x in (-0.30, 0.30):
    deck.append(box(f"Handle_{x:+.2f}", x - 0.015, x + 0.015, HALF_L, HALF_L + 0.12, H + 0.10, H + 0.13, M["rail"], 0.01))
origin_at(join("BedDeck", deck), 0, 0, 0)

# ---- base: a shroud over the lift column, a cross frame, four casters ------
base = [box("Column", -0.17, 0.17, -0.55, 0.55, 0.14, H - 0.12, M["shroud"], 0.03),
        box("BaseFrame", -0.30, 0.30, -0.78, 0.78, 0.10, 0.17, M["frame"], 0.02)]
for i, (x, y) in enumerate(((-0.30, -0.78), (0.30, -0.78), (-0.30, 0.78), (0.30, 0.78))):
    base.append(caster(f"Caster_{i}", x, y))
for i, y in enumerate((-0.45, 0.45)):
    base.append(box(f"Pedal_{i}", -0.12, 0.12, y - 0.03, y + 0.03, 0.10, 0.14, M["pedal"], 0.008))
origin_at(join("BedBase", base), 0, 0, 0)

# ---- side rails: up, a hinged top bar on two posts; fold down about the deck edge ----
for side, x in (("L", -HALF_W - 0.02), ("R", HALF_W + 0.02)):
    sign = 1 if x > 0 else -1
    rail = [box(f"RailTop_{side}", x - 0.02, x + 0.02, -0.55, 0.55, H + 0.30, H + 0.34, M["rail"], 0.012),
            box(f"RailMid_{side}", x - 0.015, x + 0.015, -0.55, 0.55, H + 0.16, H + 0.19, M["rail"], 0.01)]
    for i, y in enumerate((-0.53, 0.53)):
        rail.append(box(f"RailPost_{side}{i}", x - 0.018, x + 0.018, y - 0.018, y + 0.018, H - 0.08, H + 0.34, M["rail"], 0.008))
    origin_at(join(f"BedRail{side}", rail), x + sign * 0.01, 0, H - 0.04)

export(OUT, "ed_bed")
if PREVIEW:
    preview(PREVIEW, "ed_bed", cam_loc=(-2.8, -3.0, 1.9), target=(0, 0, 0.6), lens=40)
