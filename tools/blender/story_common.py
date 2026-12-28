# Shared helpers for the Zero-To-Hero story scene dioramas (story_<id>.py). Spec: src/assets/world/story_scenes.md
# Frame: meters, Z up. The camera shot of the 2D screen looks along +Y from near y = 0; the room's left wall is -X.
# A scene is one GLB with the room shell, its furniture and a "StoryCam" empty marking the 2D screen's viewpoint
# (the game reads it from the GLB node named StoryCam: position, and its -Z facing, as exported).
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import box, export, join, material, preview, reset_scene  # noqa: E402,F401

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PREVIEW = argv[argv.index("--preview") + 1] if "--preview" in argv else None


def out_path(sid):
    return os.path.join(ROOT, "public", "models", "story", f"{sid}.glb")


def mats(table):
    return {k: material(f"S_{k}", v) for k, v in table.items()}


def cyl(name, x, y, z0, z1, r, mat, verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


def shell(w, d, h, m, floor="floor", wall="wall", ceil="ceil"):
    """Floor, ceiling and four walls of a room spanning x -w/2..w/2, y 0..d, z 0..h."""
    t = 0.12
    return [
        box("Floor", -w / 2, w / 2, 0, d, -t, 0, m[floor], 0),
        box("Ceiling", -w / 2, w / 2, 0, d, h, h + t, m[ceil], 0),
        box("WallBack", -w / 2, w / 2, d, d + t, 0, h, m[wall], 0),
        box("WallFront", -w / 2, w / 2, -t, 0, 0, h, m[wall], 0),
    ]


def window(name, x, y0, y1, z0, z1, m, side=-1, frame=0.07):
    """A window set into a side wall at x (side -1 = left wall). Returns frame + glass + sill parts."""
    s = side
    parts = [box(f"{name}_Glass", x - 0.01, x + 0.01, y0, y1, z0, z1, m["glass"], 0)]
    for k, (a, b, c, e) in enumerate(((y0, y1, z0, z0 + frame), (y0, y1, z1 - frame, z1), (y0, y0 + frame, z0, z1), (y1 - frame, y1, z0, z1))):
        parts.append(box(f"{name}_Frame{k}", x - 0.05, x + 0.05, a, b, c, e, m["frame"], 0.01))
    mid = (y0 + y1) / 2
    parts.append(box(f"{name}_Mullion", x - 0.04, x + 0.04, mid - frame / 2, mid + frame / 2, z0, z1, m["frame"], 0.01))
    parts.append(box(f"{name}_Sill", x - 0.14 if s < 0 else x - 0.02, x + 0.02 if s < 0 else x + 0.14, y0 - 0.04, y1 + 0.04, z0 - 0.04, z0, m["frame"], 0.01))
    return parts


def sun(energy=3.0, rot=(math.radians(55), 0, math.radians(-70))):
    """Not exported to GLB lights by the game; kept for the preview render only."""
    d = bpy.data.lights.new("Sun", "SUN")
    d.energy = energy
    o = bpy.data.objects.new("Sun", d)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = rot
    return o


def cam_marker(loc, target):
    from mathutils import Vector
    e = bpy.data.objects.new("StoryCam", None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return e


def bookcase(tag, x, y0, y1, face, m, rng, books, h=2.1, depth=0.3):
    """A bookcase on the line x, 0.3 m deep, h high, books on 0.3 m shelves; face = +1 or -1 (the side the spines face)."""
    out = []
    a, b = (x, x + depth) if face > 0 else (x - depth, x)
    back = a if face > 0 else b - 0.02
    out.append(box(f"{tag}Back", back, back + 0.02, y0, y1, 0, h, m["wood"], 0))
    for yy in (y0, y1 - 0.03):
        out.append(box(f"{tag}Side", a, b, yy, yy + 0.03, 0, h, m["wood"], 0))
    k = 0
    z = 0.05
    while z < h - 0.1:
        out.append(box(f"{tag}Shelf{k}", a, b, y0, y1, z, z + 0.025, m["wood"], 0))
        y = y0 + 0.05
        while y < y1 - 0.08 and z + 0.3 < h:
            w = rng.uniform(0.025, 0.05)
            bh = rng.uniform(0.2, 0.27)
            sx0, sx1 = (a + 0.04, b - 0.03)
            out.append(box(f"{tag}Book", sx0, sx1, y, y + w, z + 0.025, z + 0.025 + bh, rng.choice(books), 0))
            y += w + 0.003
        z += 0.3
        k += 1
    return out


def desk(tag, x0, x1, y0, y1, m, h=0.74):
    out = [box(f"{tag}Top", x0, x1, y0, y1, h - 0.03, h, m["top"], 0.006)]
    for i, (x, y) in enumerate(((x0 + 0.04, y0 + 0.04), (x1 - 0.04, y0 + 0.04), (x0 + 0.04, y1 - 0.04), (x1 - 0.04, y1 - 0.04))):
        out.append(box(f"{tag}Leg{i}", x - 0.025, x + 0.025, y - 0.025, y + 0.025, 0, h - 0.03, m["metal"], 0))
    return out


def chair(tag, x, y, facing, m):
    """A school chair: 0.42 m square seat at 0.45 m, back to 0.85 m. facing = +1 (toward +y) or -1."""
    out = [box(f"{tag}Seat", x - 0.21, x + 0.21, y - 0.21, y + 0.21, 0.43, 0.46, m["seat"], 0.01)]
    for i, (dx, dy) in enumerate(((-0.19, -0.19), (0.19, -0.19), (-0.19, 0.19), (0.19, 0.19))):
        out.append(box(f"{tag}Leg{i}", x + dx - 0.015, x + dx + 0.015, y + dy - 0.015, y + dy + 0.015, 0, 0.43, m["metal"], 0))
    by = y - facing * 0.2
    out.append(box(f"{tag}Back", x - 0.2, x + 0.2, by - 0.015, by + 0.015, 0.46, 0.85, m["seat"], 0.01))
    return out


def tube(name, p0, p1, r, mat, verts=8):
    """A round tube between two points."""
    from mathutils import Vector
    a, b = Vector(p0), Vector(p1)
    d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(a + b) / 2)
    o = bpy.context.active_object
    o.name = name
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    o.data.materials.append(mat)
    return o


def ring(name, x, y, z, r, tube_r, mat, axis="x"):
    """A wheel rim/tire: a torus about the given axis."""
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=tube_r, major_segments=24, minor_segments=6, location=(x, y, z),
                                     rotation=(0, 1.5708, 0) if axis == "x" else (1.5708, 0, 0))
    o = bpy.context.active_object
    o.name = name
    o.data.materials.append(mat)
    return o


def bicycle(tag, x, y, z0, m, frame, flip=1, lean=0.0):
    """A 700c bicycle standing on z0, wheelbase 1.0 m, wheels 0.68 m, top tube 0.78 m, along the y axis (front toward +y*flip)."""
    f = flip
    rw, fw = (x, y - 0.5 * f, z0 + 0.34), (x, y + 0.5 * f, z0 + 0.34)
    bb, seat, head = (x, y - 0.08 * f, z0 + 0.28), (x, y - 0.2 * f, z0 + 0.95), (x, y + 0.38 * f, z0 + 0.88)
    out = [ring(f"{tag}RWheel", *rw, 0.31, 0.03, m["tire"]), ring(f"{tag}FWheel", *fw, 0.31, 0.03, m["tire"]),
           tube(f"{tag}Seatstay", rw, seat, 0.012, frame), tube(f"{tag}Chainstay", rw, bb, 0.012, frame),
           tube(f"{tag}SeatTube", bb, seat, 0.015, frame), tube(f"{tag}TopTube", seat, head, 0.015, frame),
           tube(f"{tag}DownTube", bb, head, 0.018, frame), tube(f"{tag}Fork", head, fw, 0.012, frame),
           tube(f"{tag}Bars", (x - 0.2, head[1] + 0.02 * f, head[2] + 0.1), (x + 0.2, head[1] + 0.02 * f, head[2] + 0.1), 0.01, m["tire"]),
           tube(f"{tag}Stem", head, (x, head[1] + 0.02 * f, head[2] + 0.1), 0.012, m["tire"]),
           box(f"{tag}Saddle", x - 0.07, x + 0.07, seat[1] - 0.12, seat[1] + 0.1, seat[2] + 0.02, seat[2] + 0.06, m["tire"], 0.01)]
    return out


def van(tag, x, y, yaw, m, body="van", stripe="stripe"):
    """A transfer or ambulance van: 5.9 m long along y (front toward -y), cab, box body, a stripe and four 0.7 m wheels, pivoting at the floor."""
    parts_ = []

    def b(name, x0, x1, y0, y1, z0, z1, mat, bev=0.05):
        parts_.append(box(f"{tag}{name}", x0, x1, y0, y1, z0, z1, mat, bev))

    b("Body", -1.05, 1.05, -1.2, 2.9, 0.55, 2.55, m[body], 0.1)
    b("Cab", -1.0, 1.0, -2.9, -1.2, 0.55, 1.7, m[body], 0.12)
    b("Windshield", -0.9, 0.9, -2.92, -2.6, 1.15, 1.6, m["dark"], 0.03)
    b("Grille", -0.8, 0.8, -2.95, -2.88, 0.7, 1.0, m["dark"], 0.02)
    b("Bumper", -1.0, 1.0, -3.0, -2.85, 0.45, 0.7, m["dark"], 0.04)
    b("Stripe", -1.06, 1.06, -2.6, 2.9, 1.1, 1.3, m[stripe], 0)
    b("Lightbar", -0.7, 0.7, -0.3, 0.1, 2.55, 2.68, m["red"], 0.02)
    for k, (wx, wy) in enumerate(((-1.0, -1.9), (1.0, -1.9), (-1.0, 1.9), (1.0, 1.9))):
        parts_.append(ring(f"{tag}Tire{k}", wx, wy, 0.35, 0.28, 0.1, m["tire"]))
        parts_.append(cyl(f"{tag}Rim{k}", wx, wy, 0.2, 0.5, 0.2, m["rim"], 10))
        parts_[-1].rotation_euler = (0, math.radians(90), 0)
    car = join(f"{tag}Van", parts_)
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    car.rotation_euler = (0, 0, yaw)
    car.location = (x, y, 0)
    return car


PH_ROOT = os.environ.get("POLYHAVEN_DIR", os.path.join(ROOT, "assets_library", "polyhaven"))
if not os.path.isdir(PH_ROOT):   # worktrees do not carry the (uncommitted) library: fall back to the main checkout
    PH_ROOT = os.path.join(os.path.expanduser("~"), "Documents", "proximate", "assets_library", "polyhaven")


_PH = {}   # asset -> (first placed root, size in meters at scale 1); later placements share its meshes and materials


def polyhaven(asset, x, y, yaw=0.0, z=0.0, height=None, width=None, depth=None):
    """Place a Poly Haven model (CC0, polyhaven.com/a/<asset>) with its base center at (x, y, z), turned by yaw about +z.
    Its front is -y at yaw 0 (the scene faces +y, so a prop faces the camera). The size is forced to real dimensions in meters:
    pass the real height, width (x) or depth (y); the others scale with it (uniform). The parts keep their own textured materials.
    A second placement of the same asset shares the first one's meshes and textures, so repeats cost almost nothing in the file."""
    from mathutils import Matrix, Vector
    if asset in _PH:
        src, size = _PH[asset]
        root = bpy.data.objects.new(f"PH_{asset}", None)
        bpy.context.scene.collection.objects.link(root)
        for o in src.children_recursive:
            c = o.copy()
            c.parent = root
            c.matrix_parent_inverse = o.matrix_parent_inverse.copy()
            bpy.context.scene.collection.objects.link(c)
    else:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(PH_ROOT, asset, f"{asset}_1k.gltf"))
        new = [o for o in bpy.data.objects if o not in before]
        meshes = [o for o in new if o.type == "MESH"]
        root = bpy.data.objects.new(f"PH_{asset}", None)
        bpy.context.scene.collection.objects.link(root)
        for o in new:
            if o.parent is None:
                o.parent = root
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        size = hi - lo
        c = (lo + hi) / 2
        for o in new:
            if o.parent is root:
                o.location = o.location - Vector((c.x, c.y, lo.z))
        _PH[asset] = (root, size)
    s = height / size.z if height else (width / size.x if width else (depth / size.y if depth else 1.0))
    root.scale = (s, s, s)
    root.rotation_euler = (0, 0, yaw)
    root.location = (x, y, z)
    return root
