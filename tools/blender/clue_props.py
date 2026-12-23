# The small things the crew are looking for on the overdose call, and the two pieces of furniture
# the Kenney kit has nothing for. Spec: src/sim3d/life/apartmentSearch.js's CLUES table, which
# already says in words what each of these is; this builds the object the words describe.
#   blender -b -P tools/blender/clue_props.py        (or: python3 tools/blender/clue_props.py)
# Writes public/models/clues/*.glb.
#
# Blender frame: meters, Z up, origin at the middle of the footprint and the object standing on
# z = 0, so placing one on a shelf or a floor needs a position and nothing else. Anything that
# lies down (the syringe, the spoon, the paper) is modeled lying down, long axis along +Y.
#
# Every size below is the real object's, so the prop is the right size beside a hand and a tile.
# [A] is a measurement of a common example of the thing; [E] is the product's or the standard's
# own stated size.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, finish, join, material, reset_scene  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "models", "clues")
MM = 0.001


def cyl(name, r, h, mat, loc=(0, 0, 0), axis="z", verts=24, bevel=0.0):
    """A cylinder of radius r and length h, centered on loc, running along `axis`."""
    rot = {"z": (0, 0, 0), "y": (math.pi / 2, 0, 0), "x": (0, math.pi / 2, 0)}[axis]
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.active_object
    o.name = name
    return finish(o, mat, bevel)


def sphere(name, r, mat, loc=(0, 0, 0), segs=16):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=segs, ring_count=segs // 2)
    o = bpy.context.active_object
    o.name = name
    return finish(o, mat, 0.0)


# ---- the clues ------------------------------------------------------------------------------

def syringe():
    """A 3 mL Luer-lock syringe, plunger down, lying on its side. Barrel 57 mm of graduated body
    plus the flange, 9.5 mm across; a 25 mm 25 G needle on an orange hub. [A]"""
    clear, grey, steel, hub = material("barrel", "#D8DCE0"), material("plunger", "#DADADA"), \
        material("steel", "#B8BCC0"), material("hub", "#F08000")
    parts = [
        cyl("barrel", 4.75 * MM, 57 * MM, clear, (0, 0, 4.75 * MM), "y"),
        box("flange", -11 * MM, 11 * MM, -31 * MM, -28 * MM, 0.2 * MM, 9.3 * MM, clear, bevel=0.0005),
        # The plunger is pressed home, so its thumb rest sits against the flange.
        cyl("rod", 1.6 * MM, 10 * MM, grey, (0, -34 * MM, 4.75 * MM), "y"),
        box("thumb", -7 * MM, 7 * MM, -40 * MM, -38 * MM, 0.2 * MM, 9.3 * MM, grey, bevel=0.0005),
        cyl("hub", 2.2 * MM, 9 * MM, hub, (0, 33 * MM, 4.75 * MM), "y", bevel=0.0),
        cyl("needle", 0.26 * MM, 25 * MM, steel, (0, 50 * MM, 4.75 * MM), "y", verts=8),
    ]
    return parts


def pill_bottle():
    """A 20-dram amber pharmacy vial with a white child-resistant cap and a printed label:
    74 mm of body, 38 mm across, a 12 mm cap. [A]"""
    amber, white, paper = material("amber", "#9A5B1E"), material("cap", "#E8E6E0"), material("label", "#F2EFE6")
    return [
        cyl("body", 19 * MM, 74 * MM, amber, (0, 0, 37 * MM), "z", verts=28),
        cyl("cap", 20 * MM, 12 * MM, white, (0, 0, 80 * MM), "z", verts=28),
        # The label wraps most of the way round, a hair proud of the glass.
        cyl("label", 19.4 * MM, 40 * MM, paper, (0, 0, 32 * MM), "z", verts=28),
    ]


def spoon():
    """A teaspoon, bent: 150 mm long, a 40 by 28 mm bowl. [A]"""
    steel = material("steel", "#B8BCC0")
    parts = [
        box("handle", -3 * MM, 3 * MM, -75 * MM, 20 * MM, 0, 2 * MM, steel, bevel=0.0005),
        sphere("bowl", 14 * MM, steel, (0, 50 * MM, 3 * MM)),
    ]
    parts[1].scale = (1.0, 1.43, 0.28)
    bpy.context.view_layer.objects.active = parts[1]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # The bend: the handle is lifted at the far end, which is what a bent spoon looks like.
    parts[0].rotation_euler = (math.radians(-9), 0, 0)
    return parts


def lighter():
    """A full-size disposable lighter, 78 by 24 by 11 mm. [E, the product's own stated size]"""
    red, steel = material("body", "#C83A3A"), material("hood", "#B8BCC0")
    return [
        box("body", -12 * MM, 12 * MM, -5.5 * MM, 5.5 * MM, 0, 62 * MM, red, bevel=0.002),
        box("hood", -9 * MM, 9 * MM, -4.5 * MM, 4.5 * MM, 62 * MM, 76 * MM, steel, bevel=0.001),
        cyl("wheel", 4 * MM, 10 * MM, steel, (0, 0, 72 * MM), "x", verts=12),
    ]


def foil_square():
    """A torn square of kitchen foil, about 80 mm across, crumpled rather than flat. [A]"""
    foil = material("foil", "#CFD3D6")
    parts = []
    # Four overlapping shallow slabs at slight angles read as crumpled from a standing eye height,
    # which is the only place this is ever seen from.
    for i, (dx, dy, rot, tilt) in enumerate([(0, 0, 0.0, 0.00), (6 * MM, -4 * MM, 0.5, 0.06),
                                             (-5 * MM, 5 * MM, 1.1, -0.05), (2 * MM, 8 * MM, 0.3, 0.03)]):
        b = box(f"leaf{i}", -34 * MM, 34 * MM, -30 * MM, 30 * MM, 0, 0.4 * MM, foil, bevel=0.0)
        b.location = (dx, dy, 0.4 * MM * i)
        b.rotation_euler = (tilt, 0, rot)
        parts.append(b)
    return parts


def phone():
    """A phone face down: 147 by 71 by 8 mm. [A]"""
    shell, glass = material("shell", "#2B2D30"), material("glass", "#15171A")
    return [
        box("shell", -35.5 * MM, 35.5 * MM, -73.5 * MM, 73.5 * MM, 0, 8 * MM, shell, bevel=0.0025),
        # Face down, so the camera bump is what is showing.
        box("camera", 8 * MM, 30 * MM, 40 * MM, 66 * MM, 8 * MM, 9.6 * MM, glass, bevel=0.001),
    ]


def receipt():
    """A till receipt off an 80 mm thermal roll, 150 mm of it, with the curl the roll leaves. [A]"""
    paper = material("paper", "#F2EFE6")
    parts = []
    for i in range(5):
        seg = box(f"seg{i}", -40 * MM, 40 * MM, -15 * MM, 15 * MM, 0, 0.12 * MM, paper, bevel=0.0)
        seg.location = (0, (i - 2) * 30 * MM, (i * i) * 0.5 * MM)
        seg.rotation_euler = (math.radians(i * 4), 0, 0)
        parts.append(seg)
    return parts


def blister_card():
    """An empty blister card for ten tablets, 80 by 45 mm, pushed through from the back. [A]"""
    card, bubble = material("card", "#D8DCE0"), material("bubble", "#E8E6E0")
    parts = [box("card", -40 * MM, 40 * MM, -22.5 * MM, 22.5 * MM, 0, 0.6 * MM, card, bevel=0.0005)]
    for r in range(2):
        for c in range(5):
            x = (c - 2) * 15 * MM
            y = (r - 0.5) * 20 * MM
            d = sphere(f"b{r}{c}", 5 * MM, bubble, (x, y, 0.6 * MM))
            d.scale = (1, 1, 0.55)
            bpy.context.view_layer.objects.active = d
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            parts.append(d)
    return parts


def inhaler():
    """A salbutamol metered-dose inhaler in its actuator, 70 tall by 40 wide by 25 deep. [A]"""
    blue, white = material("blue", "#2C5FA8"), material("canister", "#E8E6E0")
    return [
        box("actuator", -20 * MM, 20 * MM, -12.5 * MM, 12.5 * MM, 0, 48 * MM, blue, bevel=0.003),
        box("mouth", -17 * MM, 17 * MM, -12.5 * MM, 13 * MM, 10 * MM, 34 * MM, blue, bevel=0.003),
        cyl("canister", 9 * MM, 24 * MM, white, (0, 0, 58 * MM), "z", verts=20),
    ]


def takeout_box():
    """A folded paper takeout carton, 100 by 100 by 90 mm, the lid still shut. [A]"""
    carton = material("carton", "#EDE8DC")
    b = box("carton", -50 * MM, 50 * MM, -50 * MM, 50 * MM, 0, 90 * MM, carton, bevel=0.002)
    lid = box("lid", -52 * MM, 52 * MM, -14 * MM, 14 * MM, 90 * MM, 92 * MM, carton, bevel=0.001)
    return [b, lid]


def paper_fold():
    """A letter sheet folded in three, 216 by 93 mm, as a discharge summary comes out of an
    envelope. [E, ANSI A is 216 by 279 mm]"""
    paper = material("paper", "#F2EFE6")
    parts = []
    for i in range(3):
        seg = box(f"fold{i}", -108 * MM, 108 * MM, -46.5 * MM, 46.5 * MM, 0, 0.1 * MM, paper, bevel=0.0)
        seg.location = (i * 1.5 * MM, i * 1.0 * MM, i * 0.12 * MM)
        seg.rotation_euler = (0, 0, math.radians(i * 1.5))
        parts.append(seg)
    return parts


# ---- the two pieces the furniture kit has nothing for -------------------------------------------
# Both are built at the footprint walkUpPlan.js already gives them, so world/walkUpProps.js fills
# its box with no stretch at all.

def backpack():
    """A daypack against the couch, unzipped: 0.40 wide, 0.30 deep, 0.45 tall. [A, and the
    footprint walkUpPlan.js gives the piece]"""
    cloth, strap, zip_ = material("cloth", "#4C5A6B"), material("strap", "#36414E"), material("zip", "#B8BCC0")
    parts = [
        box("body", -0.19, 0.19, -0.13, 0.13, 0.01, 0.42, cloth, bevel=0.03),
        box("pocket", -0.14, 0.14, -0.155, -0.12, 0.06, 0.26, cloth, bevel=0.02),
        box("lid", -0.185, 0.185, -0.125, 0.125, 0.40, 0.45, cloth, bevel=0.025),
        box("strapL", -0.13, -0.06, 0.11, 0.15, 0.06, 0.40, strap, bevel=0.008),
        box("strapR", 0.06, 0.13, 0.11, 0.15, 0.06, 0.40, strap, bevel=0.008),
        box("grab", -0.05, 0.05, 0.10, 0.14, 0.44, 0.47, strap, bevel=0.008),
        # Unzipped: the pull is off to one side of a part-open mouth.
        box("zip", -0.185, 0.06, -0.125, 0.125, 0.395, 0.405, zip_, bevel=0.002),
    ]
    return parts


def small_table():
    """The nook's table: 0.90 by 0.75, 0.74 tall, which is a small two-person table and not the
    1.7 m table every table in the Kenney kit is. [A, and the footprint walkUpPlan.js gives it]"""
    wood, dark = material("wood", "#7A5B3E"), material("rail", "#6A4E34")
    t = 0.035       # a 35 mm top [A]
    leg = 0.05      # 50 mm square legs [A]
    parts = [box("top", -0.45, 0.45, -0.375, 0.375, 0.74 - t, 0.74, wood, bevel=0.006)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            x = sx * (0.45 - 0.04 - leg / 2)
            y = sy * (0.375 - 0.04 - leg / 2)
            parts.append(box(f"leg{sx}{sy}", x - leg / 2, x + leg / 2, y - leg / 2, y + leg / 2,
                             0, 0.74 - t, wood, bevel=0.004))
    # An apron between the legs, which is what stops a table like this racking.
    parts.append(box("apronN", -0.37, 0.37, 0.28, 0.315, 0.60, 0.70, dark, bevel=0.004))
    parts.append(box("apronS", -0.37, 0.37, -0.315, -0.28, 0.60, 0.70, dark, bevel=0.004))
    return parts


PROPS = {
    "syringe": syringe, "pillBottle": pill_bottle, "spoon": spoon, "lighter": lighter,
    "foilSquare": foil_square, "phone": phone, "receipt": receipt, "blisterCard": blister_card,
    "inhaler": inhaler, "takeoutBox": takeout_box, "paperFold": paper_fold,
    "backpack": backpack, "smallTable": small_table,
}


def build(name, fn):
    reset_scene()
    parts = fn()
    obj = join(name, parts) if len(parts) > 1 else parts[0]
    obj.name = name
    # Fold the object's own location and rotation into the mesh first, or the numbers below are
    # local coordinates and the exporter puts the object back where it was.
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Stand it on z = 0 with its footprint centered, whatever the parts did: a prop is placed by a
    # position alone, so a bowl that dipped below the floor or a sheet that sat off its own middle
    # would need the placing code to know about this one object. Measured off the built mesh.
    lo = [min(v.co[i] for v in obj.data.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in obj.data.vertices) for i in range(3)]
    shift = (-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])
    for v in obj.data.vertices:
        v.co = (v.co[0] + shift[0], v.co[1] + shift[1], v.co[2] + shift[2])
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"{name}.glb")
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True)
    print(f"[clue] {name}: triangles={tris} bytes={os.path.getsize(path)}")


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    wanted = [a for a in argv if not a.startswith("-")] or list(PROPS)
    for n in wanted:
        build(n, PROPS[n])
