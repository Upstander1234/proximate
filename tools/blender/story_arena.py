# Zero-To-Hero story scene: the arena concourse first-aid post (2D screen public/assets/backgrounds/life/arena.jpg).
#   blender -b -P tools/blender/story_arena.py -- [--preview out.png]
# Writes public/models/story/arena.glb. Real dimensions: concourse 14 x 12 x 5 m, double doors 1.8 x 2.2 m, first-aid signs 1.8 x 1.4 m,
# folding cot 2.0 x 0.6 m with a 0.8 m deck, supply bins 0.6 x 0.4 x 0.4 m, stage opening 6 x 3.5 m with the stage 1.2 m up.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, shell, tube  # noqa: E402

reset_scene()
W, D, H = 14.0, 12.0, 5.0
m = mats({"floor": "#E6DACB", "wall": "#CDBFA9", "ceil": "#B9AEA0", "wood": "#8A5E3C", "door": "#8A5E3C", "glass": "#EAD9C8", "sign": "#F4F2EC", "cross": "#D9382E",
          "cot": "#3A4F8A", "metal": "#B9BEC2", "tire": "#222326", "bin0": "#E9B9C7", "bin1": "#7FB1D1", "table": "#C9B79B", "curtain": "#6B2A3A", "stage": "#3A2F2A",
          "dark": "#26292B", "exit": "#4FBF7A", "win": "#3A4558"})
parts = shell(W, D, H, m)
parts.append(box("WallLeft", -W / 2 - 0.12, -W / 2, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
# back wall: wood wainscot, clerestory windows at 3.5 to 4.5 m, double doors at the left, stage opening at the right
parts.append(box("Wainscot", -W / 2, W / 2, D - 0.05, D, 0, 1.2, m["wood"], 0))
for i in range(5):
    x0 = -6.5 + i * 2.6
    parts.append(box(f"Clerestory{i}", x0, x0 + 2.2, D - 0.04, D, 3.5, 4.5, m["win"], 0))
parts.append(box("DoorFrame", -5.52, -3.48, D - 0.1, D, 0, 2.4, m["door"], 0))
parts.append(box("DoorGlass", -5.4, -3.6, D - 0.05, D - 0.02, 0, 2.2, m["glass"], 0))
parts.append(box("DoorLeaf", -4.53, -4.47, D - 0.1, D - 0.05, 0, 2.2, m["door"], 0))
parts.append(box("ExitSign", -4.8, -4.2, D - 0.08, D, 2.6, 2.85, m["exit"], 0.01))
# stage opening, the stage 1.2 m up behind it with a curtain and spots
parts.append(box("StageDeck", 2.0, 7.0, D - 3.0, D - 0.1, 0, 1.2, m["stage"], 0))
parts.append(box("StageCurtain", 2.0, 7.0, D - 0.12, D - 0.08, 1.2, 3.5, m["curtain"], 0))
parts.append(box("StageFloorGlow", 2.0, 7.0, D - 3.0, D - 0.1, 1.2, 1.21, m["curtain"], 0))
parts.append(box("OpeningLintel", 1.9, 7.1, D - 0.2, D, 3.5, 5.0, m["wall"], 0))
parts.append(box("OpeningSideL", 1.8, 2.0, D - 0.2, D, 0, 3.5, m["wall"], 0))
parts.append(box("Banner", 2.0, 7.0, D - 0.25, D - 0.2, 3.6, 4.5, m["sign"], 0))
parts.append(box("Truss", 2.2, 6.8, D - 1.5, D - 1.35, 3.3, 3.45, m["dark"], 0))
# first-aid post: two white signs with red crosses on stands, a folding cot, a counter, a table with bins
def sign(tag, x, y, w=1.8):
    return [box(f"{tag}Board", x - w / 2, x + w / 2, y - 0.02, y + 0.02, 1.4, 2.8, m["sign"], 0.01),
            box(f"{tag}CrossV", x - 0.12, x + 0.12, y - 0.03, y + 0.03, 1.7, 2.5, m["cross"], 0),
            box(f"{tag}CrossH", x - 0.4, x + 0.4, y - 0.03, y + 0.03, 1.98, 2.22, m["cross"], 0)]
parts += sign("SignA", -1.0, D - 0.3)
parts += sign("SignB", 3.6, D - 2.5)
parts.append(box("FoldTable", -2.0, -0.2, D - 1.2, D - 0.5, 0.72, 0.75, m["table"], 0.005))
for i, (x, y) in enumerate(((-1.95, D - 1.15), (-0.25, D - 1.15), (-1.95, D - 0.55), (-0.25, D - 0.55))):
    parts.append(cyl(f"TableLeg{i}", x, y, 0, 0.72, 0.015, m["metal"], 6))
parts.append(box("BinA", -2.0, -1.4, D - 1.15, D - 0.75, 0.75, 1.15, m["bin0"], 0.01))
parts.append(box("BinB", -2.0, -1.4, D - 1.15, D - 0.75, 0.0, 0.4, m["bin1"], 0.01))
parts.append(box("BinC", -1.35, -0.75, D - 1.15, D - 0.75, 0.0, 0.4, m["bin0"], 0.01))
parts.append(box("Counter", 2.8, 5.0, D - 2.9, D - 2.2, 0, 0.95, m["table"], 0.01))
cx, cy = 0.7, D - 3.0
parts.append(box("CotDeck", cx - 0.3, cx + 0.3, cy - 1.0, cy + 1.0, 0.78, 0.86, m["cot"], 0.03))
for i, (dx, dy) in enumerate(((-0.25, -0.9), (0.25, -0.9), (-0.25, 0.9), (0.25, 0.9))):
    parts.append(cyl(f"CotCaster{i}", cx + dx, cy + dy, 0, 0.08, 0.04, m["tire"], 8))
parts.append(tube("CotXA", (cx - 0.25, cy - 0.7, 0.08), (cx + 0.25, cy + 0.7, 0.78), 0.015, m["metal"]))
parts.append(tube("CotXB", (cx + 0.25, cy - 0.7, 0.08), (cx - 0.25, cy + 0.7, 0.78), 0.015, m["metal"]))
parts.append(box("FoyerBinFg", W / 2 - 0.7, W / 2 - 0.1, 1.0, 1.6, 0, 0.9, m["cot"], 0.02))
# a track light rail over the post
parts.append(box("TrackRail", -3.0, 1.0, D - 3.0, D - 2.96, H - 0.5, H - 0.46, m["dark"], 0))
for i in range(3):
    parts.append(cyl(f"Spot{i}", -2.5 + i * 1.4, D - 2.98, H - 0.8, H - 0.5, 0.1, m["dark"], 10))


def cyly(name, x, y, z, r, depth, mat, verts=20):
    """A cylinder whose axis is y (facing the camera), centered at (x, y, z)."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=(x, y, z))
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.data.materials.append(mat)
    return o


# sign stands: a pole and two feet under each board, so they stand rather than float
for tag, x, y in (("SignA", -1.0, D - 0.3), ("SignB", 3.6, D - 2.5)):
    parts.append(cyl(f"{tag}Pole", x, y, 0, 1.4, 0.025, m["metal"], 8))
    parts.append(box(f"{tag}Foot", x - 0.4, x + 0.4, y - 0.04, y + 0.04, 0, 0.04, m["dark"], 0.01))
# stage lighting: a truss with six spot cans, two speaker stacks (0.6 x 0.45 x 1.2 m, two 0.3 m drivers and a horn) either side of the opening
for i in range(6):
    x = 2.5 + i * 0.8
    parts.append(cyl(f"Can{i}", x, D - 1.42, 3.0, 3.3, 0.09, m["dark"], 12))
    parts.append(cyly(f"CanLens{i}", x, D - 1.5, 3.1, 0.07, 0.02, m["sign"], 12))
for k, x in enumerate((1.3, 7.7)):
    parts.append(box(f"Speaker{k}", x - 0.3, x + 0.3, D - 1.8, D - 1.35, 1.2, 2.4, m["dark"], 0.03))
    parts.append(cyly(f"Woofer{k}", x, D - 1.81, 1.55, 0.15, 0.04, m["metal"], 20))
    parts.append(cyly(f"Tweeter{k}", x, D - 1.81, 2.1, 0.06, 0.04, m["metal"], 14))
    parts.append(box(f"SpeakerStand{k}", x - 0.3, x + 0.3, D - 1.8, D - 1.35, 0, 1.2, m["dark"], 0.02))
# crowd barriers 2.0 m long, 1.1 m high, in a row in front of the stage, and stanchions with belts at the first-aid post
for i in range(3):
    x0 = 2.4 + i * 1.7
    parts.append(tube(f"BarrierTop{i}", (x0, D - 4.5, 1.05), (x0 + 1.6, D - 4.5, 1.05), 0.02, m["metal"]))
    parts.append(tube(f"BarrierLow{i}", (x0, D - 4.5, 0.4), (x0 + 1.6, D - 4.5, 0.4), 0.02, m["metal"]))
    for xx in (x0, x0 + 1.6):
        parts.append(tube(f"BarrierLeg{i}{xx:.1f}", (xx, D - 4.5, 0), (xx, D - 4.5, 1.05), 0.02, m["metal"]))
        parts.append(box(f"BarrierFoot{i}{xx:.1f}", xx - 0.03, xx + 0.03, D - 4.8, D - 4.2, 0, 0.03, m["metal"], 0.004))
    for k in range(8):
        parts.append(tube(f"BarrierBar{i}{k}", (x0 + 0.1 + k * 0.2, D - 4.5, 0.4), (x0 + 0.1 + k * 0.2, D - 4.5, 1.05), 0.008, m["metal"]))
for i, x in enumerate((-3.4, -2.6, -1.8)):
    parts.append(cyl(f"Stanchion{i}", x, 5.5, 0.0, 0.03, 0.12, m["dark"], 10))
    parts.append(cyl(f"StanchionPost{i}", x, 5.5, 0.03, 0.95, 0.025, m["metal"], 8))
    parts.append(cyl(f"StanchionCap{i}", x, 5.5, 0.95, 0.99, 0.035, m["metal"], 8))
for i in range(2):
    parts.append(tube(f"Belt{i}", (-3.4 + i * 0.8, 5.5, 0.85), (-2.6 + i * 0.8, 5.5, 0.85), 0.012, m["cross"]))
# a wall-mounted AED cabinet (0.4 x 0.2 x 0.45 m, red cross decal) beside the doors, and a folding chair by the table (0.45 m seat)
parts.append(box("AedCab", -2.6, -2.2, D - 0.22, D - 0.02, 1.3, 1.75, m["sign"], 0.01))
parts.append(box("AedCabCrossV", -2.43, -2.37, D - 0.225, D - 0.22, 1.4, 1.65, m["cross"], 0))
parts.append(box("AedCabCrossH", -2.5, -2.3, D - 0.225, D - 0.22, 1.49, 1.57, m["cross"], 0))
# Poly Haven (CC0): a first aid box on the table, a wheelchair and an extinguisher at the post
polyhaven("medical_box", -0.6, D - 0.85, z=0.75, height=0.098)
polyhaven("wheelchair_01", 4.9, 4.2, yaw=math.pi / 2 + 0.3, height=1.1)
polyhaven("korean_fire_extinguisher_01", -5.6, D - 0.3, height=0.55)
join("Arena", [p for p in parts if p.type == "MESH"])
cam_marker((0.5, 0.3, 1.6), (0.5, D, 1.5))
export(out_path("arena"), "story_arena")
if PREVIEW:
    preview(PREVIEW, "story_arena", cam_loc=(0.5, 0.3, 1.6), target=(0.8, D, 1.5), lens=16)
