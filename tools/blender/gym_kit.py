# Gym equipment at real dimensions, built from boxes, tubes and cylinders (our own models: no CC0 source has them).
# Each function takes the materials dict m (keys: dark, steel, screen, plate, pad, chrome) and absolute positions; returns the parts.
# Sizes: treadmill 0.9 x 2.0 x 1.4 m with a 0.5 x 1.5 m belt at 0.22 m; power rack 1.3 x 1.6 x 2.3 m; Olympic bar 2.2 m with 0.45 m plates;
# flat bench 0.3 x 1.2 m pad at 0.43 m; dumbbell handles 0.16 m, kettlebell 0.2 m.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import box, cyl, tube  # noqa: E402


def cylx(name, x0, x1, y, z, r, mat, verts=20):
    """A cylinder lying along x from x0 to x1."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=abs(x1 - x0), location=((x0 + x1) / 2, y, z))
    o = bpy.context.active_object
    o.name = name
    o.rotation_euler = (0, math.radians(90), 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.data.materials.append(mat)
    return o


def treadmill(tag, cx, y0, m):
    """Runner faces +y (the console end). cx = center x, y0 = rear end."""
    p = []
    for s in (-1, 1):
        p.append(box(f"{tag}Rail{s}", cx + s * 0.4 - 0.05, cx + s * 0.4 + 0.05, y0, y0 + 2.0, 0.12, 0.24, m["dark"], 0.02))
        p.append(tube(f"{tag}Up{s}", (cx + s * 0.4, y0 + 1.78, 0.24), (cx + s * 0.4, y0 + 1.66, 1.12), 0.025, m["steel"]))
        p.append(tube(f"{tag}Hand{s}", (cx + s * 0.42, y0 + 1.62, 1.0), (cx + s * 0.42, y0 + 1.0, 0.98), 0.02, m["steel"]))
        p.append(tube(f"{tag}HandB{s}", (cx + s * 0.42, y0 + 1.0, 0.98), (cx + s * 0.4, y0 + 1.0, 0.8), 0.02, m["steel"]))
        p.append(cyl(f"{tag}Foot{s}", cx + s * 0.4, y0 + 0.1, 0, 0.12, 0.04, m["dark"], 10))
    p.append(box(f"{tag}Deck", cx - 0.35, cx + 0.35, y0 + 0.05, y0 + 1.8, 0.2, 0.235, m["plate"], 0.01))
    p.append(box(f"{tag}Belt", cx - 0.25, cx + 0.25, y0 + 0.12, y0 + 1.75, 0.235, 0.245, m["dark"], 0.004))
    p.append(box(f"{tag}Hood", cx - 0.43, cx + 0.43, y0 + 1.75, y0 + 2.0, 0.1, 0.42, m["plate"], 0.04))
    p.append(box(f"{tag}Console", cx - 0.3, cx + 0.3, y0 + 1.6, y0 + 1.82, 1.05, 1.38, m["plate"], 0.03))
    p.append(box(f"{tag}Screen", cx - 0.2, cx + 0.2, y0 + 1.59, y0 + 1.6, 1.2, 1.34, m["screen"], 0.004))
    for k in range(4):
        p.append(box(f"{tag}Key{k}", cx - 0.22 + k * 0.11, cx - 0.14 + k * 0.11, y0 + 1.585, y0 + 1.6, 1.08, 1.13, m["steel"], 0.004))
    p.append(cylx(f"{tag}Roller", cx - 0.3, cx + 0.3, y0 + 0.1, 0.22, 0.035, m["steel"], 14))
    return p


def power_rack(tag, rx, ry, m, bar=True):
    """Four-post rack, 1.3 x 1.6 x 2.3 m centered at (rx, ry), open toward -y. Barbell resting on the hooks at 1.3 m."""
    p = []
    for dx in (-0.65, 0.65):
        for dy in (-0.8, 0.8):
            p.append(box(f"{tag}Post{dx}{dy}", rx + dx - 0.04, rx + dx + 0.04, ry + dy - 0.04, ry + dy + 0.04, 0, 2.3, m["dark"], 0.004))
            for k in range(12):     # numbered hole line, one every 0.1 m
                p.append(box(f"{tag}Hole{dx}{dy}{k}", rx + dx - 0.015, rx + dx + 0.015, ry + dy + (-0.041 if dy < 0 else 0.041) - 0.001, ry + dy + (-0.041 if dy < 0 else 0.041) + 0.001, 0.3 + k * 0.15, 0.33 + k * 0.15, m["steel"], 0))
    for dy in (-0.8, 0.8):
        p.append(box(f"{tag}Top{dy}", rx - 0.69, rx + 0.69, ry + dy - 0.04, ry + dy + 0.04, 2.22, 2.3, m["dark"], 0.004))
        p.append(box(f"{tag}Foot{dy}", rx - 0.7, rx + 0.7, ry + dy - 0.06, ry + dy + 0.06, 0, 0.05, m["dark"], 0.004))
    for dx in (-0.65, 0.65):
        p.append(box(f"{tag}Side{dx}", rx + dx - 0.04, rx + dx + 0.04, ry - 0.8, ry + 0.8, 2.22, 2.3, m["dark"], 0.004))
        p.append(box(f"{tag}Foot2{dx}", rx + dx - 0.06, rx + dx + 0.06, ry - 0.82, ry + 0.82, 0, 0.05, m["dark"], 0.004))
        p.append(box(f"{tag}Hook{dx}", rx + dx - 0.05, rx + dx + 0.05, ry - 0.86, ry - 0.8, 1.26, 1.3, m["steel"], 0.004))
        p.append(box(f"{tag}Safety{dx}", rx + dx - 0.04, rx + dx + 0.04, ry - 0.8, ry + 0.8, 0.8, 0.84, m["steel"], 0.004))
    if bar:
        p += barbell(f"{tag}Bar", rx, ry - 0.83, 1.32, m, plates=(0.225, 0.2))
    return p


def barbell(tag, cx, y, z, m, plates=(0.225,)):
    """A 2.2 m Olympic bar with sleeves, collars and 0.45 m plates 0.025 m thick."""
    p = [cylx(f"{tag}Shaft", cx - 1.1, cx + 1.1, y, z, 0.014, m["chrome"], 12)]
    for s in (-1, 1):
        p.append(cylx(f"{tag}Sleeve{s}", cx + s * 0.6, cx + s * 1.1, y, z, 0.025, m["chrome"], 14))
        x = cx + s * 0.72
        for k, r in enumerate(plates):
            p.append(cylx(f"{tag}Plate{s}{k}", x, x + s * 0.03, y, z, r, m["plate"], 28))
            p.append(cylx(f"{tag}PlateHub{s}{k}", x, x + s * 0.032, y, z, 0.04, m["steel"], 14))
            x += s * 0.032
        p.append(cylx(f"{tag}Collar{s}", x, x + s * 0.03, y, z, 0.035, m["steel"], 12))
    return p


def bench(tag, x0, x1, y0, y1, m):
    """A flat bench: long axis along y (or x if x1-x0 is longer), pad 0.3 wide at 0.43 m."""
    along_y = (y1 - y0) >= (x1 - x0)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    L = max(y1 - y0, x1 - x0)
    p = []
    if along_y:
        p.append(box(f"{tag}Pad", cx - 0.15, cx + 0.15, y0, y1, 0.37, 0.47, m["pad"], 0.04))
        p.append(box(f"{tag}Spine", cx - 0.03, cx + 0.03, y0 + 0.05, y1 - 0.05, 0.3, 0.37, m["dark"], 0.004))
        for yy in (y0 + 0.2, y1 - 0.2):
            p.append(box(f"{tag}Leg{yy:.2f}", cx - 0.3, cx + 0.3, yy - 0.03, yy + 0.03, 0, 0.3, m["dark"], 0.004))
    else:
        p.append(box(f"{tag}Pad", x0, x1, cy - 0.15, cy + 0.15, 0.37, 0.47, m["pad"], 0.04))
        p.append(box(f"{tag}Spine", x0 + 0.05, x1 - 0.05, cy - 0.03, cy + 0.03, 0.3, 0.37, m["dark"], 0.004))
        for xx in (x0 + 0.2, x1 - 0.2):
            p.append(box(f"{tag}Leg{xx:.2f}", xx - 0.03, xx + 0.03, cy - 0.3, cy + 0.3, 0, 0.3, m["dark"], 0.004))
    return p


def dumbbell(tag, x, y, z, m, along="y", r=0.055):
    p = []
    if along == "y":
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=0.07, location=(x, y - 0.09, z))
        a = bpy.context.active_object; a.rotation_euler = (math.radians(90), 0, 0)
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=0.07, location=(x, y + 0.09, z))
        b = bpy.context.active_object; b.rotation_euler = (math.radians(90), 0, 0)
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.014, depth=0.16, location=(x, y, z))
        h = bpy.context.active_object; h.rotation_euler = (math.radians(90), 0, 0)
        for o, mat in ((a, m["plate"]), (b, m["plate"]), (h, m["chrome"])):
            o.name = f"{tag}Part"
            o.data.materials.append(mat)
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
            p.append(o)
    return p


def dumbbell_rack(tag, x0, x1, y0, y1, m, per_tier=6):
    """A two-tier rack, 0.5 m deep along x, with a row of dumbbells on each tier, handles along x... heads toward the aisle (-x)."""
    p = []
    for z in (0.5, 0.85):
        p.append(box(f"{tag}Tier{z}", x0, x1, y0, y1, z - 0.03, z, m["dark"], 0.005))
    for yy in (y0, y1):
        for xx in (x0, x1):
            p.append(box(f"{tag}Leg{xx:.2f}{yy:.2f}", xx - (0.02 if xx == x0 else -0.02) - 0.02, xx - (0.02 if xx == x0 else -0.02) + 0.02, yy - 0.02, yy + 0.02, 0, 0.88, m["dark"], 0.004))
    step = (y1 - y0 - 0.2) / (per_tier - 1)
    for z in (0.5, 0.85):
        for i in range(per_tier):
            yy = y0 + 0.1 + i * step
            r = 0.04 + 0.006 * i
            xm = (x0 + x1) / 2
            p.append(cylx(f"{tag}Handle{z}{i}", xm - 0.1, xm + 0.1, yy, z + r + 0.01, 0.014, m["chrome"], 10))
            for s in (-1, 1):
                p.append(cylx(f"{tag}Head{z}{i}{s}", xm + s * 0.1 - 0.035, xm + s * 0.1 + 0.035, yy, z + r + 0.01, r, m["plate"], 6))
    return p


def kettlebell(tag, x, y, m, r=0.09):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=(x, y, r))
    b = bpy.context.active_object
    b.name = f"{tag}Body"
    b.data.materials.append(m["plate"])
    bpy.ops.mesh.primitive_torus_add(major_radius=r * 0.55, minor_radius=0.012, major_segments=16, minor_segments=6, location=(x, y, r * 1.75), rotation=(math.radians(90), 0, 0))
    h = bpy.context.active_object
    h.name = f"{tag}Handle"
    h.data.materials.append(m["plate"])
    return [b, h]


def rolled_mat(tag, x, y, m, length=0.6, r=0.045):
    return [cylx(f"{tag}Mat", x - length / 2, x + length / 2, y, r, r, m["pad"], 16)]
