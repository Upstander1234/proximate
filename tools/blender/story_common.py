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
