# The first screen of Zero-To-Hero: your bedroom at your family's house, the week after graduation,
# where you pick your education (src/sim3d/story/lifePathStage.js).
#   blender -b -P tools/blender/story_family_bedroom.py -- [--preview out.png]   (or pip bpy)
# Writes public/models/story/family_bedroom.glb: the furniture only. The floor, walls, window glass and
# the three papers on the desk are built in the game, which textures them and writes on the papers.
# Real dimensions: room 3.4 x 3.6 x 2.44 m; twin mattress 0.99 x 1.9 m, top 0.55 m; desk 1.5 x 0.65 m,
# top 0.75 m; window 1.3 x 1.05 m with its sill at 1.0 m; shelf unit 0.8 x 0.3 x 1.8 m.
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cyl, export, join, mats, out_path, preview, reset_scene, tube  # noqa: E402

import bpy  # noqa: E402

reset_scene()
rng = random.Random(4)
W, D, H = 3.4, 3.6, 2.44
m = mats({
    "wood": "#9A6B43", "woodDark": "#6E4A2E", "white": "#E9E6DF", "metal": "#4A4E55", "brass": "#B59455",
    "sheet": "#E8E4DA", "duvet": "#3F5C78", "pillow": "#F1EEE6", "blanket": "#8C4A3E", "rug": "#6D7F73", "rugEdge": "#B9B09A",
    "curtain": "#B8A27E", "lamp": "#2F4F46", "mug": "#C9563C", "plant": "#4E7F45", "pot": "#B8714F", "cap": "#14171D",
    "tassel": "#D7A93A", "bag": "#2F3B4C", "cork": "#A87C4F", "photoA": "#8FB2C9", "photoB": "#C98F7A", "photoC": "#9DB58A",
    "frame": "#3A2A1E", "paper": "#F4F0E4", "screen": "#101318", "book0": "#8A3B35", "book1": "#2F5D8A", "book2": "#3E7A55",
    "book3": "#C7A24B", "book4": "#5B4B73", "book5": "#D8D4C8",
})
books = [m[f"book{i}"] for i in range(6)]
p = []


def soft(o, levels=2):
    """Round a box into something stuffed."""
    mod = o.modifiers.new("Soft", "SUBSURF")
    mod.levels = mod.render_levels = levels
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return o


def pillow(name, x0, x1, y0, y1, z0, z1, mat, bevel):
    return soft(box(name, x0, x1, y0, y1, z0, z1, mat, bevel, 1), 1)


def rumpled(name, x0, x1, y0, y1, z, drop, mat):
    """A duvet: a grid with gentle folds, hanging over the right-hand side."""
    nx, ny = 26, 36
    verts, faces = [], []
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        for i in range(nx + 1):
            t = i / nx
            x = x0 + (x1 - x0 + 0.06) * t
            over = max(0.0, x - x1)
            h = z + 0.012 * math.sin(x * 11 + y * 4) + 0.009 * math.sin(y * 17 - x * 6) + rng.uniform(-0.002, 0.002)
            if over > 0:
                h -= drop * min(1.0, over / 0.06)
                x = x1 + 0.03 + over * 0.2
            verts.append((x, y, h))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(mat)
    solid = o.modifiers.new("Thick", "SOLIDIFY")
    solid.thickness = 0.02
    solid.offset = 0
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=solid.name)
    return o


# ── bed along the left wall, head toward the window wall ──
bx0, bx1, by0, by1 = -W / 2 + 0.02, -W / 2 + 1.05, 1.15, 3.15
p.append(box("BedFrame", bx0, bx1, by0, by1, 0.16, 0.36, m["woodDark"], 0.02))
p.append(box("Headboard", bx0, bx1, by1, by1 + 0.06, 0.16, 0.95, m["woodDark"], 0.025))
p.append(box("Footboard", bx0, bx1, by0 - 0.06, by0, 0.16, 0.55, m["woodDark"], 0.025))
for x in (bx0 + 0.05, bx1 - 0.05):
    for y in (by0 - 0.02, by1 + 0.02):
        p.append(box("BedLeg", x - 0.035, x + 0.035, y - 0.035, y + 0.035, 0, 0.18, m["woodDark"], 0.008))
p.append(box("Mattress", bx0 + 0.02, bx1 - 0.02, by0 + 0.02, by1 - 0.02, 0.36, 0.53, m["sheet"], 0.05, 3))
p.append(rumpled("Duvet", bx0 + 0.03, bx1 - 0.02, by0 + 0.03, by1 - 0.55, 0.56, 0.2, m["duvet"]))
p.append(box("Fold", bx0 + 0.03, bx1, by1 - 0.66, by1 - 0.54, 0.55, 0.6, m["sheet"], 0.022, 3))
p.append(pillow("Pillow", bx0 + 0.18, bx1 - 0.2, by1 - 0.47, by1 - 0.07, 0.54, 0.68, m["pillow"], 0.06))
p.append(box("Throw", bx0 + 0.03, bx1 + 0.05, by0 + 0.12, by0 + 0.45, 0.575, 0.605, m["blanket"], 0.012, 2))

# ── desk under the window ──
dx0, dx1, dy0, dy1 = -0.75, 0.75, 2.93, 3.58
p.append(box("DeskTop", dx0, dx1, dy0, dy1, 0.715, 0.75, m["wood"], 0.007, 3))
for x in (dx0 + 0.04, dx1 - 0.36):
    p.append(box("DeskSide", x - 0.02, x + 0.02, dy0 + 0.05, dy1 - 0.02, 0, 0.715, m["wood"], 0.004))
p.append(box("Drawers", dx1 - 0.36, dx1 - 0.04, dy0 + 0.05, dy1 - 0.02, 0.1, 0.715, m["wood"], 0.004))
p.append(box("DrawerSide", dx1 - 0.06, dx1 - 0.02, dy0 + 0.05, dy1 - 0.02, 0, 0.715, m["wood"], 0.004))
for z in (0.14, 0.33, 0.52):
    p.append(box("DrawerFront", dx1 - 0.345, dx1 - 0.075, dy0 + 0.03, dy0 + 0.055, z, z + 0.175, m["wood"], 0.006))
    p.append(box("Pull", dx1 - 0.255, dx1 - 0.165, dy0 + 0.012, dy0 + 0.032, z + 0.085, z + 0.1, m["brass"], 0.004))
p.append(box("Modesty", dx0 + 0.06, dx1 - 0.38, dy1 - 0.05, dy1 - 0.03, 0.3, 0.715, m["wood"], 0.003))

# desk lamp, back right
p.append(cyl("LampBase", 0.6, 3.45, 0.75, 0.775, 0.085, m["lamp"], 28))
p.append(tube("LampArm1", (0.6, 3.45, 0.77), (0.67, 3.48, 1.05), 0.012, m["lamp"], 10))
p.append(tube("LampArm2", (0.67, 3.48, 1.05), (0.52, 3.38, 1.18), 0.012, m["lamp"], 10))
bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=0.085, radius2=0.035, depth=0.12, end_fill_type="NOTHING", location=(0.49, 3.36, 1.14))
shade = bpy.context.active_object
shade.name = "LampShade"
shade.data.materials.append(m["lamp"])
shade.rotation_euler = (math.radians(-25), math.radians(25), 0)
p.append(shade)

# mug with a handle, pencil cup, a phone face down
p.append(cyl("Mug", -0.45, 3.43, 0.75, 0.845, 0.04, m["mug"], 28))
bpy.ops.mesh.primitive_torus_add(major_radius=0.028, minor_radius=0.007, location=(-0.405, 3.43, 0.8), rotation=(math.radians(90), 0, 0))
handle = bpy.context.active_object
handle.data.materials.append(m["mug"])
p.append(handle)
p.append(cyl("Coffee", -0.45, 3.43, 0.842, 0.847, 0.034, m["frame"], 28))
p.append(cyl("PencilCup", 0.34, 3.47, 0.75, 0.86, 0.038, m["metal"], 24))
for k in range(5):
    a = k * 1.4
    p.append(tube("Pencil", (0.34, 3.47, 0.77), (0.34 + 0.035 * math.cos(a), 3.47 + 0.03 * math.sin(a), 0.95 + 0.012 * k), 0.0045, books[k], 8))
p.append(box("Phone", 0.56, 0.635, 3.04, 3.19, 0.75, 0.758, m["screen"], 0.008, 3))
p.append(tube("Pen", (-0.62, 3.0, 0.756), (-0.57, 3.14, 0.756), 0.005, m["book1"], 10))

# graduation cap, back left of the desk, its tassel over the edge of the board
p.append(cyl("CapBand", -0.62, 3.4, 0.75, 0.81, 0.082, m["cap"], 32))
board = box("CapBoard", -0.62 - 0.12, -0.62 + 0.12, 3.4 - 0.12, 3.4 + 0.12, 0.81, 0.822, m["cap"], 0.003)
board.rotation_euler = (0, 0, math.radians(28))
p.append(board)
p.append(cyl("CapButton", -0.62, 3.4, 0.822, 0.832, 0.014, m["tassel"], 16))
p.append(tube("TasselCord", (-0.62, 3.4, 0.829), (-0.53, 3.31, 0.826), 0.003, m["tassel"], 8))
for k in range(9):
    p.append(tube("Tassel", (-0.53, 3.31, 0.825), (-0.515 + 0.004 * k, 3.29 - 0.003 * k, 0.758), 0.0022, m["tassel"], 6))

# ── chair pushed aside ──
cx, cy = 1.12, 2.45
p.append(box("Seat", cx - 0.22, cx + 0.22, cy - 0.21, cy + 0.21, 0.43, 0.47, m["woodDark"], 0.015, 3))
for dx, dy in ((-0.19, -0.18), (0.19, -0.18), (-0.19, 0.18), (0.19, 0.18)):
    p.append(tube("ChairLeg", (cx + dx * 1.08, cy + dy * 1.08, 0), (cx + dx, cy + dy, 0.44), 0.018, m["woodDark"], 10))
for dy in (-0.18, 0.18):
    p.append(tube("BackPost", (cx + 0.19, cy + dy, 0.45), (cx + 0.23, cy + dy, 0.92), 0.018, m["woodDark"], 10))
for z in (0.66, 0.84):
    p.append(box("Slat", cx + 0.2, cx + 0.235, cy - 0.18, cy + 0.18, z, z + 0.07, m["woodDark"], 0.008))

# backpack leaning by the desk
p.append(pillow("Bag", 0.82, 1.12, 3.2, 3.42, 0.0, 0.44, m["bag"], 0.07))
p.append(pillow("BagPocket", 0.87, 1.07, 3.12, 3.23, 0.05, 0.23, m["bag"], 0.04))
for x in (0.9, 1.04):
    p.append(tube("Strap", (x, 3.2, 0.4), (x, 3.24, 0.49), 0.012, m["cap"], 8))

# ── shelf unit on the right wall ──
sx0, sx1, sy0, sy1 = W / 2 - 0.3, W / 2 - 0.01, 2.72, 3.52
p.append(box("ShelfBack", sx1 - 0.015, sx1, sy0, sy1, 0, 1.8, m["white"], 0))
for y in (sy0, sy1 - 0.022):
    p.append(box("ShelfSide", sx0, sx1, y, y + 0.022, 0, 1.8, m["white"], 0.003))
for k, z in enumerate((0.06, 0.5, 0.94, 1.38, 1.776)):
    p.append(box("Shelf", sx0, sx1, sy0, sy1, z, z + 0.022, m["white"], 0.003))
    if k > 3:
        break
    y = sy0 + 0.04
    stop = sy1 - (0.28 if k % 2 else 0.1)
    while y < stop:
        w, h = rng.uniform(0.025, 0.055), rng.uniform(0.2, 0.3)
        p.append(box("Book", sx0 + rng.uniform(0.04, 0.07), sx1 - 0.02, y, y + w - 0.003, z + 0.022, z + 0.022 + h, rng.choice(books), 0.003))
        y += w
p.append(cyl("Pot", sx0 + 0.14, sy1 - 0.15, 0.96, 1.07, 0.06, m["pot"], 20))
for k in range(14):
    a = k * 2.4
    p.append(tube("Leaf", (sx0 + 0.14, sy1 - 0.15, 1.06), (sx0 + 0.14 + 0.09 * math.cos(a), sy1 - 0.15 + 0.09 * math.sin(a), 1.12 + 0.01 * (k % 5)), 0.008, m["plant"], 6))

# ── walls: window trim and curtains, diploma frame, corkboard, shelf of nothing much ──
wx0, wx1, wz0, wz1 = -0.65, 0.65, 1.0, 2.05
for name, a, b, c, e in (("Head", wx0 - 0.07, wx1 + 0.07, wz1, wz1 + 0.07), ("Jamb", wx0 - 0.07, wx0, wz0, wz1),
                         ("Jamb", wx1, wx1 + 0.07, wz0, wz1)):
    p.append(box(f"Win{name}", a, b, D - 0.045, D, c, e, m["white"], 0.006))
p.append(box("WinStool", wx0 - 0.1, wx1 + 0.1, D - 0.11, D, wz0 - 0.035, wz0, m["white"], 0.007))
p.append(box("Mullion", -0.02, 0.02, D - 0.03, D - 0.01, wz0, wz1, m["white"], 0.003))
p.append(box("Meeting", wx0, wx1, D - 0.03, D - 0.01, 1.5, 1.545, m["white"], 0.003))
p.append(tube("Rod", (wx0 - 0.3, D - 0.09, 2.2), (wx1 + 0.3, D - 0.09, 2.2), 0.012, m["metal"], 10))
for x0, x1 in ((wx0 - 0.28, wx0 + 0.02), (wx1 - 0.02, wx1 + 0.28)):
    verts, faces, n = [], [], 40
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        y = D - 0.09 + 0.028 * math.sin(i * math.pi * 10 / n)
        verts += [(x, y, 0.92), (x, y, 2.19)]
    for i in range(n):
        faces.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    me = bpy.data.meshes.new("Curtain")
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new("Curtain", me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(m["curtain"])
    solid = o.modifiers.new("Thick", "SOLIDIFY")
    solid.thickness = 0.008
    solid.offset = 0
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=solid.name)
    p.append(o)

# diploma, left of the window (the game writes on the paper)
for a, b, c, e in ((-1.33, -0.93, 1.66, 1.69), (-1.33, -0.93, 1.37, 1.40), (-1.33, -1.30, 1.40, 1.66), (-0.96, -0.93, 1.40, 1.66)):
    p.append(box("DiplomaFrame", a, b, D - 0.028, D, c, e, m["frame"], 0.004))

# corkboard with photos and a ticket stub, right of the window
p.append(box("Cork", 0.97, 1.53, D - 0.018, D, 1.28, 1.76, m["cork"], 0.002))
for a, b, c, e in ((0.95, 1.55, 1.76, 1.78), (0.95, 1.55, 1.26, 1.28), (0.95, 0.97, 1.28, 1.76), (1.53, 1.55, 1.28, 1.76)):
    p.append(box("CorkFrame", a, b, D - 0.025, D, c, e, m["wood"], 0.003))
for k, (x, z, w, h, mat) in enumerate(((1.0, 1.55, 0.17, 0.13, "photoA"), (1.22, 1.58, 0.12, 0.15, "photoB"), (1.37, 1.48, 0.13, 0.1, "photoC"),
                                        (1.05, 1.34, 0.15, 0.1, "paper"), (1.27, 1.33, 0.18, 0.12, "photoA"))):
    o = box("Print", x, x + w, D - 0.022, D - 0.019, z, z + h, m["paper"], 0)
    o.rotation_euler = (0, rng.uniform(-0.08, 0.08), 0)
    p.append(o)
    inner = box("PrintImage", x + 0.012, x + w - 0.012, D - 0.0245, D - 0.022, z + 0.022, z + h - 0.012, m[mat], 0)
    inner.rotation_euler = o.rotation_euler
    p.append(inner)
    p.append(cyl("Pin", x + w / 2, D - 0.028, z + h - 0.012, z + h, 0.006, m[["mug", "tassel", "duvet", "plant", "mug"][k]], 8))

# ── rug ──
p.append(box("RugEdge", -0.62, 0.92, 1.35, 2.75, 0, 0.008, m["rugEdge"], 0.003))
p.append(box("Rug", -0.55, 0.85, 1.42, 2.68, 0.001, 0.012, m["rug"], 0.003))

join("FamilyBedroom", [o for o in p if o.type == "MESH"])
export(out_path("family_bedroom"), "story_family_bedroom")
if PREVIEW:
    preview(PREVIEW, "story_family_bedroom", cam_loc=(0.9, 0.2, 1.75), target=(-0.2, 3.2, 0.8), lens=24)
