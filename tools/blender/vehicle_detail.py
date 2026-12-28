# Exterior detail shared by the procedural vehicle scripts: compartment doors, lamps with
# bezels, chevrons, lettering, diamond plate, fender arches, grille, mirrors and underbody.
# Same frame as vehicle_common.py: meters, Z up, -Y forward, driver's side +X.
# Everything here is original geometry: no badge, brand grille or agency logo.
import math

import bmesh
import bpy

from vehicle_common import M, box, finish


def mesh_from(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    bpy.context.view_layer.objects.active = o
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return finish(o, mat)


def cylinder(name, start, end, radius, mat, sides=12):
    """A closed tube between two points (rails, arms, exhaust, wipers)."""
    from mathutils import Vector
    a, b = Vector(start), Vector(end)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=d.length, location=(a + b) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return finish(o, mat)


def arc_band(name, x0, x1, cy, cz, r_in, r_out, mat, a0=0.0, a1=180.0, steps=20):
    """A curved strip around a wheel, in the Y-Z plane, extruded from x0 to x1."""
    verts, faces = [], []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        c, s = math.cos(a), math.sin(a)
        for x, r in ((x0, r_in), (x1, r_in), (x1, r_out), (x0, r_out)):
            verts.append((x, cy + c * r, cz + s * r))
    for i in range(steps):
        k = i * 4
        for j in range(4):
            faces.append((k + j, k + (j + 1) % 4, k + 4 + (j + 1) % 4, k + 4 + j))
    faces.append((0, 1, 2, 3))
    faces.append(tuple(steps * 4 + j for j in (3, 2, 1, 0)))
    return mesh_from(name, verts, faces, mat)


# ---- flat decals on a vertical face ---------------------------------------
# face: ("+x", x), ("-x", x), ("+y", y) or ("-y", y). (u, v) are the face's own coordinates:
# u runs to a viewer's right, v is height.


def place(face, u, v, out=0.0):
    side, at = face
    if side == "+x":
        return (at + out, u, v)
    if side == "-x":
        return (at - out, -u, v)
    if side == "+y":
        return (-u, at + out, v)
    return (u, at - out, v)


def clip(poly, u0, u1, v0, v1):
    """Sutherland-Hodgman clip of a (u, v) polygon to a rectangle."""
    for axis, limit, keep in ((0, u0, 1), (0, u1, -1), (1, v0, 1), (1, v1, -1)):
        out = []
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            pin, qin = (p[axis] - limit) * keep >= 0, (q[axis] - limit) * keep >= 0
            if pin:
                out.append(p)
            if pin != qin:
                t = (limit - p[axis]) / (q[axis] - p[axis])
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        poly = out
        if not poly:
            break
    return poly


def chevrons(name, face, u0, u1, v0, v1, width, mats, out=0.004):
    """Inverted-V rear chevrons centered on u = 0, clipped to the rectangle."""
    parts = []
    reach = max(abs(u0), abs(u1))
    for half in (-1, 1):
        lo, hi = (u0, min(u1, 0.0)) if half < 0 else (max(u0, 0.0), u1)
        if hi - lo < 1e-4:
            continue
        for k in range(int(math.floor(v0 / width)) - 1, int(math.ceil((v1 + reach) / width)) + 1):
            # The band k*width <= v + |u| < (k+1)*width.
            c0, c1 = k * width, (k + 1) * width
            far = half * (reach + 1.0)
            poly = clip([(0.0, c0), (far, c0 - abs(far)), (far, c1 - abs(far)), (0.0, c1)], lo, hi, v0, v1)
            if len(poly) >= 3:
                verts = [place(face, u, v, out) for u, v in poly]
                parts.append(mesh_from(f"{name}_{half}_{k}", verts, [tuple(range(len(verts)))], mats[k % len(mats)]))
    return parts


def strip(name, face, u0, u1, v0, v1, mat, out=0.004):
    """A flat painted or reflective rectangle on a face."""
    verts = [place(face, u, v, out) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
    return mesh_from(name, verts, [(0, 1, 2, 3)], mat)


def lettering(text, face, u, v, height, mat, out=0.008, mirrored=False, bold=0.018):
    """Lettering on a face, centered at (u, v), with capitals `height` meters tall."""
    rot = {"+x": math.pi / 2, "-x": -math.pi / 2, "+y": math.pi, "-y": 0.0}[face[0]]
    bpy.ops.object.text_add(location=place(face, u, v, out), rotation=(math.pi / 2, 0, rot))
    t = bpy.context.active_object
    t.data.body = text
    t.data.size = height / 0.72  # capitals are about 0.72 of the font's em
    t.data.offset = t.data.size * bold
    t.data.space_character = 1.08
    t.data.align_x, t.data.align_y = "CENTER", "CENTER"
    t.data.resolution_u = 3
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    if mirrored:  # reads correctly in the mirror of the car ahead
        o.scale = (-1, 1, 1)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.flip_normals()
        bpy.ops.object.mode_set(mode="OBJECT")
    return finish(o, mat)


def compartment(name, side, x, y0, y1, z0, z1, latch_at_back=True):
    """An outside compartment door on a module side: frame seam, raised skin, hinge and latch."""
    s = 1 if side > 0 else -1

    def xs(a, b):
        return (min(x + s * a, x + s * b), max(x + s * a, x + s * b))

    g, parts = 0.012, []
    for nm, (ya, yb, za, zb) in (("T", (y0, y1, z1 - g, z1)), ("B", (y0, y1, z0, z0 + g)),
                                 ("F", (y0, y0 + g, z0, z1)), ("R", (y1 - g, y1, z0, z1))):
        parts.append(box(f"{name}_Seam{nm}", *xs(-0.004, 0.004), ya, yb, za, zb, M["seam"], 0))
    parts.append(box(f"{name}_Skin", *xs(0.0, 0.006), y0 + g + 0.01, y1 - g - 0.01, z0 + g + 0.01, z1 - g - 0.01, M["body"], 0.003))
    hinge_y = y0 + 0.03 if latch_at_back else y1 - 0.03
    latch_y = y1 - 0.10 if latch_at_back else y0 + 0.10
    parts.append(cylinder(f"{name}_Hinge", (x + s * 0.008, hinge_y, z0 + 0.05), (x + s * 0.008, hinge_y, z1 - 0.05), 0.008, M["chrome"], 6))
    zc = z0 + (z1 - z0) * 0.5
    parts.append(box(f"{name}_LatchCup", *xs(0.0, 0.010), latch_y - 0.035, latch_y + 0.035, zc - 0.075, zc + 0.075, M["chrome"], 0.004))
    parts.append(box(f"{name}_LatchPaddle", *xs(0.008, 0.020), latch_y - 0.018, latch_y + 0.018, zc - 0.050, zc + 0.050, M["trim"], 0.004))
    return parts


def side_lamp(name, face, u, v, w, h, mat):
    """An emergency lamp set in a chrome bezel. Returns (bezel parts, lens)."""
    def block(nm, hw, hh, d0, d1, m, bevel):
        a, b = place(face, u - hw, v - hh, d0), place(face, u + hw, v + hh, d1)
        return box(nm, min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]), a[2], b[2], m, bevel)

    bezel = block(f"{name}_Bezel", w / 2 + 0.025, h / 2 + 0.025, -0.004, 0.018, M["chrome"], 0.008)
    lens = block(f"Lamp_{name}", w / 2, h / 2, 0.012, 0.040, mat, 0.012)
    return [bezel], lens


def diamond_bumps(name, x0, x1, y0, y1, z, mat=None, pitch=0.075):
    """Raised diamonds on a step's top face, as one mesh."""
    verts, faces = [], []
    nx, ny = int((x1 - x0) / pitch), int((y1 - y0) / pitch)
    for i in range(nx):
        for j in range(ny):
            cx, cy = x0 + (i + 0.5) * pitch, y0 + (j + 0.5) * pitch
            lx, ly = (0.024, 0.007) if (i + j) % 2 else (0.007, 0.024)
            k = len(verts)
            verts += [(cx - lx, cy, z), (cx, cy - ly, z), (cx + lx, cy, z), (cx, cy + ly, z), (cx, cy, z + 0.006)]
            faces += [(k, k + 1, k + 4), (k + 1, k + 2, k + 4), (k + 2, k + 3, k + 4), (k + 3, k, k + 4)]
    return mesh_from(name, verts, faces, mat or M["diamond"])


def underbody(front_axle, rear_axle, wheel_r, front_y, rear_y, floor_z):
    """Frame rails, axles, differential, drive shaft, fuel tank and exhaust."""
    parts = []
    for sx in (-1, 1):
        parts.append(box(f"FrameRail_{sx}", sx * 0.36, sx * 0.48, front_y, rear_y, floor_z - 0.26, floor_z - 0.08, M["frame"], 0.01))
    for y in (front_axle, rear_axle):
        parts.append(cylinder(f"Axle_{y}", (-0.80, y, wheel_r), (0.80, y, wheel_r), 0.06, M["frame"]))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.17, location=(0, rear_axle, wheel_r))
    parts.append(finish(bpy.context.active_object, M["frame"]))
    parts.append(cylinder("DriveShaft", (0, front_axle + 0.7, wheel_r + 0.12), (0, rear_axle, wheel_r), 0.045, M["frame"]))
    parts.append(box("FuelTank", 0.50, 0.98, rear_axle - 1.45, rear_axle - 0.65, floor_z - 0.42, floor_z - 0.10, M["frame"], 0.05))
    parts.append(cylinder("Exhaust", (-0.55, front_axle + 0.9, floor_z - 0.36), (-0.55, rear_axle - 0.55, floor_z - 0.36), 0.045, M["frame"]))
    parts.append(cylinder("ExhaustTail", (-0.55, rear_axle - 0.55, floor_z - 0.36), (-1.14, rear_axle - 0.62, floor_z - 0.40), 0.045, M["chrome"]))
    return parts
