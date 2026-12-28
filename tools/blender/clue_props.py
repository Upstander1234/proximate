# The small things the crew are looking for on the overdose call, and the pieces of furniture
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
import random
import sys

import bpy
from mathutils import Vector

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


# ---- pieces the furniture kit has nothing for ---------------------------------------------------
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


# ---- the rest of the flat's furniture ------------------------------------------------------------
# Pieces the kit has nothing for that were drawn as plain boxes. Each fills the footprint and height
# walkUpPlan.js gives it, so nothing is stretched. Blender +X here is the game's -x and +Y is its
# -z, and each piece is modeled facing away from the wall the plan stands it against.
# build() bakes every color into the vertices, so each piece stays one draw call, as its box was.


def tube(name, a, b, r, mat, verts=8):
    """A thin round bar from point a to point b."""
    a, b = Vector(a), Vector(b)
    o = cyl(name, r, (b - a).length, mat, tuple((a + b) / 2), "z", verts=verts)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (b - a).to_track_quat("Z", "Y")
    return o


def slab(name, x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    return box(name, x0, x1, y0, y1, z0, z1, mat, bevel=bevel)


def mailboxes():
    """A bank of twelve apartment mailboxes, half with a name card: 1.0 wide, 0.12 deep, 0.9 tall.
    Wall at -X, doors facing +X."""
    body, door, dark, card = material("mb_body", "#6F7478"), material("mb_door", "#A4A9AD"), \
        material("mb_slot", "#2B2D30"), material("mb_card", "#F2EFE6")
    parts = [slab("case", -0.06, 0.045, -0.5, 0.5, 0, 0.9, body)]
    for row in range(3):
        for col in range(4):
            y0, z0 = -0.48 + col * 0.242, 0.03 + row * 0.287
            n = f"{row}{col}"
            parts.append(slab("door" + n, 0.045, 0.055, y0, y0 + 0.232, z0, z0 + 0.267, door))
            parts.append(slab("slot" + n, 0.055, 0.058, y0 + 0.04, y0 + 0.19, z0 + 0.19, z0 + 0.205, dark))
            parts.append(slab("lock" + n, 0.055, 0.06, y0 + 0.105, y0 + 0.127, z0 + 0.05, z0 + 0.072, dark))
            if (row + col) % 2 == 0:
                parts.append(slab("card" + n, 0.055, 0.058, y0 + 0.06, y0 + 0.17, z0 + 0.12, z0 + 0.155, card))
    return parts


def stroller():
    """A folded stroller leaning on the hall wall: 1.1 long, 0.6 deep, 0.95 tall. Wall at +Y."""
    frame, tire, cloth, grip = material("st_frame", "#8C9196"), material("st_tire", "#232426"), \
        material("st_cloth", "#3F5573"), material("st_grip", "#2B2D30")
    parts = []
    for i, (x, y) in enumerate([(-0.45, -0.25), (-0.45, 0.19), (0.45, -0.25), (0.45, 0.19)]):
        parts.append(cyl(f"wheel{i}", 0.1, 0.05, tire, (x, y + (0.025 if y < 0 else -0.025) , 0.1), "y", verts=14))
        parts.append(cyl(f"hubcap{i}", 0.04, 0.06, frame, (x, y + (0.025 if y < 0 else -0.025), 0.1), "y", verts=8))
    # Both sides of the folded frame cross on their way up, and the handle tops them near the wall.
    for i, y in enumerate((-0.18, 0.18)):
        parts.append(tube(f"legA{i}", (-0.45, y, 0.1), (0.33, y, 0.8), 0.016, frame))
        parts.append(tube(f"legB{i}", (0.45, y, 0.1), (-0.12, y, 0.62), 0.016, frame))
        parts.append(tube(f"handle{i}", (0.33, y, 0.8), (0.30, 0.27, 0.93), 0.016, frame))
        parts.append(cyl(f"grip{i}", 0.03, 0.11, grip, (0.30, 0.245, 0.92), "y", verts=10))
    parts.append(tube("bar", (0.30, -0.19, 0.89), (0.30, 0.19, 0.89), 0.014, frame))
    seat = slab("seat", -0.34, 0.26, -0.165, 0.165, -0.05, 0.05, cloth, bevel=0.03)
    seat.location, seat.rotation_euler = (-0.03, 0, 0.42), (0, math.radians(-38), 0)
    hood = slab("hood", -0.13, 0.13, -0.19, 0.19, -0.07, 0.07, cloth, bevel=0.05)
    hood.location, hood.rotation_euler = (0.2, 0, 0.68), (0, math.radians(-38), 0)
    parts += [seat, hood]
    # The far end of the box the plan gives it: a rear bumper bar and a parked foot brake.
    parts.append(tube("bumper", (-0.534, -0.22, 0.16), (-0.534, 0.22, 0.16), 0.016, frame))
    parts.append(tube("brake", (0.45, -0.18, 0.1), (0.534, -0.18, 0.13), 0.016, frame))
    parts.append(slab("strap", 0.19, 0.21, -0.3, -0.17, 0.70, 0.73, grip))
    return parts


def milk_crate():
    """A milk crate turned over as a side table, rings on top: 0.5 by 0.45, 0.45 tall."""
    plastic, shade, ring = material("cr_plastic", "#B5452F"), material("cr_shade", "#3A1D18"), \
        material("cr_ring", "#E09A86")
    hw, hd = 0.25, 0.225
    parts = [slab("core", -hw + 0.02, hw - 0.02, -hd + 0.02, hd - 0.02, 0.02, 0.43, shade)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(slab(f"post{sx}{sy}", sx * hw - 0.02 + (-0.02 if sx > 0 else 0.02), sx * hw + (-0.02 if sx > 0 else 0.02),
                              sy * hd - 0.02 + (-0.02 if sy > 0 else 0.02), sy * hd + (-0.02 if sy > 0 else 0.02), 0, 0.446, plastic))
    for z0, z1 in ((0, 0.05), (0.2, 0.23), (0.38, 0.446)):
        for s in (-1, 1):
            parts.append(slab(f"railx{s}{z0}", -hw, hw, s * hd - (0.02 if s > 0 else 0), s * hd + (0 if s > 0 else 0.02), z0, z1, plastic))
            parts.append(slab(f"raily{s}{z0}", s * hw - (0.02 if s > 0 else 0), s * hw + (0 if s > 0 else 0.02), -hd, hd, z0, z1, plastic))
    for s in (-1, 1):
        for t in (-0.1, 0.0, 0.1):
            parts.append(slab(f"barx{s}{t}", t - 0.012, t + 0.012, s * hd - (0.016 if s > 0 else -0.004), s * hd + (-0.004 if s > 0 else 0.016), 0.04, 0.39, plastic))
            parts.append(slab(f"bary{s}{t}", s * hw - (0.016 if s > 0 else -0.004), s * hw + (-0.004 if s > 0 else 0.016), t - 0.012, t + 0.012, 0.04, 0.39, plastic))
    for i, t in enumerate((-0.14, -0.05, 0.05, 0.14)):
        parts.append(slab(f"gx{i}", -hw, hw, t * 0.9 - 0.01, t * 0.9 + 0.01, 0.43, 0.446, plastic))
        parts.append(slab(f"gy{i}", t - 0.01, t + 0.01, -hd, hd, 0.43, 0.445, plastic))
    for i, (x, y) in enumerate([(0.08, -0.05), (-0.09, 0.07)]):
        bpy.ops.mesh.primitive_torus_add(location=(x, y, 0.4475), major_radius=0.04, minor_radius=0.0025,
                                         major_segments=16, minor_segments=4)
        parts.append(finish(bpy.context.active_object, ring, 0.0))
    return parts


def drying_rack():
    """A folding clothes rack with the washing on it: 0.6 wide, 0.55 deep, 1.0 tall."""
    metal = material("dr_metal", "#C9CDD1")
    towel, shirt, jeans, sock = material("dr_towel", "#3F8C86"), material("dr_shirt", "#E8E6E0"), \
        material("dr_jeans", "#3C567C"), material("dr_sock", "#8A2F3A")
    parts = []
    for i, x in enumerate((-0.29, 0.29)):
        parts.append(tube(f"a{i}", (x, -0.265, 0.01), (x, 0.19, 0.96), 0.01, metal))
        parts.append(tube(f"b{i}", (x, 0.265, 0.01), (x, -0.19, 0.96), 0.01, metal))
    for i, (y, z) in enumerate([(-0.19, 0.96), (0.19, 0.96), (0.0, 0.57), (-0.09, 0.76), (0.09, 0.76)]):
        parts.append(tube(f"rail{i}", (-0.3, y, z), (0.3, y, z), 0.008, metal))

    def drape(n, mat, x0, x1, y, z, front, back):
        parts.append(slab(n + "top", x0, x1, y - 0.022, y + 0.022, z + 0.004, z + 0.04, mat, bevel=0.012))
        parts.append(slab(n + "front", x0, x1, y - 0.024, y - 0.012, z - front, z + 0.02, mat))
        parts.append(slab(n + "back", x0, x1, y + 0.012, y + 0.024, z - back, z + 0.02, mat))

    drape("towel", towel, -0.27, -0.01, -0.19, 0.96, 0.46, 0.34)
    drape("shirt", shirt, 0.03, 0.27, -0.19, 0.96, 0.36, 0.3)
    drape("jeans", jeans, -0.2, 0.02, 0.19, 0.96, 0.5, 0.58)
    drape("sockA", sock, 0.08, 0.13, 0.19, 0.96, 0.14, 0.1)
    drape("sockB", sock, 0.18, 0.23, 0.19, 0.96, 0.12, 0.15)
    return parts


def laundry_basket():
    """A laundry basket nobody emptied: 0.55 by 0.45, 0.6 tall with the heap in it."""
    basket, slot = material("lb_basket", "#B8AEA0"), material("lb_slot", "#5F584E")
    cloths = [material("lb_c1", "#4C5A6B"), material("lb_c2", "#E8E6E0"), material("lb_c3", "#7C3F46")]
    hw, hd, top, t = 0.275, 0.225, 0.47, 0.82       # t: the foot is narrower than the mouth
    me = bpy.data.meshes.new("tub")
    v = [(sx * hw * k, sy * hd * k, z) for z, k in ((0, t), (top, 0.96)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    me.from_pydata(v, [], [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)])
    tubo = bpy.data.objects.new("tub", me)
    bpy.context.scene.collection.objects.link(tubo)
    parts = [finish(tubo, basket, 0.0)]
    for s in (-1, 1):
        parts.append(slab(f"rimx{s}", -hw, hw, s * hd - (0.025 if s > 0 else 0), s * hd + (0 if s > 0 else 0.025), top - 0.01, top + 0.025, basket, bevel=0.008))
        parts.append(slab(f"rimy{s}", s * hw - (0.025 if s > 0 else 0), s * hw + (0 if s > 0 else 0.025), -hd, hd, top - 0.01, top + 0.025, basket, bevel=0.008))
        lean = math.atan(hd * (0.96 - t) / top)
        for i, x in enumerate((-0.14, -0.07, 0.0, 0.07, 0.14)):
            a = slab(f"slotx{s}{i}", -0.014, 0.014, -0.003, 0.003, -0.11, 0.11, slot)
            a.location, a.rotation_euler = (x, s * (hd * (t + 0.96) / 2 + 0.002), top * 0.5), (-s * lean, 0, 0)
            parts.append(a)
        leanx = math.atan(hw * (0.96 - t) / top)
        for i, y in enumerate((-0.1, -0.03, 0.04, 0.11)):
            b = slab(f"sloty{s}{i}", -0.003, 0.003, -0.014, 0.014, -0.11, 0.11, slot)
            b.location, b.rotation_euler = (s * (hw * (t + 0.96) / 2 + 0.002), y, top * 0.5), (0, s * leanx, 0)
            parts.append(b)
    for i, (x, y, z, sx, sy, sz) in enumerate([(-0.09, -0.04, 0.49, 0.15, 0.13, 0.07), (0.1, 0.04, 0.5, 0.14, 0.14, 0.08),
                                             (0.0, 0.05, 0.53, 0.12, 0.11, 0.07)]):
        o = sphere(f"heap{i}", 1.0, cloths[i], (x, y, z), segs=12)
        o.scale = (sx, sy, sz)
        parts.append(o)
    # A sleeve over the front rim.
    parts.append(slab("sleeve", -0.06, 0.02, -hd - 0.0, -hd + 0.012, 0.3, 0.51, cloths[0], bevel=0.004))
    return parts


def bare_mattress():
    """A mattress on the floor with no frame, the sheet off one corner: 1.4 by 1.9, 0.26 tall.
    The head end is +Y. Nothing stands above 0.26, because that is where a body is laid."""
    tick, sheet, piping, stripe, pillow = material("mt_tick", "#D6D2C6"), material("mt_sheet", "#A9BCCB"), \
        material("mt_piping", "#8D887C"), material("mt_stripe", "#54688A"), material("mt_pillow", "#EFEDE6")
    parts = [slab("body", -0.695, 0.695, -0.945, 0.945, 0, 0.246, tick, bevel=0.045)]
    for z in (0.045, 0.2):
        parts.append(slab(f"pipex{z}", -0.7, 0.7, -0.9, 0.9, z - 0.006, z + 0.006, piping))
        parts.append(slab(f"pipey{z}", -0.65, 0.65, -0.95, 0.95, z - 0.006, z + 0.006, piping))
    # The sheet, in two pieces, leaves the corner at the head's +X side bare.
    parts.append(slab("sheetA", -0.69, 0.69, -0.94, 0.35, 0.236, 0.253, sheet, bevel=0.008))
    parts.append(slab("sheetB", -0.69, 0.12, 0.34, 0.94, 0.236, 0.253, sheet, bevel=0.008))
    parts.append(slab("hangL", -0.7, -0.688, -0.9, 0.9, 0.11, 0.246, sheet))
    parts.append(slab("hangR", 0.688, 0.7, -0.9, 0.3, 0.13, 0.246, sheet))
    parts.append(slab("hangF", -0.64, 0.64, -0.95, -0.938, 0.12, 0.246, sheet))
    parts.append(tube("foldA", (0.12, 0.36, 0.251), (0.12, 0.93, 0.251), 0.008, sheet))
    parts.append(tube("foldB", (0.13, 0.35, 0.251), (0.68, 0.35, 0.251), 0.008, sheet))
    for i in range(5):
        x = 0.21 + i * 0.1
        parts.append(slab(f"stripe{i}", x, x + 0.022, 0.38, 0.9, 0.244, 0.248, stripe))
    parts.append(slab("pillow", -0.56, -0.02, 0.56, 0.88, 0.244, 0.26, pillow, bevel=0.007))
    return parts


def bookshelf():
    """An open shelving run of paperbacks, disc cases and a dead plant: 1.5 wide, 0.3 deep,
    1.8 tall. Wall at -X, open face +X."""
    wood, back = material("bs_wood", "#7A5B3E"), material("bs_back", "#5A422D")
    books = [material(f"bs_book{i}", c) for i, c in enumerate(("#8A3B36", "#35586B", "#C9B27C", "#4F6B47"))]
    disc, pot, stem = material("bs_disc", "#2B2D30"), material("bs_pot", "#A8603F"), material("bs_stem", "#8B6B3A")
    parts = [slab("back", -0.15, -0.138, -0.75, 0.75, 0, 1.8, back)]
    for s in (-1, 1):
        parts.append(slab(f"side{s}", -0.15, 0.15, s * 0.75 - (0.025 if s > 0 else 0), s * 0.75 + (0 if s > 0 else 0.025), 0, 1.8, wood))
    boards = (0.05, 0.47, 0.91, 1.35)
    for i, z in enumerate(boards + (1.8,)):
        parts.append(slab(f"board{i}", -0.14, 0.148, -0.73, 0.73, z - 0.025, z, wood))
    rng = random.Random(7)
    for i, (z, y0, y1) in enumerate([(0.05, -0.72, 0.1), (0.47, -0.3, 0.72), (0.91, -0.72, 0.3), (1.35, -0.72, -0.1)]):
        y, k = y0, 0
        while y < y1:
            w, h = rng.uniform(0.022, 0.045), rng.uniform(0.19, 0.3)
            front = rng.uniform(0.07, 0.11)
            parts.append(slab(f"bk{i}_{k}", -0.11, front, y, y + w - 0.003, z, z + h, books[rng.randrange(4)]))
            y, k = y + w, k + 1
    for i in range(9):                                     # disc cases, stacked flat
        y = 0.32 + rng.uniform(-0.01, 0.01)
        parts.append(slab(f"disc{i}", -0.05, 0.09, y, y + 0.125, 0.05 + i * 0.012, 0.06 + i * 0.012, disc if i % 3 else books[1]))
    parts.append(cyl("pot", 0.075, 0.13, pot, (0, 0.38, 1.415), "z", verts=14))
    for i, (dx, dy, dz) in enumerate([(0.09, -0.16, 0.12), (0.03, 0.17, 0.2), (0.11, 0.06, 0.05), (-0.05, -0.06, 0.24)]):
        mid = (dx * 0.4, 0.38 + dy * 0.45, 1.48 + max(dz, 0.14))
        parts.append(tube(f"stemA{i}", (0, 0.38, 1.47), mid, 0.004, stem, verts=5))
        parts.append(tube(f"stemB{i}", mid, (dx, 0.38 + dy, 1.48 + dz * 0.4), 0.003, stem, verts=5))
        leaf = sphere(f"leaf{i}", 1.0, stem, (dx, 0.38 + dy, 1.48 + dz * 0.4), segs=8)
        leaf.scale = (0.018, 0.03, 0.006)
        parts.append(leaf)
    return parts


def dresser():
    """A dresser with the top drawer out and clothes hanging from it: 0.5 deep by 0.9 wide,
    0.82 tall. Wall at -X, drawers facing +X. The top is flat at 0.82 for what gets put on it."""
    wood, front, knob = material("ds_wood", "#7A5B3E"), material("ds_front", "#8E6D4C"), material("ds_knob", "#C9A968")
    inside = material("ds_inside", "#4A3524")
    red, blue, white = material("ds_red", "#9B4440"), material("ds_blue", "#46638C"), material("ds_white", "#E8E6E0")
    parts = [
        slab("case", -0.25, 0.165, -0.44, 0.44, 0.07, 0.79, wood),
        slab("top", -0.25, 0.185, -0.45, 0.45, 0.785, 0.82, wood, bevel=0.006),
        slab("hole", 0.165, 0.168, -0.41, 0.41, 0.56, 0.765, inside),
    ]
    for sx in (-0.23, 0.13):
        for sy in (-0.42, 0.38):
            parts.append(slab(f"foot{sx}{sy}", sx, sx + 0.04, sy, sy + 0.04, 0, 0.07, inside))
    for i, z in enumerate((0.09, 0.325)):
        parts.append(slab(f"drawer{i}", 0.165, 0.18, -0.415, 0.415, z, z + 0.215, front, bevel=0.003))
        for y in (-0.2, 0.2):
            parts.append(cyl(f"knob{i}{y}", 0.018, 0.022, knob, (0.19, y, z + 0.11), "x", verts=10))
    # The top drawer, out: floor, sides, front, and what is falling out of it.
    parts.append(slab("dfloor", 0.165, 0.232, -0.4, 0.4, 0.57, 0.582, inside))
    for s in (-1, 1):
        parts.append(slab(f"dside{s}", 0.165, 0.232, s * 0.41 - 0.008, s * 0.41 + 0.008, 0.57, 0.715, front))
    parts.append(slab("dfront", 0.228, 0.243, -0.418, 0.418, 0.56, 0.74, front, bevel=0.003))
    for y in (-0.2, 0.2):
        parts.append(cyl(f"dknob{y}", 0.018, 0.012, knob, (0.244, y, 0.65), "x", verts=10))
    parts.append(slab("fold1", 0.17, 0.228, -0.37, -0.05, 0.58, 0.735, blue, bevel=0.022))
    parts.append(slab("fold2", 0.17, 0.228, -0.02, 0.36, 0.58, 0.715, white, bevel=0.022))
    parts.append(slab("over", 0.19, 0.25, 0.02, 0.17, 0.725, 0.752, red, bevel=0.008))
    parts.append(slab("hang", 0.242, 0.25, 0.03, 0.16, 0.38, 0.75, red))
    parts.append(slab("sleeve", 0.242, 0.249, -0.33, -0.27, 0.46, 0.745, blue))
    return parts


# ---- the kitchen wall cabinet and what is in it --------------------------------------------------
# The cabinet is the one piece in the flat with an inside: a hollow case, two doors that are separate
# files so world/walkUpProps.js can swing them, and one file of contents per kitchenCabinet line in
# life/apartmentSearch.js (that row's `stock` names it). Each file is one vertex-colored draw call.
# Wall at -Y, doors at +Y. Contents are built in the case's own frame (origin mid-footprint, z = 0 at
# its underside), so they are never re-centered. Key things go on the LOWER shelf, which is about
# level with a standing eye; anything flat on the upper one cannot be seen.

CAB_W, CAB_D, CAB_H = 1.2, 0.33, 0.7
CAB_T = 0.018                                    # 18 mm board [A]
CAB_LOW, CAB_HIGH = CAB_T, 0.34 + CAB_T          # the two shelf surfaces
CAB_FRONT = CAB_D / 2                            # the case fills the footprint; the doors overlay it


def wall_cabinet():
    """A 1.2 m two-door wall unit, 0.33 deep, 0.7 tall, doors off. [A, walkUpPlan.js's footprint]"""
    case, inner = material("kc_case", "#C7BEAE"), material("kc_inner", "#D9D2C2")
    hw, back, t = CAB_W / 2, -CAB_D / 2, CAB_T
    parts = [
        slab("back", -hw + t, hw - t, back, back + 0.008, t, CAB_H - t, inner),
        slab("bottom", -hw, hw, back, CAB_FRONT, 0, t, case),
        slab("top", -hw, hw, back, CAB_FRONT, CAB_H - t, CAB_H, case),
        slab("sideA", -hw, -hw + t, back, CAB_FRONT, t, CAB_H - t, case),
        slab("sideB", hw - t, hw, back, CAB_FRONT, t, CAB_H - t, case),
        slab("middle", -t / 2, t / 2, back + 0.008, CAB_FRONT, t, CAB_H - t, case),
        slab("shelfA", -hw + t, -t / 2, back + 0.008, CAB_FRONT - 0.01, CAB_HIGH - t, CAB_HIGH, inner),
        slab("shelfB", t / 2, hw - t, back + 0.008, CAB_FRONT - 0.01, CAB_HIGH - t, CAB_HIGH, inner),
    ]
    return parts


def cabinet_door(knob_x):
    """One door, 598 by 696 by 18 mm, with a knob near its opening edge. Built round its own middle
    (not re-centered, or the knob would pull it off). Blender +X is the game's -x, so knob_x +1 is
    the door hinged on the game's +x side. [A]"""
    wood, panel, knob = material("kc_door", "#C7BEAE"), material("kc_panel", "#BDB3A1"), material("kc_knob", "#6F7478")
    return [
        slab("door", -0.299, 0.299, -0.009, 0.009, 0.002, 0.698, wood, bevel=0.003),
        slab("panel", -0.239, 0.239, 0.009, 0.011, 0.06, 0.64, panel),
        cyl("knob", 0.014, 0.022, knob, (0.262 * knob_x, 0.022, 0.09), "y", verts=10),
    ]


def moved(parts, x, y, z, yaw=0.0, lean=0.0):
    """Stand a group built round its own origin at a place, turned and leant back."""
    from mathutils import Euler, Matrix
    bpy.context.view_layer.update()
    m = Matrix.Translation((x, y, z)) @ Euler((lean, 0, yaw)).to_matrix().to_4x4()
    for o in parts:
        o.matrix_world = m @ o.matrix_world
    return parts


def tin(x, y, z, color, r=0.037, h=0.11):
    """A food can with its paper label. [A, a 400 g can is 74 by 110 mm]"""
    steel, label = material("kc_steel", "#B8BCC0"), material("kc_tin", color)
    return [cyl("can", r, h, steel, (x, y, z + h / 2), verts=14),
            cyl("wrap", r + 0.0008, h * 0.72, label, (x, y, z + h / 2), verts=14)]


def carton(x, y, z, w, d, h, color, band, yaw=0.0):
    """A dry-goods box with a band across its face."""
    a, b = material("kc_box", color), material("kc_band", band)
    return moved([slab("box", -w / 2, w / 2, -d / 2, d / 2, 0, h, a),
                  slab("face", -w / 2 + 0.008, w / 2 - 0.008, d / 2, d / 2 + 0.001, h * 0.45, h * 0.72, b)],
                 x, y, z, yaw)


def jar(x, y, z, r, h, body, lid, label="#F2EFE6"):
    a, b, c = material("kc_jar", body), material("kc_lid", lid), material("kc_label", label)
    return [cyl("jar", r, h, a, (x, y, z + h / 2), verts=14),
            cyl("lid", r * 0.86, 0.018, b, (x, y, z + h + 0.009), verts=14),
            cyl("paper", r + 0.0008, h * 0.45, c, (x, y, z + h * 0.48), verts=14)]


def mug(x, y, z, color):
    a, hollow = material("kc_mug", color), material("kc_mughole", "#3A2F28")
    return [cyl("cup", 0.041, 0.095, a, (x, y, z + 0.0475), verts=14),
            cyl("hole", 0.035, 0.002, hollow, (x, y, z + 0.0955), verts=14),
            tube("ha", (x + 0.038, y, z + 0.072), (x + 0.062, y, z + 0.06), 0.006, a, verts=6),
            tube("hb", (x + 0.062, y, z + 0.06), (x + 0.06, y, z + 0.034), 0.006, a, verts=6),
            tube("hc", (x + 0.06, y, z + 0.034), (x + 0.038, y, z + 0.022), 0.006, a, verts=6)]


def plates(x, y, z, n=4):
    a, b = material("kc_plate", "#EFEDE6"), material("kc_rim", "#8FA3B8")
    parts = []
    for i in range(n):
        parts.append(cyl(f"plate{i}", 0.105, 0.007, a, (x, y, z + 0.0035 + i * 0.012), verts=18))
        parts.append(cyl(f"rim{i}", 0.1055, 0.002, b, (x, y, z + 0.006 + i * 0.012), verts=18))
    return parts


def tea_box(x, y, z, yaw=0.0):
    """Half a box of tea: the flap up, one bag hanging over the edge by its string."""
    green, leaf, paper, tag = material("kc_tea", "#3F7A55"), material("kc_leaf", "#D9C36A"), \
        material("kc_bag", "#E5D7B5"), material("kc_tag", "#C83A3A")
    flap = slab("flap", -0.065, 0.065, -0.002, 0.002, 0, 0.066, green)
    flap.location, flap.rotation_euler = (0, -0.052, 0.098), (math.radians(20), 0, 0)
    parts = [slab("body", -0.065, 0.065, -0.035, 0.035, 0, 0.08, green),
             slab("face", -0.05, 0.05, 0.035, 0.036, 0.025, 0.06, leaf), flap,
             slab("bagA", -0.045, -0.005, -0.012, -0.004, 0.06, 0.102, paper),
             slab("bagB", -0.002, 0.038, 0.006, 0.014, 0.06, 0.094, paper),
             tube("string", (0.042, 0.01, 0.082), (0.044, 0.04, 0.035), 0.0012, paper, verts=4),
             slab("tag", 0.033, 0.055, 0.039, 0.041, 0.012, 0.036, tag)]
    return moved(parts, x, y, z, yaw)


def stock_cough_and_tea():
    """"Cough syrup, a pack of antihistamines, half a box of tea. Nothing else.\""""
    amber, label, white, blue = material("kc_syrup", "#7A3A14"), material("kc_syruplabel", "#D8574A"), \
        material("kc_pack", "#EFEDE6"), material("kc_packblue", "#2C5FA8")
    x, y, z = -0.2, 0.06, CAB_LOW
    parts = [cyl("bottle", 0.031, 0.11, amber, (x, y, z + 0.055), verts=16),
             cyl("neck", 0.013, 0.022, amber, (x, y, z + 0.121), verts=10),
             cyl("cap", 0.017, 0.022, white, (x, y, z + 0.141), verts=10),
             cyl("syruplabel", 0.0318, 0.055, label, (x, y, z + 0.052), verts=16)]
    parts += moved([slab("pack", -0.055, 0.055, -0.014, 0.014, 0, 0.066, white),
                    slab("stripe", -0.055, 0.055, 0.014, 0.015, 0.036, 0.056, blue)], -0.32, 0.07, z, 0.15)
    parts += tea_box(0.25, 0.05, z, -0.2)
    return parts


def stock_salt_substitute():
    """"A tub of salt substitute at the front of the shelf ... Three quarters gone.\""""
    clear, salt, red, stripe = material("kc_clear", "#C9D3D8"), material("kc_salt", "#FBFAF5"), \
        material("kc_saltcap", "#C8312B"), material("kc_saltband", "#2C5FA8")
    x, y, z = -0.2, 0.095, CAB_LOW
    parts = [cyl("fill", 0.044, 0.038, salt, (x, y, z + 0.019), verts=18),
             cyl("empty", 0.0435, 0.114, clear, (x, y, z + 0.095), verts=18),
             cyl("band", 0.0445, 0.034, stripe, (x, y, z + 0.11), verts=18),
             cyl("cap", 0.041, 0.024, red, (x, y, z + 0.164), verts=18)]
    parts += tin(-0.38, -0.05, z, "#8A3B36") + tin(-0.09, -0.07, z, "#4F6B47")
    parts += jar(0.2, -0.03, z, 0.04, 0.12, "#6B4A2E", "#B8BCC0") + mug(0.36, 0.03, z, "#35586B")
    parts += plates(-0.3, -0.02, CAB_HIGH) + mug(0.25, 0.02, CAB_HIGH, "#E8E6E0")
    return parts


def stock_empty_inhalers():
    """"Three more inhalers pushed to the back of the shelf. All of them rattle empty.\""""
    z = CAB_LOW
    parts = []
    # Turned side on, so the L of the actuator reads.
    for x, yaw in ((-0.32, 1.35), (-0.23, 1.75), (-0.14, 1.2)):
        parts += moved(inhaler(), x, -0.09, z, yaw)
    parts += mug(-0.47, 0.04, z, "#C9B27C") + jar(0.22, -0.03, z, 0.04, 0.12, "#6B4A2E", "#4F6B47")
    parts += carton(0.38, -0.04, z, 0.09, 0.05, 0.17, "#C9B27C", "#8A3B36")
    parts += plates(0.28, -0.01, CAB_HIGH)
    return parts


def stock_tea_soup_crackers():
    """"Tea, soup tins, a box of crackers.\""""
    z = CAB_LOW
    parts = tea_box(-0.4, 0.03, z, 0.2)
    for i, x in enumerate((-0.24, -0.155, -0.07)):
        parts += tin(x, 0.02 - 0.03 * (i % 2), z, "#B5452F")
    parts += carton(0.2, -0.02, z, 0.17, 0.06, 0.22, "#D9A441", "#8A3B36", -0.1)
    parts += mug(0.42, 0.04, CAB_HIGH, "#E8E6E0") + mug(0.3, -0.03, CAB_HIGH, "#35586B")
    return parts


def stock_tea_honey_lemon():
    """"Tea, a jar of honey, a box of lemon sachets.\""""
    z = CAB_LOW
    lemon = material("kc_lemon", "#F2D13C")
    parts = tea_box(-0.34, 0.04, z, 0.15) + jar(-0.14, 0.04, z, 0.038, 0.095, "#D08A1E", "#E3B23C")
    parts += carton(0.2, 0.0, z, 0.1, 0.055, 0.14, "#EFEDE6", "#4F6B47", -0.15)
    parts.append(cyl("lemon", 0.028, 0.002, lemon, (0.2, 0.031, z + 0.04), "y", verts=16))
    parts += mug(0.38, 0.02, z, "#8A3B36")
    return parts


def stock_tins_flour_stock():
    """"Tins, a bag of flour, a half-used box of stock cubes.\""""
    z = CAB_LOW
    paper, red, gold = material("kc_flour", "#E6DCC4"), material("kc_flourband", "#A8423A"), \
        material("kc_cube", "#D8A531")
    parts = []
    for x, c in ((-0.45, "#4F6B47"), (-0.36, "#B5452F"), (-0.405, "#35586B")):
        parts += tin(x, -0.02 if c != "#35586B" else 0.075, z, c)
    parts += [slab("flour", -0.245, -0.125, -0.07, 0.03, z, z + 0.17, paper, bevel=0.015),
              slab("fold", -0.235, -0.135, -0.045, 0.005, z + 0.165, z + 0.2, paper, bevel=0.006),
              slab("flourband", -0.23, -0.14, 0.03, 0.031, z + 0.06, z + 0.11, red)]
    # An open box of stock cubes: a floor, a back, two ends, a low front, and what is left.
    yellow = material("kc_stockbox", "#E5C02E")
    box_ = [slab("floor", -0.07, 0.07, -0.035, 0.035, 0, 0.004, yellow),
            slab("rear", -0.07, 0.07, -0.035, -0.031, 0, 0.055, yellow),
            slab("front", -0.07, 0.07, 0.031, 0.035, 0, 0.032, yellow),
            slab("endA", -0.07, -0.066, -0.035, 0.035, 0, 0.055, yellow),
            slab("endB", 0.066, 0.07, -0.035, 0.035, 0, 0.055, yellow),
            slab("print", -0.05, 0.05, 0.035, 0.036, 0.007, 0.025, red)]
    for i, (cx, cz) in enumerate([(-0.047, 0.004), (-0.015, 0.004), (0.017, 0.004), (-0.047, 0.03), (-0.015, 0.03)]):
        box_.append(slab(f"cube{i}", cx - 0.0135, cx + 0.0135, -0.026, 0.02, cz, cz + 0.024, gold, bevel=0.003))
    parts += moved(box_, 0.2, 0.06, z, -0.15)
    for x, c in ((-0.3, "#8A3B36"), (-0.21, "#D9A441")):
        parts += tin(x, -0.03, CAB_HIGH, c)
    return parts


def stock_tins_coffee():
    """"Shelves of tins and a jar of coffee.\""""
    colors = ("#B5452F", "#4F6B47", "#35586B", "#D9A441", "#8A3B36")
    parts = jar(0.17, 0.05, CAB_LOW, 0.045, 0.13, "#3A2416", "#B5452F", "#D9A441")
    for i, x in enumerate((-0.48, -0.39, -0.3, -0.21, -0.12, 0.3, 0.39, 0.48)):
        parts += tin(x, -0.02 + 0.03 * (i % 2), CAB_LOW, colors[i % 5])
    for i, x in enumerate((-0.45, -0.36, -0.27, 0.13, 0.22)):
        parts += tin(x, 0.01, CAB_HIGH, colors[(i + 2) % 5])
    return parts


def stock_soup_crackers():
    """"Tinned soup and crackers, most of it unopened.\""""
    z = CAB_LOW
    parts = []
    for x in (-0.44, -0.355, -0.27, -0.185):
        parts += tin(x, 0.02, z, "#B5452F") + tin(x, 0.02, z + 0.111, "#B5452F")
    parts += carton(0.14, -0.01, z, 0.16, 0.06, 0.21, "#D9A441", "#35586B")
    parts += carton(0.33, 0.0, z, 0.16, 0.06, 0.21, "#D9A441", "#35586B", 0.12)
    return parts


def stock_test_kits():
    """"Three test kits on the shelf, two of them used and face up." The two used cassettes are
    propped to face the room (flat at eye height they could not be seen), each with both lines."""
    z = CAB_LOW
    white, well, red = material("kc_cassette", "#F7F6F2"), material("kc_window", "#D3D0C8"), \
        material("kc_line", "#B8263A")
    parts = carton(-0.34, -0.03, z, 0.13, 0.06, 0.17, "#EFEDE6", "#2C5FA8", 0.1)   # the unused one
    for x, yaw in ((-0.19, -0.1), (-0.11, 0.18)):
        cassette = [slab("cass", -0.012, 0.012, -0.004, 0.004, 0, 0.085, white, bevel=0.002),
                    slab("window", -0.006, 0.006, 0.004, 0.0046, 0.037, 0.07, well),
                    slab("lineC", -0.006, 0.006, 0.0046, 0.0052, 0.058, 0.062, red),
                    slab("lineT", -0.006, 0.006, 0.0046, 0.0052, 0.045, 0.049, red),
                    cyl("sample", 0.0055, 0.001, well, (0, 0.0045, 0.018), "y", verts=10)]
        parts += moved(cassette, x, 0.07, z + 0.002, yaw, math.radians(22))
        # A small stand of tissue packet behind, which is what it is leaning on.
        parts += carton(x, 0.028, z, 0.05, 0.03, 0.05, "#8FA3B8", "#EFEDE6", yaw)
    parts += mug(0.22, 0.02, z, "#35586B") + plates(0.3, -0.01, CAB_HIGH)
    return parts


def stock_tins_rice():
    """"Shelves of tins and a bag of rice.\""""
    z = CAB_LOW
    bag, band = material("kc_rice", "#F2EFE6"), material("kc_riceband", "#3C567C")
    colors = ("#4F6B47", "#B5452F", "#D9A441", "#35586B")
    parts = [slab("rice", 0.1, 0.26, -0.06, 0.05, z, z + 0.18, bag, bevel=0.025),
             slab("neck", 0.13, 0.23, -0.025, 0.015, z + 0.175, z + 0.215, bag, bevel=0.008),
             slab("riceband", 0.115, 0.245, 0.05, 0.051, z + 0.06, z + 0.12, band)]
    for i, x in enumerate((-0.45, -0.36, -0.27, -0.18, 0.37, 0.46)):
        parts += tin(x, 0.03 * (i % 2), z, colors[i % 4])
    for i, x in enumerate((-0.42, -0.33, -0.24, 0.15, 0.24, 0.33)):
        parts += tin(x, 0.0, CAB_HIGH, colors[(i + 1) % 4])
    return parts


def stock_plain():
    """A call with nothing written about this cabinet: crockery, a cereal box, two tins."""
    z = CAB_LOW
    parts = mug(-0.42, 0.04, z, "#E8E6E0") + mug(-0.3, -0.01, z, "#35586B") + plates(-0.14, -0.01, z)
    parts += carton(0.18, -0.03, z, 0.19, 0.07, 0.27, "#B5452F", "#F2EFE6", -0.08)
    parts += tin(0.36, 0.03, z, "#4F6B47") + tin(0.45, -0.02, z, "#D9A441")
    parts += plates(0.3, 0.0, CAB_HIGH, 2)
    return parts


# ---- the mirrored medicine cabinet over the basin ----------------------------------------------
# Same arrangement as the kitchen unit: a hollow case, its door a separate file the game swings, and
# one file of contents per mirrorCabinet line. What that line names goes on the MIDDLE shelf, which
# is about level with a standing eye; toiletries fill the other two.

MC_W, MC_D, MC_H = 0.44, 0.16, 0.6
MC_T = 0.012
MC_LOW, MC_MID, MC_HIGH = MC_T, 0.212, 0.412    # the three surfaces things stand on


def med_cabinet():
    """A 440 by 160 by 600 mm single-door wall cabinet, door off. [A, walkUpPlan.js's footprint]"""
    case, inner = material("mc_case", "#D9DEE0"), material("mc_inner", "#EDF0F1")
    hw, back, front, t = MC_W / 2, -MC_D / 2, MC_D / 2, MC_T
    return [
        slab("back", -hw + t, hw - t, back, back + 0.006, t, MC_H - t, inner),
        slab("bottom", -hw, hw, back, front, 0, t, case),
        slab("top", -hw, hw, back, front, MC_H - t, MC_H, case),
        slab("sideA", -hw, -hw + t, back, front, t, MC_H - t, case),
        slab("sideB", hw - t, hw, back, front, t, MC_H - t, case),
        slab("shelfA", -hw + t, hw - t, back + 0.006, front - 0.008, MC_MID - 0.008, MC_MID, inner),
        slab("shelfB", -hw + t, hw - t, back + 0.006, front - 0.008, MC_HIGH - 0.008, MC_HIGH, inner),
    ]


def med_cabinet_door():
    """The mirrored door, 436 by 596 by 18 mm, pull on its opening edge. The "mirror" is flat color
    with two glints: a real reflection costs a second render of the room, which a phone cannot
    spare. Hinged on the game's -x side, which is Blender +X, so the pull is at -X."""
    frame, glass, glint = material("mc_frame", "#D9DEE0"), material("mc_glass", "#A9C0CC"), \
        material("mc_glint", "#E4EFF4")
    parts = [slab("door", -0.218, 0.218, -0.009, 0.009, 0.002, 0.598, frame, bevel=0.003),
             slab("glass", -0.2, 0.2, 0.009, 0.01, 0.02, 0.58, glass),
             slab("pull", -0.214, -0.202, 0.009, 0.022, 0.06, 0.13, material("mc_pull", "#6F7478"))]
    for x, z, length in ((0.045, 0.43, 0.2), (0.0, 0.39, 0.11)):
        parts.append(tube("glint", (x - length * 0.3, 0.0103, z - length / 2), (x + length * 0.3, 0.0103, z + length / 2),
                          0.0022, glint, verts=4))
    return parts


def vial(x, y, z, scale=1.0, cap=True, label="#F2EFE6", band=None):
    """An amber pharmacy vial, 38 by 86 mm at scale 1. [A, pill_bottle above]"""
    r, h = 0.019 * scale, 0.072 * scale
    parts = [cyl("vial", r, h, material("mc_amber", "#E0A84C"), (x, y, z + h / 2), verts=12),
             cyl("vlabel", r + 0.0006, h * 0.52, material("mc_label", label), (x, y, z + h * 0.45), verts=12)]
    if band:
        parts.append(cyl("vband", r + 0.001, h * 0.14, material("mc_band", band), (x, y, z + h * 0.62), verts=12))
    if cap:
        parts.append(cyl("vcap", r * 1.05, 0.012 * scale, material("mc_cap", "#F4F3EE"), (x, y, z + h + 0.006 * scale), verts=12))
    return parts


def med_box(x, y, z, color, band, w=0.085, h=0.055, opened=False, yaw=0.0):
    """A supermarket tablet box, face to the room; opened, its end flap stands up and a strip shows."""
    a, b = material("mc_box", color), material("mc_boxband", band)
    parts = [slab("mbox", -w / 2, w / 2, -0.016, 0.016, 0, h, a),
             slab("mface", -w / 2 + 0.006, w / 2 - 0.006, 0.016, 0.017, h * 0.35, h * 0.68, b)]
    if opened:
        parts += [slab("flap", -w / 2, -w / 2 + 0.003, -0.016, 0.016, h, h + 0.028, a),
                  slab("strip", -w / 2 + 0.008, -w / 2 + 0.048, -0.004, 0.0, h - 0.004, h + 0.03,
                       material("mc_foil", "#B8BCC0"))]
    return moved(parts, x, y, z, yaw)


def paste_tube(x, y, z, color, cap="#F4F3EE", yaw=0.3):
    """A squeezed tube lying down: flat at the crimp, round at the cap."""
    a = material("mc_tube", color)
    return moved([slab("crimp", -0.07, -0.02, -0.022, 0.022, 0, 0.008, a, bevel=0.002),
                  cyl("tbody", 0.015, 0.085, a, (0.022, 0, 0.015), "x", verts=10),
                  cyl("tcap", 0.01, 0.018, material("mc_tcap", cap), (0.073, 0, 0.015), "x", verts=8)],
                 x, y, z, yaw)


def toiletries():
    """What every bathroom cabinet holds, kept off the middle shelf."""
    cup, white, blue, green = material("mc_cup", "#7FA7B8"), material("mc_white", "#F4F3EE"), \
        material("mc_blue", "#2C5FA8"), material("mc_green", "#3F9A72")
    parts = [cyl("cup", 0.032, 0.085, cup, (-0.15, 0.0, MC_LOW + 0.0425), verts=12),
             tube("brushA", (-0.157, 0, MC_LOW + 0.05), (-0.176, -0.01, MC_LOW + 0.17), 0.0045, blue, verts=5),
             tube("brushB", (-0.143, 0, MC_LOW + 0.05), (-0.125, 0.008, MC_LOW + 0.168), 0.0045, green, verts=5)]
    parts += paste_tube(0.02, 0.01, MC_LOW, "#E8E6E0", "#C8312B")
    parts += [cyl("soap", 0.028, 0.12, material("mc_can", "#35586B"), (0.155, -0.02, MC_HIGH + 0.06), verts=12),
              cyl("soapcap", 0.022, 0.022, white, (0.155, -0.02, MC_HIGH + 0.131), verts=12),
              cyl("swabs", 0.036, 0.06, white, (-0.14, -0.01, MC_HIGH + 0.03), verts=14),
              cyl("swablid", 0.037, 0.008, blue, (-0.14, -0.01, MC_HIGH + 0.064), verts=14)]
    return parts


def med_oxycodone():
    """"A pharmacy bottle in his name: oxycodone 5 mg ... Four left.\""""
    return vial(0.0, 0.035, MC_MID, 1.15)


def med_sevelamer():
    """"A pharmacy bottle: sevelamer ... nearly full.\" A large white-capped bottle."""
    return vial(0.0, 0.025, MC_MID, 1.7)


def med_prednisone():
    """"A prednisone pack with four days punched out, and azithromycin dispensed on Tuesday.\""""
    foil, pill, hole = material("mc_pack", "#C9CDD1"), material("mc_pill", "#F4F3EE"), material("mc_hole", "#4A4D50")
    pack = [slab("pack", -0.05, 0.05, -0.003, 0.003, 0, 0.095, foil, bevel=0.002)]
    for i in range(3):
        for k in range(4):
            gone = i == 2 or (i == 1 and k == 3)    # the first days, off the top
            pack.append(cyl("dose", 0.008, 0.002, hole if gone else pill,
                            (-0.033 + 0.022 * k, 0.0038, 0.02 + 0.027 * i), "y", verts=8))
    return moved(pack, -0.06, 0.03, MC_MID, 0.1, math.radians(12)) + vial(0.075, 0.03, MC_MID)


def med_digoxin():
    """"Digoxin, dispensed eight days ago, and the cap is not on it.\""""
    cap, pill = material("mc_cap", "#F4F3EE"), material("mc_tab", "#F2D9A8")
    parts = vial(-0.01, 0.03, MC_MID, cap=False)
    parts.append(cyl("mouth", 0.0165, 0.002, material("mc_hole", "#4A3018"), (-0.01, 0.03, MC_MID + 0.0725), verts=12))
    parts.append(cyl("offcap", 0.02, 0.012, cap, (0.055, 0.045, MC_MID + 0.006), verts=12))
    for x, y in ((0.025, 0.055), (0.04, 0.025), (-0.045, 0.058)):
        parts.append(cyl("tab", 0.0055, 0.004, pill, (x, y, MC_MID + 0.002), verts=8))
    return parts


def med_painkillers():
    """"Paracetamol and ibuprofen, both boxes open on the shelf ... Nothing prescription.\""""
    return med_box(-0.065, 0.03, MC_MID, "#F4F3EE", "#2C5FA8", opened=True, yaw=0.12) \
        + med_box(0.055, 0.035, MC_MID, "#F4F3EE", "#C8312B", opened=True, yaw=-0.18)


def med_pharmacy_bag():
    """"A pharmacy bag at the back of the shelf, stapled shut, her name and a date on the label.\""""
    paper, white, ink, steel = material("mc_bag", "#C8A876"), material("mc_label", "#F4F3EE"), \
        material("mc_ink", "#2B2F33"), material("mc_staple", "#B8BCC0")
    return [slab("bag", -0.065, 0.065, -0.055, -0.015, MC_MID, MC_MID + 0.13, paper, bevel=0.008),
            slab("fold", -0.065, 0.065, -0.036, -0.012, MC_MID + 0.118, MC_MID + 0.15, paper, bevel=0.003),
            slab("staple", -0.012, 0.012, -0.012, -0.011, MC_MID + 0.132, MC_MID + 0.137, steel),
            slab("label", -0.045, 0.045, -0.015, -0.014, MC_MID + 0.04, MC_MID + 0.095, white),
            slab("name", -0.035, 0.025, -0.014, -0.0134, MC_MID + 0.074, MC_MID + 0.082, ink),
            slab("date", -0.035, 0.0, -0.014, -0.0134, MC_MID + 0.054, MC_MID + 0.06, ink)]


def med_ibuprofen_gel():
    """"Ibuprofen from the supermarket and a tube of gel squeezed from the middle.\""""
    return med_box(-0.07, 0.03, MC_MID, "#F4F3EE", "#C8312B", opened=True, yaw=0.15) \
        + paste_tube(0.07, 0.03, MC_MID, "#2F8F6B", yaw=-0.35)


def med_oncology():
    """"Ondansetron and oxycodone, both from an oncology pharmacy ...\" The same label on both."""
    return vial(-0.04, 0.035, MC_MID, band="#7A4FA0") + vial(0.04, 0.03, MC_MID, band="#7A4FA0")


def med_amlodipine():
    """"Paracetamol, a cough linctus, and one bottle with a pharmacy label on it: amlodipine ...\""""
    syrup, white = material("mc_syrup", "#7A3A14"), material("mc_white", "#F4F3EE")
    parts = med_box(-0.105, 0.025, MC_MID, "#F4F3EE", "#2C5FA8", yaw=0.1)
    parts += [cyl("linctus", 0.028, 0.105, syrup, (0.0, 0.02, MC_MID + 0.0525), verts=12),
              cyl("llabel", 0.0287, 0.05, material("mc_llabel", "#D8574A"), (0.0, 0.02, MC_MID + 0.05), verts=12),
              cyl("neck", 0.012, 0.02, syrup, (0.0, 0.02, MC_MID + 0.115), verts=8),
              cyl("lcap", 0.015, 0.02, white, (0.0, 0.02, MC_MID + 0.133), verts=8)]
    return parts + vial(0.09, 0.035, MC_MID)


def med_old_oxycodone():
    """"Oxycodone from a shoulder repair ... Nothing beside it for the constipation.\" Alone."""
    return vial(0.09, 0.02, MC_MID)


def med_plain():
    """A call with nothing written about this cabinet: a plaster box and a bottle of mouthwash."""
    parts = med_box(-0.07, 0.0, MC_MID, "#D9A441", "#F4F3EE", h=0.07, yaw=0.08)
    parts += [cyl("wash", 0.03, 0.12, material("mc_wash", "#4FA8B8"), (0.08, -0.01, MC_MID + 0.06), verts=12),
              cyl("washcap", 0.018, 0.025, material("mc_white", "#F4F3EE"), (0.08, -0.01, MC_MID + 0.132), verts=10)]
    return parts


MED_STOCK = {
    f"medcab_{key}": (lambda fn: lambda: fn() + toiletries())(fn) for key, fn in {
        "oxycodone": med_oxycodone, "sevelamer": med_sevelamer, "prednisone": med_prednisone,
        "digoxin": med_digoxin, "painkillers": med_painkillers, "pharmacyBag": med_pharmacy_bag,
        "ibuprofenGel": med_ibuprofen_gel, "oncology": med_oncology, "amlodipine": med_amlodipine,
        "oldOxycodone": med_old_oxycodone, "plain": med_plain}.items()
}


# Built where they stand in the case, not centered on their own footprint.
STOCK = {
    "cabinet_coughAndTea": stock_cough_and_tea, "cabinet_saltSubstitute": stock_salt_substitute,
    "cabinet_emptyInhalers": stock_empty_inhalers, "cabinet_teaSoupCrackers": stock_tea_soup_crackers,
    "cabinet_teaHoneyLemon": stock_tea_honey_lemon, "cabinet_tinsFlourStock": stock_tins_flour_stock,
    "cabinet_tinsCoffee": stock_tins_coffee, "cabinet_soupCrackers": stock_soup_crackers,
    "cabinet_testKits": stock_test_kits, "cabinet_tinsRice": stock_tins_rice, "cabinet_plain": stock_plain,
}


FURNITURE = {
    "mailboxes": mailboxes, "stroller": stroller, "milkCrate": milk_crate, "dryingRack": drying_rack,
    "laundryBasket": laundry_basket, "mattress": bare_mattress, "bookshelf": bookshelf, "dresser": dresser,
    "wallCabinet": wall_cabinet, "cabinetDoorL": lambda: cabinet_door(-1),
    "cabinetDoorR": lambda: cabinet_door(1), **STOCK,
    "medCabinet": med_cabinet, "medCabinetDoor": med_cabinet_door, **MED_STOCK,
}


# Placed by the game in another piece's frame, so their own origin is kept.
IN_PLACE = {*STOCK, *MED_STOCK, "cabinetDoorL", "cabinetDoorR", "medCabinetDoor"}


def bake_colors(obj):
    """Fold every material's color into the vertices and leave one material, so one draw call."""
    colors = [m.diffuse_color[:3] for m in obj.data.materials]   # sRGB, as material() stored it
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    attr = obj.data.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    for poly in obj.data.polygons:
        r, g, b = (lin(c) for c in colors[poly.material_index])
        for li in poly.loop_indices:
            attr.data[li].color = (r, g, b, 1)
    one = bpy.data.materials.new("furniture")
    one.use_nodes = True
    nt = one.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.7
    node = nt.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "Col"
    nt.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    obj.data.materials.clear()
    obj.data.materials.append(one)
    for poly in obj.data.polygons:
        poly.material_index = 0


PROPS = {
    "syringe": syringe, "pillBottle": pill_bottle, "spoon": spoon, "lighter": lighter,
    "foilSquare": foil_square, "phone": phone, "receipt": receipt, "blisterCard": blister_card,
    "inhaler": inhaler, "takeoutBox": takeout_box, "paperFold": paper_fold,
    "backpack": backpack, "smallTable": small_table, **FURNITURE,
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
    if name not in IN_PLACE:
        for v in obj.data.vertices:
            v.co = (v.co[0] + shift[0], v.co[1] + shift[1], v.co[2] + shift[2])
    if name in FURNITURE:
        bake_colors(obj)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"{name}.glb")
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True,
                              export_texcoords=name not in FURNITURE)
    print(f"[clue] {name}: triangles={tris} bytes={os.path.getsize(path)}")


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    # `python3 clue_props.py name...` as well as `blender -b -P clue_props.py -- name...`.
    argv = argv or ([] if bpy.app.binary_path.endswith("blender") else sys.argv[1:])
    wanted = [a for a in argv if not a.startswith("-")] or list(PROPS)
    for n in wanted:
        build(n, PROPS[n])
