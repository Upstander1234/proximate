# Procedural 3D person, second pass. Spec: src/assets/characters/people3d.md
#   blender -b -P tools/blender/person.py -- --build a|b [--preview out.png]
# Blender frame: meters, Z up, facing -Y, feet on z = 0. The person's left is +X.
#
# Style references (shape and proportion only, nothing traced or imported): the game's own 2D avatar
# base (public/avatars/base/base.webp, about 7 heads tall, slim, pointed chin, mid-size eyes with a
# colored iris and a highlight) and the CC0 AllAnime portrait pack (tools/avatar/refs/allanime,
# opengameart.org/node/120464: chunky pointed bangs, large eyes set at mid-head, small mouth).
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import export, finish, join, material, preview, reset_scene  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None
BUILD = argv[argv.index("--build") + 1] if "--build" in argv else "a"
assert BUILD in ("a", "b")
OUT = os.path.join(ROOT, "public", "models", f"person_{BUILD}.glb")
FEM = BUILD == "b"
S = 1.0 if not FEM else 1.65 / 1.75   # build a 1.75 m, build b 1.65 m

scene = reset_scene()
P = {k: material(f"P_{k}", c) for k, c in (
    ("Skin", "#F1C9A8"), ("Hair", "#3A2A24"), ("Top", "#5B7FA6"), ("Bottom", "#3A4150"), ("Shoes", "#2A2A2E"),
    ("EyeWhite", "#FBFAF6"), ("Iris", "#4C8A6A"), ("Pupil", "#1A1620"), ("EyeHi", "#FFFFFF"),
    ("Lash", "#241C1E"), ("Mouth", "#B8656A"))}


def z(v):
    return v * S


def loft(name, rings, mat, segs=16, cap_top=True, cap_bottom=True):
    """Vertical loft through elliptical rings (z, rx, ry, cx, cy), bottom to top."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    loops = []
    for (rz, rx, ry, cx, cy) in rings:
        loops.append([bm.verts.new((cx + rx * math.cos(2 * math.pi * i / segs), cy + ry * math.sin(2 * math.pi * i / segs), rz))
                      for i in range(segs)])
    for a, b in zip(loops, loops[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom:
        bm.faces.new(list(reversed(loops[0])))
    if cap_top:
        bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    finish(o, mat)
    sub = o.modifiers.new("Sub", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.shade_smooth()
    return o


def blob(name, loc, scale, mat, segs=14, rings=8, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    finish(o, mat)
    bpy.ops.object.shade_smooth()
    return o


def clump(name, root, tip, width, depth, mat, segs=8):
    """A hair clump: a flattened cone from root to a pointed tip."""
    root, tip = Vector(root), Vector(tip)
    d = tip - root
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=1, radius2=0, depth=1, location=(0, 0, 0))
    o = bpy.context.active_object
    o.name = name
    o.scale = (width, depth, d.length)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # Cone runs -0.5..0.5 along local Z: base at -0.5 * length. Point it from root to tip.
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    o.location = root + d / 2
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
    finish(o, mat)
    bpy.ops.object.shade_smooth()
    return o


def parent(child, par):
    child.parent = par
    child.matrix_parent_inverse = par.matrix_world.inverted()


def set_origin(o, p):
    # origin_set acts on the selection, not the active object: select only o.
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.context.scene.cursor.location = p
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")


# ---- proportions ---------------------------------------------------------
HIP_Z, WAIST_Z, CHEST_Z, SHO_Z, NECK_Z = z(0.93), z(1.08), z(1.25), z(1.44), z(1.50)
HEAD_C = z(1.625)                  # eye level
HR = z(0.100)                      # head half-width scale
SH = z(0.175 if FEM else 0.195)    # shoulder joint half-width

# ---- torso ---------------------------------------------------------------
if FEM:
    pelvis_r = [(z(0.84), z(0.09), z(0.085), 0, 0), (z(0.93), z(0.175), z(0.115), 0, 0.005), (WAIST_Z + z(0.05), z(0.115), z(0.083), 0, 0)]
    chest_r = [(WAIST_Z - z(0.05), z(0.125), z(0.085), 0, 0), (z(1.18), z(0.135), z(0.095), 0, 0), (CHEST_Z, z(0.150), z(0.110), 0, -0.01),
               (z(1.35), z(0.155), z(0.100), 0, 0), (SHO_Z, z(0.165), z(0.075), 0, 0.005), (NECK_Z - z(0.02), z(0.055), z(0.05), 0, 0.005)]
else:
    pelvis_r = [(z(0.84), z(0.09), z(0.085), 0, 0), (z(0.93), z(0.160), z(0.105), 0, 0), (WAIST_Z + z(0.05), z(0.135), z(0.093), 0, 0)]
    chest_r = [(WAIST_Z - z(0.05), z(0.145), z(0.095), 0, 0), (z(1.18), z(0.150), z(0.105), 0, 0), (CHEST_Z, z(0.165), z(0.115), 0, -0.005),
               (z(1.35), z(0.180), z(0.105), 0, 0), (SHO_Z, z(0.190), z(0.080), 0, 0.005), (NECK_Z - z(0.02), z(0.062), z(0.056), 0, 0.005)]
hips = loft("Hips", pelvis_r, P["Bottom"])
set_origin(hips, (0, 0, HIP_Z))
spine = loft("Spine", chest_r, P["Top"])
if FEM:
    parts = [spine] + [blob(f"Bust_{sx}", (sx * z(0.062), z(-0.072), z(1.27)), (z(0.052), z(0.042), z(0.048)), P["Top"], 12, 8) for sx in (-1, 1)]
    spine = join("Spine", parts)
set_origin(spine, (0, 0, WAIST_Z))
parent(spine, hips)
neck = loft("Neck", [(NECK_Z - z(0.08), z(0.045), z(0.045), 0, 0.005), (HEAD_C - z(0.07), z(0.040), z(0.042), 0, 0.01)], P["Skin"], 12)
set_origin(neck, (0, 0, NECK_Z - z(0.03)))
parent(neck, spine)

# ---- head: pointed chin, full cranium -------------------------------------
c = HEAD_C
head_r = [(c - HR * 1.20, HR * 0.10, HR * 0.10, 0, -HR * 0.55), (c - HR * 1.05, HR * 0.38, HR * 0.40, 0, -HR * 0.40),
          (c - HR * 0.75, HR * 0.70, HR * 0.78, 0, -HR * 0.18), (c - HR * 0.35, HR * 0.86, HR * 0.95, 0, -HR * 0.05),
          (c, HR * 0.92, HR * 1.02, 0, 0), (c + HR * 0.40, HR * 0.93, HR * 1.05, 0, HR * 0.04),
          (c + HR * 0.80, HR * 0.78, HR * 0.92, 0, HR * 0.06), (c + HR * 1.10, HR * 0.45, HR * 0.55, 0, HR * 0.05),
          (c + HR * 1.22, HR * 0.05, HR * 0.05, 0, HR * 0.04)]
feats = [loft("Skull", head_r, P["Skin"], 18)]
face_y = -HR * 0.98
for sx in (-1, 1):
    ex = sx * HR * 0.40
    turn = (0, 0, -sx * math.radians(22))            # follow the face's curvature
    ey = face_y + HR * 0.06
    feats.append(blob(f"EyeWhite_{sx}", (ex, ey, c), (HR * 0.20, HR * 0.03, HR * 0.17), P["EyeWhite"], 12, 6, turn))
    feats.append(blob(f"Iris_{sx}", (ex - sx * HR * 0.01, ey - HR * 0.022, c - HR * 0.01), (HR * 0.12, HR * 0.02, HR * 0.155), P["Iris"], 12, 6, turn))
    feats.append(blob(f"Pupil_{sx}", (ex - sx * HR * 0.01, ey - HR * 0.036, c - HR * 0.02), (HR * 0.055, HR * 0.012, HR * 0.08), P["Pupil"], 10, 6, turn))
    feats.append(blob(f"EyeHi_{sx}", (ex + sx * HR * 0.03, ey - HR * 0.046, c + HR * 0.06), (HR * 0.035, HR * 0.01, HR * 0.04), P["EyeHi"], 8, 5, turn))
    feats.append(blob(f"Lash_{sx}", (ex, ey - HR * 0.02, c + HR * 0.15), (HR * 0.23, HR * 0.03, HR * 0.035), P["Lash"], 10, 5,
                      (0, sx * math.radians(-8), -sx * math.radians(22))))
    feats.append(blob(f"Brow_{sx}", (ex, ey - HR * 0.02, c + HR * 0.30), (HR * 0.19, HR * 0.025, HR * 0.025), P["Hair"], 8, 5,
                      (0, sx * math.radians(6), -sx * math.radians(22))))
    feats.append(blob(f"Ear_{sx}", (sx * HR * 0.90, HR * 0.08, c - HR * 0.12), (HR * 0.09, HR * 0.15, HR * 0.24), P["Skin"], 10, 6))
feats.append(blob("Nose", (0, face_y - HR * 0.01, c - HR * 0.36), (HR * 0.05, HR * 0.05, HR * 0.08), P["Skin"], 8, 6))
feats.append(blob("Mouth", (0, -HR * 0.95, c - HR * 0.68), (HR * 0.14, HR * 0.02, HR * 0.022), P["Mouth"], 10, 5))
head = join("Head", feats)
set_origin(head, (0, 0, HEAD_C - z(0.07)))
parent(head, neck)


# ---- hair -----------------------------------------------------------------
def hair(name, extra):
    cap = blob(name + "_cap", (0, HR * 0.10, c + HR * 0.38), (HR * 1.0, HR * 1.12, HR * 0.95), P["Hair"], 18, 10)
    parts = [cap]
    # Bangs: pointed clumps over the forehead, longest at the center-left part line.
    for i, bx in enumerate((-0.70, -0.38, -0.08, 0.22, 0.52, 0.80)):
        length = (0.55 if abs(bx - 0.1) < 0.35 else 0.40) * HR
        root = (bx * HR, -HR * 0.66, c + HR * 0.85)
        tip = (bx * HR * 1.05 + (0.04 if bx > 0 else -0.04) * HR, -HR * 0.98, c + HR * 0.80 - length - HR * 0.25)
        parts.append(clump(f"{name}_bang{i}", root, tip, HR * 0.20, HR * 0.07, P["Hair"]))
    # Side locks in front of the ears.
    for sx in (-1, 1):
        parts.append(clump(f"{name}_side{sx}", (sx * HR * 0.88, -HR * 0.30, c + HR * 0.55),
                           (sx * HR * 0.86, -HR * 0.42, c - HR * 0.55), HR * 0.12, HR * 0.07, P["Hair"]))
    parts += extra()
    o = join(name, parts)
    set_origin(o, (0, 0, HEAD_C - z(0.07)))
    parent(o, head)
    return o


def back_clumps(bottom, n=7, spread=0.95, width=0.24):
    out = []
    for i in range(n):
        a = math.pi * (0.15 + 0.7 * i / (n - 1))       # around the back of the head
        x, y = math.cos(a) * HR * spread, math.sin(a) * HR * spread + HR * 0.05
        out.append(clump(f"back{i}", (x, y, c + HR * 0.65), (x * 1.08, y * 1.10, bottom), HR * width, HR * 0.09, P["Hair"]))
    return out


hair("Hair_Short", lambda: back_clumps(c - HR * 0.45, 7, 0.95, 0.30))
hair("Hair_Bob", lambda: back_clumps(c - HR * 1.05, 9, 0.98, 0.30)
     + [clump(f"bobside{sx}", (sx * HR * 0.92, HR * 0.05, c + HR * 0.5), (sx * HR * 1.0, -HR * 0.10, c - HR * 1.05),
              HR * 0.22, HR * 0.10, P["Hair"]) for sx in (-1, 1)])
hair("Hair_Pony", lambda: back_clumps(c - HR * 0.40, 7, 0.95, 0.28)
     + [clump("pony", (0, HR * 1.05, c + HR * 0.35), (0, HR * 1.35, c - HR * 2.6), HR * 0.32, HR * 0.24, P["Hair"])]
     + [blob("tie", (0, HR * 1.04, c + HR * 0.33), (HR * 0.13, HR * 0.13, HR * 0.08), P["Lash"], 10, 6)])
hair("Hair_Long", lambda: back_clumps(c - HR * 2.6, 9, 1.0, 0.30)
     + [clump(f"longside{sx}", (sx * HR * 0.92, HR * 0.05, c + HR * 0.5), (sx * HR * 1.1, HR * 0.05, c - HR * 2.3),
              HR * 0.24, HR * 0.10, P["Hair"]) for sx in (-1, 1)])

# ---- limbs ----------------------------------------------------------------
for sx, side in ((1, "L"), (-1, "R")):
    shx = sx * SH
    ua = loft(f"UpperArm_{side}", [(SHO_Z - z(0.29), z(0.036), z(0.038), shx + sx * z(0.02), 0),
                                   (SHO_Z - z(0.15), z(0.044), z(0.046), shx + sx * z(0.012), 0),
                                   (SHO_Z - z(0.01), z(0.050), z(0.052), shx, 0)], P["Top"], 16, cap_top=False)
    # Round shoulder cap instead of the loft's pointed end.
    cap = blob(f"ShoulderCap_{side}", (shx, 0, SHO_Z - z(0.01)), (z(0.056), z(0.056), z(0.05)), P["Top"], 16, 8)
    ua = join(f"UpperArm_{side}", [ua, cap])
    set_origin(ua, (shx, 0, SHO_Z - z(0.03)))
    la = loft(f"LowerArm_{side}", [(SHO_Z - z(0.56), z(0.024), z(0.020), shx + sx * z(0.03), z(-0.01)),
                                   (SHO_Z - z(0.40), z(0.034), z(0.032), shx + sx * z(0.027), 0),
                                   (SHO_Z - z(0.25), z(0.036), z(0.036), shx + sx * z(0.02), 0)], P["Skin"], 16)
    set_origin(la, (shx + sx * z(0.02), 0, SHO_Z - z(0.29)))
    wx = shx + sx * z(0.03)
    palm = blob(f"Palm_{side}", (wx, z(-0.012), SHO_Z - z(0.60)), (z(0.022), z(0.042), z(0.065)), P["Skin"], 10, 6)
    thumb = blob(f"Thumb_{side}", (wx - sx * z(0.012), z(-0.045), SHO_Z - z(0.585)), (z(0.012), z(0.014), z(0.035)), P["Skin"], 8, 5)
    hd = join(f"Hand_{side}", [palm, thumb])
    set_origin(hd, (wx, z(-0.01), SHO_Z - z(0.54)))
    parent(ua, spine); parent(la, ua); parent(hd, la)

    hx = sx * z(0.088 if not FEM else 0.095)
    th = loft(f"Thigh_{side}", [(z(0.47), z(0.050), z(0.052), hx * 0.92, 0), (z(0.72), z(0.072), z(0.075), hx, 0),
                                (z(0.97), z(0.085 if not FEM else 0.092), z(0.085), hx, 0)], P["Bottom"], 16)
    set_origin(th, (hx, 0, z(0.90)))
    sh = loft(f"Shin_{side}", [(z(0.085), z(0.033), z(0.035), hx * 0.92, z(0.01)), (z(0.30), z(0.046), z(0.052), hx * 0.92, z(0.01)),
                               (z(0.56), z(0.050), z(0.052), hx * 0.92, 0)], P["Bottom"], 16)
    set_origin(sh, (hx * 0.92, 0, z(0.50)))
    shoe = blob(f"Shoe_{side}", (hx * 0.92, z(-0.05), z(0.045)), (z(0.048), z(0.125), z(0.045)), P["Shoes"], 12, 8)
    sole = blob(f"Sole_{side}", (hx * 0.92, z(-0.05), z(0.012)), (z(0.052), z(0.13), z(0.014)), P["Lash"], 12, 6)
    ft = join(f"Foot_{side}", [shoe, sole])
    set_origin(ft, (hx * 0.92, z(0.01), z(0.085)))
    parent(th, hips); parent(sh, th); parent(ft, sh)

export(OUT, f"person {BUILD}")
if PREVIEW:
    for n in ("Hair_Bob", "Hair_Pony", "Hair_Long"):
        bpy.data.objects[n].hide_render = True
    if FEM:
        bpy.data.objects["Hair_Short"].hide_render = True
        bpy.data.objects["Hair_Bob"].hide_render = False
    preview(PREVIEW, "person", cam_loc=(-1.3, -2.6, 1.45), target=(0, 0, 1.0), lens=45)
    preview(PREVIEW.replace(".png", "_face.png"), "person", cam_loc=(-0.25, -0.9, HEAD_C + 0.05), target=(0, 0, HEAD_C - 0.03), lens=60)
