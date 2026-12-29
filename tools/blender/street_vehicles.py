# Street vehicles at real size: four civilian cars, two more for the dealer's floor, the patrol car, the pumper, the aerial,
# the heavy rescue, the water tender, the hazmat unit and the brush truck.
# Spec: src/assets/vehicles/street_vehicles.md
#   python3 tools/blender/street_vehicles.py [name ...] [--preview DIR]     (pip bpy)
#   blender -b -P tools/blender/street_vehicles.py -- [name ...] [--preview DIR]
# Writes public/models/vehicles/nw_<name>.glb.
#
# Same frame as vehicle_common.py: meters, Z up, -Y forward, driver's side +X, ground at z = 0.
# Each model is ONE mesh with ONE material (a small color, roughness and metal palette), so a
# street of thin instances costs one draw call per kind. Original geometry: no badge or brand
# grille. The game loads these without rescaling, so the sizes here are the sizes drawn.

import math
import os
import sys

import bpy
import bmesh  # noqa: E402  (pip bpy provides it, so bpy comes first)
from mathutils import Matrix  # noqa: E402

sys.path.insert(0, os.path.dirname(__file__))
from vehicle_common import M, box, export, init_materials, join, material, preview, prism, reset_scene, revolve  # noqa: E402
from vehicle_detail import arc_band, chevrons, compartment, cylinder, lettering, mesh_from, strip  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "models", "vehicles")


def materials():
    init_materials()
    M.update({
        "paint": material("Paint", "#D9DBDE", rough=0.22, metal=0.3),
        "black": material("Paint_Black", "#15171B", rough=0.22, metal=0.2),
        "fire": material("Paint_Fire", "#B1221C", rough=0.24, metal=0.15),
        "hose": material("Hose_Tan", "#BFA77A", rough=0.9),
        "liner": material("Bed_Liner", "#232427", rough=0.9),
    })


def lerp_keys(keys, y):
    """keys: [(y, value), ...] in rising y. Linear between them."""
    if y <= keys[0][0]:
        return keys[0][1]
    for (a, va), (b, vb) in zip(keys, keys[1:]):
        if y <= b:
            return va + (vb - va) * (y - a) / (b - a) if b > a else vb
    return keys[-1][1]


def loft(name, rings, pick):
    """Join rings (same point count, right side bottom-center to top-center) and their mirror.
    pick(i, j) names the material of the face between stations i, i+1 on ring edge j."""
    n = len(rings[0])
    full = [r + [(-x, y, z) for x, y, z in reversed(r[1:-1])] for r in rings]
    m = len(full[0])
    verts = [v for r in full for v in r]
    faces, mats = [], []
    for i in range(len(full) - 1):
        for j in range(m):
            a, b = i * m + j, i * m + (j + 1) % m
            edge = j if j < n - 1 else m - 1 - j
            mat = pick(i, edge)
            if mat is None:  # left open
                continue
            faces.append((a, b, b + m, a + m))
            mats.append(mat)
    faces.append(tuple(range(m)))
    mats.append(pick(0, -1))
    faces.append(tuple(reversed(range((len(full) - 1) * m, len(full) * m))))
    mats.append(pick(len(full) - 2, -2))
    used = sorted(set(mats))
    o = mesh_from(name, verts, faces, M[used[0]])
    for k in used[1:]:
        o.data.materials.append(M[k])
    for poly, k in zip(o.data.polygons, mats):
        poly.material_index = used.index(k)
    return o


# ---- wheels ---------------------------------------------------------------


def wheel(name, side, x_out, y, r, width, rim="rim", spokes=5, seg=12):
    """A tire and rim whose outer face is at side * x_out."""
    cx, h = side * (x_out - width / 2), width / 2
    parts = [revolve(f"{name}_Tire", [(r * 0.62, -h + 0.02), (r - 0.05, -h), (r, -h + 0.05), (r, h - 0.05), (r - 0.05, h), (r * 0.62, h - 0.02)],
                     cx, y, r, M["tire"], seg)]
    f = side * h
    parts.append(revolve(f"{name}_Rim", [(r * 0.64, f - side * 0.03), (r * 0.58, f - side * 0.004), (r * 0.50, f - side * 0.03), (0.0, f)],
                         cx, y, r, M[rim], seg))
    # The gaps between the spokes.
    for i in range(spokes):
        a0 = 2 * math.pi * i / spokes
        pts = [(rad, a0 + da) for rad, da in ((r * 0.26, -0.16), (r * 0.48, -0.34), (r * 0.48, 0.34), (r * 0.26, 0.16))]
        verts = [(cx + f - side * 0.020, y + rad * math.cos(a), r + rad * math.sin(a)) for rad, a in pts]
        parts.append(mesh_from(f"{name}_Gap{i}", verts, [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)], M["frame"]))
    return parts


# ---- cars -----------------------------------------------------------------


def car_body(c):
    """The lower body as one loft: hood, sides with open wheel arches, deck or bed."""
    half, W = c["len"] / 2, c["w"] / 2
    r, arch = c["wheel_r"], c["wheel_r"] + 0.065
    ys = {y for y, _ in c["top"]} | {y for y, _ in c["plan"]}
    for ax in c["axles"]:
        ys |= {ax + arch * math.cos(math.radians(a)) for a in range(0, 181, 30)}
        ys |= {ax - arch - 0.001, ax + arch + 0.001}
    # A dip in the top: the pickup's bed, or the tub an open cabin sits in.
    bed = c.get("tub") or c.get("bed")
    if bed:
        ys |= {bed[0] - 0.001, bed[0] + 0.001, bed[1] - 0.001, bed[1] + 0.001}
    ys = sorted(y for y in ys if -half <= y <= half)
    rings = []
    for y in ys:
        zt, hw = lerp_keys(c["top"], y), W * lerp_keys(c["plan"], y)
        zb = lerp_keys(c["floor"], y)
        for ax in c["axles"]:
            d = abs(y - ax)
            if d < arch:
                zb = max(zb, r + math.sqrt(arch * arch - d * d))
        low = zb + min(0.13, (zt - zb) * 0.3)
        shoulder = max(low + 0.02, zt - 0.14)
        ring = [(0, y, zb), (hw * 0.93, y, zb), (hw * 0.99, y, low), (hw, y, shoulder), (hw * 0.93, y, zt)]
        if bed and bed[0] <= y <= bed[1]:
            # A cabin floor stays flat, and humps over the rear wheels.
            deep = max(c["tub_floor"], zb + 0.03) if "tub" in c else zt - 0.52
            ring += [(hw * 0.84, y, zt), (hw * 0.84, y, deep), (0, y, deep)]
        else:
            ring += [(hw * 0.72, y, zt + 0.02), (hw * 0.40, y, zt + 0.035), (0, y, zt + 0.04)]
        rings.append(ring)

    def pick(i, j):
        y = (ys[i] + ys[i + 1]) / 2
        if j == 0:
            return "frame"
        if j == 1:
            return c.get("rocker", "paint")
        if j >= 5 and bed and bed[0] <= y <= bed[1]:
            return "dash" if "tub" in c else "liner"
        return c["skin"](y, j) if "skin" in c else "paint"

    return loft("Body", rings, pick)


def greenhouse(c):
    """Windows and roof: stations (y, roof height, half width at the roof), from windshield base
    to rear window base. Pillars are laid over the glass."""
    gh, W = c["cabin"], c["w"] / 2
    base = [(y, lerp_keys(c["top"], y), W * lerp_keys(c["plan"], y) * 0.91) for y, _, _ in gh]
    rings = []
    for (y, zr, rw), (_, zb, bw) in zip(gh, base):
        zr = max(zr, zb + 0.012)
        hw = min(bw, W * rw)
        rings.append([(0, y, zb - 0.01), (bw, y, zb), (hw, y, zr - 0.045), (hw * 0.88, y, zr), (0, y, zr + 0.025)])
    roof = c.get("roof", "paint")

    def pick(i, j):
        if j == 0:
            return None if "tub" in c else "frame"  # no lid over an interior
        if i == 0 or i == len(gh) - 2:  # windshield and rear window
            return "glass" if j in (1, 2, 3) else "frame"
        return "glass" if j == 1 else roof

    parts = [loft("Cabin", rings, pick)]
    paint = c.get("pillar", "paint")
    for sx in (-1, 1):
        at = lambda i, k: (sx * rings[i][k][0], rings[i][k][1], rings[i][k][2])
        parts.append(cylinder(f"PillarA_{sx}", at(0, 1), at(1, 2), 0.035, M[paint], 4))
        parts.append(cylinder(f"PillarC_{sx}", at(len(gh) - 2, 2), at(len(gh) - 1, 1), 0.055, M[paint], 4))
        for i in range(1, len(gh) - 2):
            parts.append(cylinder(f"RoofEdge_{sx}_{i}", at(i, 2), at(i + 1, 2), 0.03, M[paint], 4))
        for y in c["pillars"]:
            i = max(k for k in range(len(gh)) if gh[k][0] <= y)
            t = (y - gh[i][0]) / (gh[i + 1][0] - gh[i][0])
            top = [rings[i][2][n] + (rings[i + 1][2][n] - rings[i][2][n]) * t for n in range(3)]
            bot = [rings[i][1][n] + (rings[i + 1][1][n] - rings[i][1][n]) * t for n in range(3)]
            parts.append(cylinder(f"PillarB_{sx}_{y}", (sx * bot[0], bot[1], bot[2]), (sx * top[0], top[1], top[2]), 0.04, M["trim"], 4))
    return parts


def car_details(c):
    half, W, parts = c["len"] / 2, c["w"] / 2, []
    r, arch = c["wheel_r"], c["wheel_r"] + 0.065
    top = lambda y: lerp_keys(c["top"], y)
    wid = lambda y: W * lerp_keys(c["plan"], y)
    nose_z, tail_z = top(-half), top(half)
    nw, tw = wid(-half), wid(half)
    front, back = ("-y", -half), ("+y", half)
    # Nose: grille, headlamps, lower intake, plate.
    parts.append(strip("Grille", front, -nw * 0.42, nw * 0.42, nose_z - 0.20, nose_z - 0.05, M["frame"], out=0.006))
    for k in range(3):
        z = nose_z - 0.175 + k * 0.045
        parts.append(strip(f"GrilleBar{k}", front, -nw * 0.40, nw * 0.40, z, z + 0.012, M["chrome"], out=0.010))
    parts.append(strip("Intake", front, -nw * 0.55, nw * 0.55, c["floor"][0][1] + 0.05, c["floor"][0][1] + 0.17, M["frame"], out=0.006))
    parts.append(strip("PlateF", front, -0.16, 0.16, nose_z - 0.33, nose_z - 0.22, M["plate"], out=0.012))
    for sx in (-1, 1):
        parts.append(box(f"Head_{sx}", sx * nw * 0.48, sx * nw * 0.92, -half - 0.012, -half + 0.09, nose_z - 0.14, nose_z - 0.03, M["clear"], 0))
        parts.append(box(f"TurnF_{sx}", sx * nw * 0.80, sx * nw * 0.93, -half - 0.015, -half + 0.05, nose_z - 0.185, nose_z - 0.14, M["turn"], 0))
        parts.append(box(f"Tail_{sx}", sx * tw * 0.60, sx * tw * 0.94, half - 0.07, half + 0.014, tail_z - c.get("tail_h", 0.18), tail_z - 0.025, M["tail"], 0))
    parts.append(strip("PlateR", back, -0.16, 0.16, tail_z - 0.36, tail_z - 0.24, M["plate"], out=0.008))
    parts.append(strip("RearValance", back, -tw * 0.86, tw * 0.86, c["floor"][-1][1], c["floor"][-1][1] + 0.16, M["trim"], out=0.006))
    parts.append(cylinder("Exhaust", (-tw * 0.55, half - 0.20, c["floor"][-1][1] - 0.01), (-tw * 0.55, half + 0.03, c["floor"][-1][1] - 0.01), 0.035, M["chrome"], 8))

    for sx in (-1, 1):
        face = lambda y: sx * (wid(y) + 0.003)
        # Door shut lines and handles.
        seams = c["doors"]
        for y in seams:
            z0 = c["floor"][1][1] + 0.12
            for a in c["axles"]:
                if abs(y - a) < arch:
                    z0 = max(z0, r + math.sqrt(arch * arch - (y - a) ** 2) + 0.04)
            z1 = top(y) - 0.14
            parts.append(mesh_from(f"Seam_{sx}_{y}", [(face(y), y, z0), (face(y), y + 0.012, z0), (face(y), y + 0.012, z1), (face(y), y, z1)],
                                   [(0, 1, 2, 3)], M["seam"]))
        for y in seams[1:]:
            parts.append(box(f"Handle_{sx}_{y}", face(y - 0.2), face(y - 0.2) + sx * 0.016, y - 0.27, y - 0.11, top(y) - 0.23, top(y) - 0.195, M["chrome"], 0))
        # Mirrors at the foot of the windshield pillar.
        ym = c["cabin"][0][0] + 0.22
        zm = top(ym)
        parts.append(box(f"MirrorStalk_{sx}", sx * (wid(ym) - 0.10), sx * (wid(ym) + 0.04), ym - 0.02, ym + 0.05, zm + 0.02, zm + 0.06, M["trim"], 0))
        parts.append(box(f"Mirror_{sx}", sx * (wid(ym) + 0.02), sx * (wid(ym) + 0.16), ym - 0.05, ym + 0.07, zm + 0.03, zm + 0.16, M[c.get("pillar", "paint")], 0.025, ))
        # Arch lips.
        for a in c["axles"]:
            parts.append(arc_band(f"Arch_{sx}_{a}", *sorted((sx * (wid(a) - 0.06), sx * (wid(a) + 0.012))), a, r, arch - 0.005, arch + c.get("flare", 0.035), M["trim"], 0, 180, 6))
    return parts


def build_car(c):
    parts = [car_body(c)] + greenhouse(c) + car_details(c)
    for i, a in enumerate(c["axles"]):
        for sx in (-1, 1):
            parts += wheel(f"Wheel_{i}_{sx}", sx, c["w"] / 2 - 0.015, a, c["wheel_r"], c.get("tire_w", 0.23),
                           rim=c.get("rim", "rim"), spokes=c.get("spokes", 5), seg=c.get("seg", 12))
    return parts


def sedan_spec():
    return {
        "len": 4.8, "w": 1.85, "wheel_r": 0.335, "axles": (-1.45, 1.37),
        "floor": [(-2.4, 0.30), (-2.0, 0.19), (2.0, 0.19), (2.4, 0.34)],
        "top": [(-2.4, 0.66), (-2.24, 0.76), (-1.6, 0.87), (-0.95, 0.96), (0.4, 0.98), (1.5, 1.02), (2.3, 1.00), (2.4, 0.92)],
        "plan": [(-2.4, 0.80), (-2.2, 0.91), (-1.7, 0.99), (-0.5, 1.0), (1.4, 0.99), (2.1, 0.93), (2.4, 0.84)],
        "cabin": [(-0.98, 0.0, 0.80), (-0.28, 1.41, 0.67), (0.35, 1.45, 0.68), (0.85, 1.40, 0.66), (1.62, 0.0, 0.76)],
        "pillars": [0.20], "doors": (-0.93, 0.16, 1.02),
    }


def suv_spec():
    return {
        "len": 4.8, "w": 1.95, "wheel_r": 0.385, "axles": (-1.47, 1.38), "rocker": "trim", "flare": 0.07,
        "floor": [(-2.4, 0.40), (-2.0, 0.27), (2.0, 0.27), (2.4, 0.46)],
        "top": [(-2.4, 0.86), (-2.22, 0.99), (-1.6, 1.08), (-0.95, 1.16), (0.5, 1.17), (2.0, 1.19), (2.4, 1.14)],
        "plan": [(-2.4, 0.84), (-2.2, 0.93), (-1.7, 0.99), (0.0, 1.0), (1.8, 0.98), (2.4, 0.90)],
        "cabin": [(-0.98, 0.0, 0.83), (-0.38, 1.70, 0.73), (0.6, 1.75, 0.74), (1.92, 1.69, 0.72), (2.34, 0.0, 0.80)],
        "pillars": [0.18, 1.28], "doors": (-0.93, 0.14, 1.12), "tail_h": 0.30, "spokes": 6,
    }


def van_spec():
    return {
        "len": 4.9, "w": 1.95, "wheel_r": 0.345, "axles": (-1.55, 1.45),
        "floor": [(-2.45, 0.33), (-2.05, 0.21), (2.05, 0.21), (2.45, 0.38)],
        "top": [(-2.45, 0.72), (-2.28, 0.87), (-1.75, 1.00), (-1.45, 1.06), (0.6, 1.10), (2.3, 1.12), (2.45, 1.06)],
        "plan": [(-2.45, 0.82), (-2.25, 0.92), (-1.75, 0.99), (0.0, 1.0), (2.0, 0.98), (2.45, 0.91)],
        "cabin": [(-1.52, 0.0, 0.86), (-0.72, 1.72, 0.78), (0.4, 1.80, 0.79), (2.12, 1.73, 0.78), (2.41, 0.0, 0.84)],
        "pillars": [-0.38, 0.72, 1.62], "doors": (-1.02, 0.02, 1.22), "tail_h": 0.34,
    }


def pickup_spec():
    return {
        "len": 5.6, "w": 2.0, "wheel_r": 0.405, "axles": (-1.85, 1.75), "rocker": "trim", "flare": 0.085, "tire_w": 0.27,
        "floor": [(-2.8, 0.50), (-2.4, 0.36), (2.4, 0.38), (2.8, 0.52)],
        "top": [(-2.8, 1.08), (-2.66, 1.17), (-1.9, 1.23), (-1.25, 1.30), (0.2, 1.30), (0.9, 1.32), (2.8, 1.32)],
        "plan": [(-2.8, 0.89), (-2.6, 0.96), (-2.0, 1.0), (2.6, 0.99), (2.8, 0.96)],
        "cabin": [(-1.28, 0.0, 0.85), (-0.72, 1.86, 0.75), (0.2, 1.90, 0.76), (0.72, 1.86, 0.76), (0.86, 0.0, 0.84)],
        "pillars": [-0.14], "doors": (-1.20, -0.18, 0.72), "bed": (0.98, 2.68), "tail_h": 0.40, "spokes": 6,
    }


def hatch_spec():
    """A 2009 small five-door hatchback: the dealer's cheap used car."""
    return {
        "len": 4.1, "w": 1.7, "wheel_r": 0.31, "axles": (-1.28, 1.26),
        "floor": [(-2.05, 0.30), (-1.7, 0.18), (1.7, 0.18), (2.05, 0.36)],
        "top": [(-2.05, 0.66), (-1.9, 0.77), (-1.35, 0.88), (-0.85, 0.95), (0.4, 0.98), (1.6, 1.02), (2.05, 0.98)],
        "plan": [(-2.05, 0.80), (-1.85, 0.92), (-1.4, 0.99), (0.0, 1.0), (1.6, 0.98), (2.05, 0.88)],
        "cabin": [(-0.90, 0.0, 0.80), (-0.22, 1.45, 0.70), (0.5, 1.52, 0.72), (1.55, 1.46, 0.70), (2.0, 0.0, 0.80)],
        "pillars": [0.2, 1.1], "doors": (-0.85, 0.15, 1.05),
    }


def crossover_spec():
    """A new compact crossover, the dealer's new car."""
    return {
        "len": 4.4, "w": 1.82, "wheel_r": 0.35, "axles": (-1.36, 1.32), "rocker": "trim", "flare": 0.05,
        "floor": [(-2.2, 0.36), (-1.8, 0.23), (1.8, 0.23), (2.2, 0.42)],
        "top": [(-2.2, 0.76), (-2.04, 0.89), (-1.45, 0.99), (-0.9, 1.06), (0.4, 1.08), (1.7, 1.10), (2.2, 1.05)],
        "plan": [(-2.2, 0.83), (-2.0, 0.93), (-1.5, 0.99), (0.0, 1.0), (1.7, 0.98), (2.2, 0.90)],
        "cabin": [(-0.90, 0.0, 0.82), (-0.26, 1.54, 0.72), (0.6, 1.60, 0.73), (1.66, 1.53, 0.70), (2.14, 0.0, 0.80)],
        "pillars": [0.18, 1.2], "doors": (-0.85, 0.14, 1.1), "spokes": 6,
    }


def painted(color, spec):
    """A civilian car in its own body color (materials() resets the paint for the next model)."""
    M["paint"] = material("Paint_Color", color, rough=0.22, metal=0.3)
    return build_car(spec)


def police_interior(floor):
    """Patrol cabin at real size, seen through the glass: dash, wheel, two front seats, the
    computer on its console mount, the prisoner partition and the molded rear bench."""
    parts = [
        box("Dash", -0.78, 0.78, -1.02, -0.72, 0.72, 0.96, M["dash"], 0.04, 1),
        box("DashPad", -0.78, 0.78, -1.02, -0.69, 0.96, 0.99, M["trim"], 0),
        box("ClusterHood", 0.23, 0.53, -0.80, -0.68, 0.99, 1.05, M["trim"], 0),
        box("Console", -0.13, 0.13, -0.72, 0.22, floor, 0.66, M["trim"], 0.02, 1),
        # The computer: keyboard on its mount, screen turned to the driver.
        box("MdtArm", -0.04, 0.0, -0.57, -0.53, 0.66, 0.90, M["frame"], 0),
        box("MdtKeys", -0.17, 0.15, -0.60, -0.40, 0.90, 0.925, M["frame"], 0),
    ]
    screen = [box("MdtLid", -0.17, 0.15, -0.63, -0.605, 0.92, 1.14, M["frame"], 0),
              box("MdtScreen", -0.155, 0.135, -0.606, -0.602, 0.935, 1.125, M["screen"], 0)]
    for o in screen:
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        o.data.transform(Matrix.Translation((-0.01, -0.615, 0)) @ Matrix.Rotation(math.radians(-18), 4, "Z")
                         @ Matrix.Translation((0.01, 0.615, 0)))
    parts += screen
    # Steering wheel: 37 cm, leaning with the column.
    wy, wz = -0.52, 0.89
    bpy.ops.mesh.primitive_torus_add(major_radius=0.175, minor_radius=0.017, location=(0.38, wy, wz),
                                     rotation=(math.radians(-68), 0, 0), major_segments=16, minor_segments=4)
    ring = bpy.context.active_object
    ring.data.materials.append(M["frame"])
    parts.append(ring)
    parts.append(cylinder("Column", (0.38, -0.74, 0.80), (0.38, wy, wz), 0.028, M["trim"], 6))
    for a in (0, 180, 270):
        d = math.radians(a)
        tip = (0.38 + 0.175 * math.cos(d), wy + 0.175 * math.sin(d) * math.cos(math.radians(68)),
               wz - 0.175 * math.sin(d) * math.sin(math.radians(68)))
        parts.append(cylinder(f"Spoke_{a}", (0.38, wy, wz), tip, 0.014, M["frame"], 4))
    for sx in (-1, 1):
        x = sx * 0.39
        parts.append(box(f"SeatBase_{sx}", x - 0.20, x + 0.20, -0.20, 0.20, floor, 0.50, M["frame"], 0))
        parts.append(box(f"Seat_{sx}", x - 0.25, x + 0.25, -0.28, 0.24, 0.50, 0.62, M["seat"], 0.04, 1))
        parts.append(prism(f"Back_{sx}", [(0.15, 0.58), (0.29, 0.58), (0.43, 1.17), (0.32, 1.19)], x - 0.24, x + 0.24, M["seat"], 0))
        parts.append(box(f"Headrest_{sx}", x - 0.12, x + 0.12, 0.33, 0.43, 1.21, 1.37, M["seat"], 0.03, 1))
    # Partition: solid below the belt line, a barred window above.
    py = 0.52
    parts.append(box("Partition", -0.77, 0.77, py, py + 0.035, floor, 0.98, M["trim"], 0))
    parts.append(cylinder("CageTop", (-0.60, py + 0.02, 1.36), (0.60, py + 0.02, 1.36), 0.022, M["frame"], 4))
    for sx in (-1, 1):
        parts.append(cylinder(f"CagePost_{sx}", (sx * 0.74, py + 0.02, 0.98), (sx * 0.60, py + 0.02, 1.36), 0.022, M["frame"], 4))
    for i in range(-3, 4):
        parts.append(cylinder(f"CageBar_{i}", (i * 0.16, py + 0.02, 0.98), (i * 0.16, py + 0.02, 1.36), 0.008, M["frame"], 4))
    parts.append(box("Bench", -0.74, 0.74, 0.76, 1.18, floor, 0.76, M["liner"], 0.05, 1))
    parts.append(prism("BenchBack", [(1.12, 0.70), (1.28, 0.70), (1.42, 1.12), (1.30, 1.14)], -0.72, 0.72, M["liner"], 0))
    return parts


def police_parts():
    c = sedan_spec()
    k = 5.1 / c["len"]
    c.update({"len": 5.1, "w": 1.90, "wheel_r": 0.35, "axles": (-1.55, 1.47), "rim": "frame", "spokes": 8,
              "roof": "paint", "pillar": "black", "rocker": "black", "seg": 18})
    for key in ("floor", "top", "plan"):
        c[key] = [(y * k, v) for y, v in c[key]]
    c["cabin"] = [(y * k, z * (1.47 / 1.45), w) for y, z, w in c["cabin"]]
    c["pillars"] = [0.21]
    c["doors"] = (-0.99, 0.17, 1.09)
    c["skin"] = lambda y, j: "paint" if -0.99 < y < 1.09 and j < 4 else "black"
    c["tub"], c["tub_floor"] = (-1.02, 1.44), 0.36
    # The doors need stations at their edges, so the white starts and stops on a clean line.
    for y in (-0.99, 1.09):
        for off in (-0.001, 0.001):
            c["plan"] = sorted(c["plan"] + [(y + off, lerp_keys(c["plan"], y + off))])
    parts = build_car(c) + police_interior(c["tub_floor"])
    half, W = c["len"] / 2, c["w"] / 2
    for sx in (-1, 1):
        face = ("+x", W + 0.004) if sx > 0 else ("-x", -(W + 0.004))
        # On the front door, under its handle.
        parts.append(lettering("POLICE", face, sx * -0.42, 0.60, 0.15, M["letters"], out=0.004))
        parts.append(lettering("NORTHWOOD", face, sx * -0.42, 0.44, 0.065, M["letters"], out=0.004))
    # Light bar base and its center lamp; the game adds the two flashing lenses at this height.
    parts.append(box("BarBase", -0.55, 0.55, 0.10, 0.42, 1.47, 1.505, M["frame"], 0))
    parts.append(box("BarMid", -0.08, 0.08, 0.12, 0.40, 1.505, 1.57, M["clear"], 0))
    for sx in (-1, 1):
        parts.append(cylinder(f"PushUpright_{sx}", (sx * 0.42, -half - 0.09, 0.30), (sx * 0.42, -half - 0.09, 0.82), 0.028, M["frame"], 6))
        parts.append(cylinder(f"PushArm_{sx}", (sx * 0.42, -half - 0.09, 0.40), (sx * 0.42, -half + 0.08, 0.40), 0.025, M["frame"], 6))
    for z in (0.52, 0.76):
        parts.append(cylinder(f"PushBar_{z}", (-0.52, -half - 0.09, z), (0.52, -half - 0.09, z), 0.026, M["frame"], 6))
    ym = -0.86
    parts.append(cylinder("Spotlight", (W * 0.93, ym - 0.05, 1.12), (W * 0.93, ym + 0.08, 1.12), 0.065, M["chrome"], 10))
    parts.append(cylinder("Antenna", (-0.3, 1.9, 1.02), (-0.3, 2.0, 1.55), 0.006, M["frame"], 4))
    return parts


# ---- fire apparatus -------------------------------------------------------


def lamp_bar(name, y, z, half_w):
    parts = [box(f"{name}_Base", -half_w, half_w, y - 0.16, y + 0.16, z, z + 0.04, M["frame"], 0)]
    n = 5
    for i in range(n):
        x0 = -half_w + 0.02 + i * (2 * half_w - 0.04) / n
        parts.append(box(f"{name}_{i}", x0, x0 + (2 * half_w - 0.04) / n - 0.02, y - 0.14, y + 0.14, z + 0.04, z + 0.15,
                         M["clear" if i == 2 else "red"], 0))
    return parts


def fire_cab(front, W):
    """A tilt cab, flat faced: 3.2 m from the front bumper's back edge."""
    back = front + 3.1
    profile = [(front, 0.72), (front, 1.78), (front + 0.22, 2.62), (front + 0.55, 2.74), (back, 2.74), (back, 0.72)]
    cab = prism("Cab", profile, -W, W, M["fire"], 0.06)
    parts = [cab]
    parts.append(prism("RoofWhite", [(front + 0.5, 2.74), (front + 0.62, 2.82), (back - 0.03, 2.82), (back - 0.01, 2.74)], -W + 0.04, W - 0.04, M["body"], 0.02))
    # Windshield on the raked face, split by a center post.
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 0.04, sx * (W - 0.10)))
        verts = [(x, front + (z - 1.78) * 0.22 / 0.84 - 0.008, z) for x, z in ((x0, 1.84), (x1, 1.84), (x1, 2.54), (x0, 2.54))]
        parts.append(mesh_from(f"Windshield_{sx}", verts, [(0, 1, 2, 3)], M["glass"]))
        face = ("+x", W) if sx > 0 else ("-x", -W)
        for nm, y0, y1 in (("Front", front + 0.34, front + 1.38), ("Crew", front + 1.72, back - 0.24)):
            u0, u1 = sorted((sx * y0, sx * y1))
            parts.append(strip(f"Win_{nm}_{sx}", face, u0, u1, 1.72, 2.50, M["glass"], out=0.006))
            parts.append(strip(f"DoorLine_{nm}_{sx}", face, u0 - 0.05, u0 - 0.035, 0.80, 2.56, M["seam"], out=0.004))
            parts.append(strip(f"DoorLine2_{nm}_{sx}", face, u1 + 0.035, u1 + 0.05, 0.80, 2.56, M["seam"], out=0.004))
            hy = y1 - 0.14
            parts.append(box(f"Handle_{nm}_{sx}", sx * W, sx * (W + 0.03), hy - 0.07, hy + 0.07, 1.52, 1.57, M["chrome"], 0))
            parts.append(cylinder(f"Grab_{nm}_{sx}", (sx * (W + 0.045), y0 - 0.12, 1.15), (sx * (W + 0.045), y0 - 0.12, 2.25), 0.018, M["chrome"], 6))
        # Mirror on its arm.
        parts.append(cylinder(f"MirrorArm_{sx}", (sx * W, front + 0.26, 2.20), (sx * (W + 0.24), front - 0.02, 2.14), 0.02, M["frame"], 6))
        parts.append(box(f"Mirror_{sx}", sx * (W + 0.18), sx * (W + 0.34), front - 0.06, front + 0.04, 1.68, 2.16, M["chrome"], 0.02))
        parts.append(box(f"Head_{sx}", sx * 0.68, sx * 1.04, front - 0.025, front + 0.02, 0.96, 1.16, M["clear"], 0))
        parts.append(box(f"Turn_{sx}", sx * 1.06, sx * 1.18, front - 0.025, front + 0.02, 0.96, 1.16, M["turn"], 0))
        parts.append(box(f"FrontWarn_{sx}", sx * 0.78, sx * 1.14, front - 0.025, front + 0.02, 1.42, 1.60, M["red"], 0))
    parts.append(box("Grille", -0.55, 0.55, front - 0.03, front + 0.02, 0.86, 1.50, M["chrome"], 0.012))
    for i in range(6):
        parts.append(strip(f"Slat{i}", ("-y", front - 0.03), -0.50, 0.50, 0.92 + i * 0.09, 0.955 + i * 0.09, M["frame"], out=0.004))
    parts.append(box("Bumper", -W - 0.02, W + 0.02, front - 0.45, front + 0.05, 0.62, 0.90, M["chrome"], 0.05))
    parts.append(box("BumperTray", -0.55, 0.55, front - 0.40, front - 0.05, 0.90, 0.95, M["hose"], 0.02))
    parts.append(cylinder("Siren", (0.78, front - 0.36, 0.99), (0.78, front - 0.10, 0.99), 0.09, M["chrome"], 10))
    parts.append(lettering("NORTHWOOD FIRE", ("-y", front - 0.008), 0.0, 1.66, 0.11, M["gold"], out=0.004))
    parts += lamp_bar("CabBar", front + 0.95, 2.82, 0.95)
    for sx in (-1, 1):
        face = ("+x", W) if sx > 0 else ("-x", -W)
        u0, u1 = sorted((sx * (front + 0.02), sx * (back - 0.02)))
        parts.append(strip(f"CabStripe_{sx}", face, u0, u1, 1.28, 1.44, M["body"], out=0.010))
        parts.append(lettering("NORTHWOOD FIRE", face, sx * (front + 2.35), 1.63, 0.10, M["gold"], out=0.010))
    return parts


def fire_wheels(W, front_axle, rear_axles):
    parts = []
    for sx in (-1, 1):
        parts += wheel(f"F_{sx}", sx, W - 0.02, front_axle, 0.56, 0.36, rim="chrome", spokes=8, seg=22)
        for i, y in enumerate(rear_axles):
            parts += wheel(f"R{i}_{sx}", sx, W - 0.02, y, 0.56, 0.52, rim="chrome", spokes=8, seg=22)
    for y in [front_axle] + list(rear_axles):
        for sx in (-1, 1):
            parts.append(arc_band(f"Fender_{sx}_{y}", *sorted((sx * (W - 0.05), sx * (W + 0.04))), y, 0.56, 0.62, 0.71, M["frame"], 0, 180, 12))
    return parts


def rear_end(rear, W, z_top):
    parts = chevrons("Chevron", ("+y", rear), -W + 0.03, W - 0.03, 0.80, z_top - 0.05, 0.19, (M["fire"], M["lime"]), out=0.006)
    for sx in (-1, 1):
        for z, mat in ((1.02, "red"), (1.24, "turn"), (z_top - 0.22, "red")):
            parts.append(box(f"Rear_{sx}_{z}", sx * (W - 0.24), sx * (W - 0.06), rear - 0.02, rear + 0.03, z, z + 0.17, M[mat], 0))
    parts.append(box("RearStep", -W, W, rear, rear + 0.32, 0.55, 0.66, M["diamond"], 0.01))
    return parts


def rig_body(name, y0, y1, W, z_top, axles, doors, well=0.66, hub=0.56):
    """A body with its wheel wells open and compartment doors down each side."""
    body = box(name, -W, W, y0, y1, 0.62, z_top, M["fire"], 0.04)
    for y in axles:
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=well, depth=2 * W + 0.4, location=(0, y, hub),
                                            rotation=(0, math.radians(90), 0))
        cutter = bpy.context.active_object
        cutter.data.materials.append(M["frame"])  # the inside of the well
        mod = body.modifiers.new("Well", "BOOLEAN")
        mod.operation, mod.object, mod.solver = "DIFFERENCE", cutter, "EXACT"
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
    parts = [body, box(f"{name}_Core", -0.55, 0.55, y0, y1, 0.45, 0.80, M["frame"], 0)]
    white, M["body"] = M["body"], M["fire"]  # compartment() skins its doors in the body color
    for sx in (-1, 1):
        for i, (a, b, z0, z1) in enumerate(doors):
            parts += compartment(f"{name}_Door{i}_{sx}", sx, sx * W, a, b, z0, z1)
    M["body"] = white
    for sx in (-1, 1):
        face = ("+x", W) if sx > 0 else ("-x", -W)
        u0, u1 = sorted((sx * y0, sx * y1))
        parts.append(strip(f"{name}_Stripe_{sx}", face, u0, u1, 1.28, 1.44, M["body"], out=0.026))
    return parts


def ladder_run(name, x, width, y0, z0, y1, z1, rung=0.32, rail=0.035):
    """A ladder from (y0, z0) to (y1, z1), its two rails at x +- width / 2."""
    parts = [cylinder(f"{name}_Rail{sx}", (x + sx * width / 2, y0, z0), (x + sx * width / 2, y1, z1), rail, M["alum"], 4) for sx in (-1, 1)]
    n = int(math.hypot(y1 - y0, z1 - z0) / rung)
    for i in range(1, n):
        t = i / n
        y, z = y0 + (y1 - y0) * t, z0 + (z1 - z0) * t
        parts.append(cylinder(f"{name}_Rung{i}", (x - width / 2, y, z), (x + width / 2, y, z), 0.016, M["alum"], 4))
    return parts


def engine_parts():
    """A pumper: cab, pump panel, hose body. 9.8 m over its bumpers, 2.5 m wide."""
    W, front, rear = 1.25, -4.45, 4.55
    parts = fire_cab(front, W)
    y = front + 3.2
    parts.append(box("PumpHouse", -W, W, y, y + 1.25, 0.72, 2.20, M["alum"], 0.03))
    parts.append(box("PumpFrame", -W - 0.01, W + 0.01, y + 0.04, y + 1.21, 2.20, 2.28, M["fire"], 0.01))
    for sx in (-1, 1):
        x = sx * W
        for i, (dy, z, r) in enumerate(((0.32, 1.85, 0.11), (0.62, 1.85, 0.07), (0.90, 1.85, 0.11), (0.40, 1.15, 0.13), (0.86, 1.15, 0.09), (0.62, 1.48, 0.06))):
            parts.append(cylinder(f"Gauge_{sx}_{i}", (x, y + dy, z), (x + sx * 0.05, y + dy, z), r, M["chrome"], 12))
            parts.append(cylinder(f"Cap_{sx}_{i}", (x + sx * 0.05, y + dy, z), (x + sx * 0.06, y + dy, z), r * 0.65, M["gold" if r > 0.1 else "frame"], 8))
        parts.append(box(f"PumpStep_{sx}", sx * (W - 0.05), sx * (W + 0.14), y + 0.05, y + 1.20, 0.60, 0.66, M["diamond"], 0.01))
    by0, axle = y + 1.28, 2.25
    parts += rig_body("Hose", by0, rear, W, 2.05, (axle,),
                      [(by0 + 0.05, axle - 0.75, 0.70, 1.98), (axle - 0.66, axle + 0.66, 1.30, 1.98), (axle + 0.75, rear - 0.05, 0.70, 1.98)])
    for sx in (-1, 1):
        parts.append(box(f"HoseWall_{sx}", sx * (W - 0.12), sx * W, by0, rear, 2.05, 2.34, M["fire"], 0.02))
    for i in range(10):  # flaked supply hose
        x = -1.08 + i * 0.216
        parts.append(box(f"Hose_{i}", x, x + 0.18, by0 + 0.08, rear - 0.05 - 0.10 * (i % 2), 2.05, 2.22 + 0.05 * (i % 3), M["hose"], 0.02))
    parts += ladder_run("SideLadder", -W - 0.09, 0.02, by0, 2.14, rear + 0.1, 2.14)
    parts += ladder_run("SideLadder2", -W - 0.09, 0.02, by0, 2.46, rear + 0.1, 2.46)
    for yy in (by0 + 0.4, rear - 0.5):
        parts.append(box(f"LadderArm_{yy}", -W - 0.11, -W + 0.02, yy, yy + 0.08, 2.08, 2.50, M["frame"], 0))
    parts.append(cylinder("Suction", (W + 0.08, by0, 2.42), (W + 0.08, rear, 2.42), 0.09, M["frame"], 8))
    parts += rear_end(rear, W, 2.05)
    parts += lamp_bar("RearBar", rear - 0.22, 2.34, 0.55)
    parts += fire_wheels(W, front + 1.42, (axle,))
    return parts


def ladder_parts():
    """A rear-mount aerial: cab, long body, turntable and ladder over the cab. 11.8 m, 2.5 m wide."""
    W, front, rear = 1.25, -5.45, 5.55
    parts = fire_cab(front, W)
    by0, axles = front + 3.22, (2.35, 3.75)
    parts += rig_body("Deck", by0, rear, W, 1.95, axles,
                      [(by0 + 0.05, by0 + 1.15, 0.70, 1.88), (by0 + 1.22, axles[0] - 0.75, 0.70, 1.88),
                       (axles[0] - 0.66, axles[1] + 0.66, 1.33, 1.88), (axles[1] + 0.75, rear - 0.05, 0.70, 1.88)])
    parts.append(box("DeckPlate", -W + 0.02, W - 0.02, by0, rear, 1.95, 2.00, M["diamond"], 0.008))
    table_y = 3.6
    parts.append(cylinder("Turntable", (0, table_y, 2.00), (0, table_y, 2.30), 0.85, M["alum"], 20))
    parts.append(box("Pedestal", -0.55, 0.55, table_y - 0.45, table_y + 0.55, 2.30, 2.95, M["fire"], 0.04))
    parts.append(box("Control", 0.62, 0.95, table_y - 0.15, table_y + 0.25, 2.30, 2.90, M["alum"], 0.03))
    # Three nested sections, stowed forward over the cab.
    for i, (width, y0, y1, lift) in enumerate(((1.05, table_y + 0.9, -2.2, 0.0), (0.88, table_y + 0.2, -3.9, 0.07), (0.72, table_y - 0.6, front + 0.3, 0.14))):
        z0, z1 = 3.00 + lift, 3.14 + lift
        parts += ladder_run(f"Fly{i}", 0, width, y0, z0, y1, z1, rail=0.04)
        parts += ladder_run(f"FlyTop{i}", 0, width, y0, z0 + 0.34, y1, z1 + 0.34, rung=99, rail=0.025)
        steps = int(abs(y1 - y0) / 0.9)
        for k in range(steps + 1):
            t = k / steps
            y, z = y0 + (y1 - y0) * t, z0 + (z1 - z0) * t
            for sx in (-1, 1):
                parts.append(cylinder(f"Post{i}_{k}_{sx}", (sx * width / 2, y, z), (sx * width / 2, y, z + 0.34), 0.018, M["alum"], 4))
    parts.append(box("Rest", -0.6, 0.6, -2.1, -1.9, 2.00, 3.00, M["fire"], 0.02))
    for sx in (-1, 1):
        for y in (by0 + 1.18, rear - 0.55):  # outriggers, stowed
            parts.append(box(f"Outrigger_{sx}_{y}", sx * (W - 0.02), sx * (W + 0.03), y - 0.14, y + 0.14, 0.45, 1.20, M["diamond"], 0.008))
    parts += rear_end(rear, W, 1.95)
    parts += lamp_bar("RearBar", rear - 0.22, 2.00, 0.55)
    parts += fire_wheels(W, front + 1.42, axles)
    return parts


def rescue_parts():
    """A walk-around heavy rescue: cab, then a tall body that is all compartments, on tandem
    rear axles, with coffin lids and a stowed light tower on the roof. 10.2 m, 2.5 m wide."""
    W, front, rear = 1.25, -4.65, 4.78
    parts = fire_cab(front, W)
    by0, axles, top = front + 3.22, (1.95, 3.35), 2.90
    a, b = axles[0] - 0.75, axles[1] + 0.75
    parts += rig_body("Box", by0, rear, W, top, axles,
                      [(by0 + 0.05, by0 + 1.33, 0.70, 2.80), (by0 + 1.40, a, 0.70, 2.80),
                       (a + 0.09, (a + b) / 2 - 0.04, 1.33, 2.80), ((a + b) / 2 + 0.04, b - 0.09, 1.33, 2.80),
                       (b, rear - 0.05, 0.70, 2.80)])
    parts.append(box("RoofPlate", -W + 0.02, W - 0.02, by0, rear, top, top + 0.04, M["diamond"], 0.008))
    mid = (by0 + rear) / 2
    for sx in (-1, 1):
        face = ("+x", W) if sx > 0 else ("-x", -W)
        for k, (y0, y1) in enumerate(((by0 + 0.08, mid - 0.04), (mid + 0.04, rear - 0.10))):
            parts.append(box(f"Coffin_{sx}_{k}", sx * (W - 0.55), sx * (W - 0.04), y0, y1, top + 0.04, top + 0.28, M["alum"], 0.03))
        parts.append(lettering("RESCUE", face, sx * (a + b) / 2, 2.14, 0.26, M["gold"], out=0.030))
        # Scene lights high on the body.
        for y in (by0 + 0.68, rear - 0.36):
            parts.append(box(f"Scene_{sx}_{y}", sx * (W - 0.02), sx * (W + 0.04), y - 0.16, y + 0.16, 2.82, 2.89, M["clear"], 0))
    # The light tower, folded flat down the middle of the roof.
    parts.append(box("TowerBase", -0.18, 0.18, by0 + 0.15, by0 + 0.55, top + 0.04, top + 0.20, M["frame"], 0.01))
    parts.append(cylinder("Tower", (0, by0 + 0.35, top + 0.17), (0, by0 + 2.60, top + 0.17), 0.06, M["alum"], 8))
    for i in range(4):
        x = -0.36 + i * 0.24
        parts.append(box(f"TowerLamp_{i}", x - 0.10, x + 0.10, by0 + 2.60, by0 + 2.78, top + 0.08, top + 0.26, M["frame"], 0.02))
        parts.append(box(f"TowerLens_{i}", x - 0.08, x + 0.08, by0 + 2.78, by0 + 2.80, top + 0.10, top + 0.24, M["clear"], 0))
    # Front bumper winch and its hook.
    parts.append(box("Winch", -0.30, 0.30, front - 0.54, front - 0.42, 0.66, 0.86, M["frame"], 0.02))
    parts.append(cylinder("WinchDrum", (-0.22, front - 0.55, 0.76), (0.22, front - 0.55, 0.76), 0.06, M["chrome"], 10))
    parts += rear_end(rear, W, top)
    parts += ladder_run("RoofLadder", W - 0.45, 0.36, rear + 0.14, 0.70, rear + 0.06, top + 0.30)
    parts += lamp_bar("RearBar", rear - 0.22, top + 0.04, 0.55)
    parts += fire_wheels(W, front + 1.42, axles)
    return parts


def oval_tank(name, y0, y1, rx, rz, cz, mat, sides=24):
    """An elliptical tank lying along y, with flat heads."""
    ring = [(rx * math.cos(2 * math.pi * i / sides), cz + rz * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
    verts = [(x, y, z) for y in (y0, y1) for x, z in ring]
    faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
    faces += [tuple(reversed(range(sides))), tuple(range(sides, 2 * sides))]
    return mesh_from(name, verts, faces, mat)


def tender_parts():
    """A water tender: cab, a short pump panel, an elliptical tank of about 3,000 gallons on
    tandem axles, a folded drop tank racked on one side, hard suction hose on the other and a
    dump chute at the back. 9.6 m over its bumpers, 2.5 m wide."""
    W, front, rear = 1.25, -4.35, 4.48
    parts = fire_cab(front, W)
    y = front + 3.2
    parts.append(box("PumpHouse", -W, W, y, y + 0.80, 0.72, 2.10, M["alum"], 0.03))
    parts.append(box("PumpFrame", -W - 0.01, W + 0.01, y + 0.04, y + 0.76, 2.10, 2.18, M["fire"], 0.01))
    for sx in (-1, 1):
        x = sx * W
        for i, (dy, z, r) in enumerate(((0.24, 1.75, 0.11), (0.56, 1.75, 0.07), (0.26, 1.15, 0.13), (0.60, 1.15, 0.09))):
            parts.append(cylinder(f"Gauge_{sx}_{i}", (x, y + dy, z), (x + sx * 0.05, y + dy, z), r, M["chrome"], 12))
            parts.append(cylinder(f"Cap_{sx}_{i}", (x + sx * 0.05, y + dy, z), (x + sx * 0.06, y + dy, z), r * 0.65, M["gold" if r > 0.1 else "frame"], 8))
        parts.append(box(f"PumpStep_{sx}", sx * (W - 0.05), sx * (W + 0.14), y + 0.05, y + 0.76, 0.60, 0.66, M["diamond"], 0.01))
    t0, t1, axles = y + 0.90, rear - 0.14, (2.0, 3.4)
    parts.append(box("Chassis", -0.55, 0.55, y + 0.78, rear, 0.62, 1.20, M["frame"], 0))
    parts.append(oval_tank("Tank", t0, t1, 1.06, 0.82, 2.02, M["fire"]))
    for k, yy in enumerate((t0 + 0.02, (t0 + t1) / 2, t1 - 0.10)):  # bands round the tank
        parts.append(oval_tank(f"Band{k}", yy, yy + 0.08, 1.075, 0.835, 2.02, M["body"]))
    parts.append(box("Catwalk", -0.30, 0.30, t0 + 0.2, t1 - 0.2, 2.80, 2.87, M["diamond"], 0.01))
    parts.append(cylinder("FillTower", (0, t0 + 0.9, 2.80), (0, t0 + 0.9, 2.96), 0.24, M["alum"], 14))
    a, b = axles[0] - 0.72, axles[1] + 0.72
    for sx in (-1, 1):
        parts.append(box(f"Deck_{sx}", sx * 0.55, sx * W, a, b, 1.27, 1.33, M["diamond"], 0.01))
        for k, (y0, y1) in enumerate(((t0, a - 0.04), (b + 0.04, rear - 0.05))):
            parts.append(box(f"Locker_{sx}_{k}", sx * 0.55, sx * W, y0, y1, 0.66, 1.30, M["fire"], 0.03))
        face = ("+x", W) if sx > 0 else ("-x", -W)
        parts.append(lettering("WATER TENDER", face, sx * (t0 + a - 0.04) / 2, 0.98, 0.12, M["gold"], out=0.010))
    # The folding drop tank: its frame and tarp, on edge in a rack over the driver's side deck.
    parts.append(box("DropTarp", 1.10, 1.20, t0 + 0.25, t1 - 0.45, 1.44, 2.34, M["hose"], 0.03))
    for z in (1.42, 1.88, 2.34):
        parts.append(cylinder(f"DropRail{z}", (1.22, t0 + 0.2, z), (1.22, t1 - 0.4, z), 0.03, M["alum"], 6))
    for k in range(5):
        yy = t0 + 0.2 + k * (t1 - t0 - 0.6) / 4
        parts.append(cylinder(f"DropPost{k}", (1.22, yy, 1.33), (1.22, yy, 2.38), 0.028, M["alum"], 6))
    # Hard suction hose in its troughs on the other side.
    for z in (1.62, 1.90):
        parts.append(cylinder(f"Suction{z}", (-1.14, t0 + 0.1, z), (-1.14, t1 - 0.1, z), 0.09, M["frame"], 8))
        for yy in (t0 + 0.6, t1 - 0.7):
            parts.append(box(f"Trough{z}_{yy}", -1.20, -0.80, yy, yy + 0.08, z - 0.13, z - 0.08, M["alum"], 0))
    # Rear panel, then the square dump chute on its swivel.
    parts.append(box("RearPanel", -W, W, rear - 0.12, rear, 0.70, 1.70, M["fire"], 0.02))
    parts.append(cylinder("DumpSwivel", (0, rear - 0.02, 1.42), (0, rear + 0.08, 1.42), 0.20, M["chrome"], 14))
    parts.append(box("DumpChute", -0.14, 0.14, rear + 0.06, rear + 0.30, 1.28, 1.56, M["alum"], 0.02))
    parts += rear_end(rear, W, 1.70)
    parts += ladder_run("RearLadder", -0.70, 0.36, rear + 0.14, 0.70, rear - 0.10, 2.90)
    parts += lamp_bar("RearBar", t1 - 0.25, 2.80, 0.55)
    parts += fire_wheels(W, front + 1.42, axles)
    return parts


def hazmat_parts():
    """A walk-in hazardous materials unit: cab, a tall box with compartments, a side entry door
    with fold-down steps and a rolled awning on the curb side, roof air units and a weather mast.
    10 m over its bumpers, 2.5 m wide."""
    W, front, rear = 1.25, -4.55, 4.68
    parts = fire_cab(front, W)
    by0, axle, top = front + 3.22, 2.25, 3.05
    mid = (by0 + 1.22, axle - 0.75)  # road side: a compartment; curb side: the entry door
    parts += rig_body("Haz", by0, rear, W, top, (axle,),
                      [(by0 + 0.05, by0 + 1.15, 0.70, 2.55), (axle - 0.66, axle + 0.66, 1.33, 2.55), (axle + 0.75, rear - 0.05, 0.70, 2.55)])
    white, M["body"] = M["body"], M["fire"]
    parts += compartment("Haz_Mid", 1, W, mid[0], mid[1], 0.70, 2.55)
    M["body"] = white
    d0, d1 = mid[0] + 0.30, mid[1] - 0.30
    curb = ("-x", -W)
    parts.append(strip("EntryFrame", curb, -d1 - 0.04, -d0 + 0.04, 0.82, 2.56, M["alum"], out=0.008))
    parts.append(strip("EntryDoor", curb, -d1, -d0, 0.86, 2.52, M["fire"], out=0.014))
    parts.append(strip("EntryWindow", curb, -d1 + 0.20, -d0 - 0.20, 1.90, 2.38, M["glass"], out=0.020))
    parts.append(box("EntryHandle", -W - 0.05, -W, d1 - 0.20, d1 - 0.08, 1.55, 1.60, M["chrome"], 0))
    for i, (out, z) in enumerate(((0.20, 0.66), (0.36, 0.40))):  # fold-down steps
        parts.append(box(f"Step_{i}", -W - out, -W - out + 0.22, d0, d1, z, z + 0.05, M["diamond"], 0.008))
    for y in (d0 - 0.05, d1 + 0.05):
        parts.append(cylinder(f"EntryRail_{y}", (-W - 0.06, y, 1.00), (-W - 0.06, y, 2.20), 0.018, M["chrome"], 6))
    for sx in (-1, 1):
        face = ("+x", W) if sx > 0 else ("-x", -W)
        u0, u1 = sorted((sx * (by0 + 0.05), sx * (rear - 0.05)))
        parts.append(strip(f"HazBand_{sx}", face, u0, u1, 2.63, 2.97, M["lime"], out=0.008))
        parts.append(lettering("HAZARDOUS MATERIALS", face, sx * (by0 + rear) / 2, 2.80, 0.22, M["frame"], out=0.014))
        parts.append(lettering("HAZMAT", face, sx * axle, 2.00, 0.26, M["gold"], out=0.030))
        for y in (by0 + 0.62, rear - 0.60):  # scene lights
            parts.append(box(f"Scene_{sx}_{y}", sx * (W - 0.02), sx * (W + 0.04), y - 0.16, y + 0.16, 2.98, 3.05, M["clear"], 0))
    parts.append(box("RoofPlate", -W + 0.02, W - 0.02, by0, rear, top, top + 0.04, M["diamond"], 0.008))
    # The rolled awning over the entry door.
    parts.append(cylinder("Awning", (-W - 0.09, by0 + 0.30, 3.04), (-W - 0.09, axle + 0.30, 3.04), 0.08, M["alum"], 10))
    for i, y in enumerate((by0 + 0.95, axle + 0.55)):  # roof air units
        parts.append(box(f"AirUnit_{i}", -0.50, 0.50, y, y + 0.95, top + 0.04, top + 0.34, M["body"], 0.06))
        parts.append(box(f"AirVent_{i}", -0.36, 0.36, y + 0.15, y + 0.80, top + 0.34, top + 0.36, M["frame"], 0))
    # The weather mast: wind cups and a vane, how a hazmat crew reads which way a plume goes.
    my = by0 + 0.45
    parts.append(cylinder("Mast", (0, my, top), (0, my, top + 0.62), 0.025, M["alum"], 8))
    parts.append(cylinder("CupArmX", (-0.20, my, top + 0.62), (0.20, my, top + 0.62), 0.008, M["frame"], 4))
    parts.append(cylinder("CupArmY", (0, my - 0.20, top + 0.62), (0, my + 0.20, top + 0.62), 0.008, M["frame"], 4))
    for i, (x, y) in enumerate(((-0.20, 0), (0.20, 0), (0, -0.20), (0, 0.20))):
        parts.append(box(f"Cup_{i}", x - 0.035, x + 0.035, my + y - 0.035, my + y + 0.035, top + 0.59, top + 0.65, M["frame"], 0.02))
    parts.append(box("Vane", -0.006, 0.006, my + 0.02, my + 0.34, top + 0.46, top + 0.52, M["red"], 0))
    parts += rear_end(rear, W, top)
    parts += ladder_run("RoofLadder", W - 0.45, 0.36, rear + 0.14, 0.70, rear + 0.06, top + 0.30)
    parts += lamp_bar("RearBar", rear - 0.22, top + 0.04, 0.55)
    parts += fire_wheels(W, front + 1.42, (axle,))
    return parts


def brush_parts():
    """A brush truck (type 6 wildland engine): a four-door heavy pickup cab, then a flatbed with
    side lockers, a water tank of about 300 gallons, the pump and a hose reel, hand tools
    strapped to the deck and a brush guard over the nose. 6.6 m over its bumpers, 2.4 m wide."""
    W = 1.13
    nose, screen, roof0, back = -3.05, -1.85, -1.45, 0.35
    front_axle, rear_axle, R = -2.30, 1.80, 0.47
    body = prism("Cab", [(nose, 0.66), (nose, 1.38), (nose + 0.14, 1.52), (screen, 1.60), (roof0, 2.24),
                         (roof0 + 0.20, 2.32), (back, 2.32), (back, 0.66)], -W + 0.08, W - 0.08, M["fire"], 0.07)
    for y in (front_axle,):  # the wheel well
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=R + 0.09, depth=2 * W + 0.4, location=(0, y, R),
                                            rotation=(0, math.radians(90), 0))
        cutter = bpy.context.active_object
        cutter.data.materials.append(M["frame"])
        mod = body.modifiers.new("Well", "BOOLEAN")
        mod.operation, mod.object, mod.solver = "DIFFERENCE", cutter, "EXACT"
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter, do_unlink=True)
    parts = [body]
    cw = W - 0.08
    parts.append(prism("RoofWhite", [(roof0 + 0.20, 2.32), (roof0 + 0.30, 2.37), (back - 0.03, 2.37), (back - 0.01, 2.32)],
                       -cw + 0.04, cw - 0.04, M["body"], 0.015))
    rake = lambda z: screen + (z - 1.60) * (roof0 - screen) / 0.64 - 0.008
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 0.03, sx * (cw - 0.09)))
        verts = [(x, rake(z), z) for x, z in ((x0, 1.66), (x1, 1.66), (x1, 2.18), (x0, 2.18))]
        parts.append(mesh_from(f"Windshield_{sx}", verts, [(0, 1, 2, 3)], M["glass"]))
        face = ("+x", cw) if sx > 0 else ("-x", -cw)
        for nm, y0, y1 in (("Front", -1.38, -0.62), ("Crew", -0.48, 0.24)):
            u0, u1 = sorted((sx * y0, sx * y1))
            parts.append(strip(f"Win_{nm}_{sx}", face, u0, u1, 1.66, 2.16, M["glass"], out=0.006))
            for k, u in enumerate((u0 - 0.05, u1 + 0.035)):
                parts.append(strip(f"DoorLine{k}_{nm}_{sx}", face, u, u + 0.015, 0.74, 2.22, M["seam"], out=0.004))
            parts.append(box(f"Handle_{nm}_{sx}", sx * cw, sx * (cw + 0.03), y1 - 0.20, y1 - 0.06, 1.46, 1.51, M["chrome"], 0))
        u0, u1 = sorted((sx * -1.62, sx * (back - 0.02)))
        parts.append(strip(f"CabStripe_{sx}", face, u0, u1, 1.14, 1.26, M["body"], out=0.010))
        parts.append(lettering("NORTHWOOD FIRE", face, sx * -0.55, 1.37, 0.085, M["gold"], out=0.010))
        parts.append(box(f"RunningBoard_{sx}", sx * (cw - 0.06), sx * (cw + 0.12), -1.75, back, 0.56, 0.62, M["diamond"], 0.01))
        parts.append(cylinder(f"MirrorArm_{sx}", (sx * cw, -1.66, 1.66), (sx * (W + 0.14), -1.78, 1.70), 0.018, M["frame"], 6))
        parts.append(box(f"Mirror_{sx}", sx * (W + 0.08), sx * (W + 0.22), -1.83, -1.74, 1.52, 1.90, M["frame"], 0.02))
        parts.append(box(f"Head_{sx}", sx * 0.62, sx * 0.94, nose - 0.02, nose + 0.02, 1.10, 1.28, M["clear"], 0))
        parts.append(box(f"FrontWarn_{sx}", sx * 0.62, sx * 0.94, nose - 0.02, nose + 0.02, 1.30, 1.38, M["red"], 0))
    parts.append(box("Grille", -0.52, 0.52, nose - 0.025, nose + 0.02, 0.92, 1.36, M["frame"], 0.01))
    for i in range(4):
        parts.append(strip(f"Slat{i}", ("-y", nose - 0.025), -0.48, 0.48, 0.97 + i * 0.10, 1.00 + i * 0.10, M["chrome"], out=0.004))
    # Steel bumper, winch and the brush guard over the grille and lamps.
    parts.append(box("Bumper", -W, W, nose - 0.25, nose + 0.04, 0.62, 0.90, M["frame"], 0.04))
    parts.append(box("Winch", -0.24, 0.24, nose - 0.30, nose - 0.20, 0.68, 0.84, M["chrome"], 0.015))
    for x in (-0.98, -0.55, 0.55, 0.98):
        parts.append(cylinder(f"Guard_{x}", (x, nose - 0.16, 0.88), (x, nose - 0.12, 1.52), 0.028, M["frame"], 8))
    for z in (1.20, 1.52):
        parts.append(cylinder(f"GuardBar_{z}", (-0.98, nose - 0.13, z), (0.98, nose - 0.13, z), 0.026, M["frame"], 8))
    parts += lamp_bar("CabBar", roof0 + 0.65, 2.37, 0.70)
    # The flatbed: frame, deck and lockers, low ones ahead of and behind the rear wheels.
    bed0, bed1 = back + 0.12, 3.02
    parts.append(box("Chassis", -0.45, 0.45, front_axle, bed1, 0.48, 0.74, M["frame"], 0))
    parts.append(box("Deck", -W, W, bed0, bed1, 1.04, 1.10, M["diamond"], 0.01))
    a, b = rear_axle - R - 0.09, rear_axle + R + 0.09
    for sx in (-1, 1):
        for k, (y0, y1, z0) in enumerate(((bed0, a, 0.62), (a + 0.02, b - 0.02, 1.10), (b, bed1, 0.62))):
            parts.append(box(f"Locker_{sx}_{k}", sx * 0.76, sx * W, y0, y1, z0, 1.56, M["fire"], 0.025))
            face = ("+x", W) if sx > 0 else ("-x", -W)
            u0, u1 = sorted((sx * (y0 + 0.05), sx * (y1 - 0.05)))
            for j, z in enumerate((z0 + 0.05, 1.49)):
                parts.append(strip(f"LockerSeam_{sx}_{k}_{j}", face, u0, u1, z, z + 0.012, M["seam"], out=0.004))
            parts.append(box(f"Latch_{sx}_{k}", sx * W, sx * (W + 0.02), (y0 + y1) / 2 - 0.08, (y0 + y1) / 2 + 0.08, 1.38, 1.42, M["chrome"], 0))
        face = ("+x", W) if sx > 0 else ("-x", -W)
        parts.append(lettering("BRUSH", face, sx * rear_axle, 1.30, 0.15, M["gold"], out=0.010))
        parts.append(arc_band(f"Fender_F_{sx}", *sorted((sx * (W - 0.10), sx * (W + 0.02))), front_axle, R, R + 0.05, R + 0.14, M["frame"], 0, 180, 12))
        parts.append(arc_band(f"Fender_R_{sx}", *sorted((sx * (W - 0.04), sx * (W + 0.02))), rear_axle, R, R + 0.05, R + 0.14, M["frame"], 0, 180, 12))
    # Water tank, its fill cap, the pump with its gauges and the booster reel.
    parts.append(box("Tank", -0.70, 0.70, bed0 + 0.06, 2.20, 1.10, 1.84, M["body"], 0.09))
    parts.append(cylinder("FillCap", (0, 0.95, 1.84), (0, 0.95, 1.94), 0.14, M["alum"], 12))
    parts.append(box("Pump", -0.36, 0.36, 2.36, 2.90, 1.10, 1.50, M["frame"], 0.04))
    parts.append(box("PumpEngine", -0.22, 0.22, 2.44, 2.80, 1.50, 1.70, M["red"], 0.05))
    for x in (-0.20, 0.04, 0.24):
        parts.append(cylinder(f"Gauge_{x}", (x, 2.90, 1.36), (x, 2.93, 1.36), 0.06, M["chrome"], 10))
    for sx in (-1, 1):
        parts.append(box(f"ReelSide_{sx}", sx * 0.40, sx * 0.46, 2.30, 2.86, 1.50, 2.12, M["alum"], 0.02))
    parts.append(cylinder("ReelHose", (-0.38, 2.58, 2.02), (0.38, 2.58, 2.02), 0.23, M["hose"], 16))
    parts.append(cylinder("ReelAxle", (-0.50, 2.58, 2.02), (0.50, 2.58, 2.02), 0.035, M["chrome"], 8))
    parts.append(cylinder("Suction", (0.86, bed0 + 0.1, 1.64), (0.86, bed1 - 0.1, 1.64), 0.07, M["frame"], 8))
    # Hand tools on the other side: a shovel and a fire rake.
    for i, x in enumerate((-0.86, -1.00)):
        parts.append(cylinder(f"Tool_{i}", (x, bed0 + 0.15, 1.60), (x, bed0 + 1.65, 1.60), 0.022, M["hose"], 6))
    parts.append(box("ShovelBlade", -0.96, -0.76, bed0 + 1.65, bed0 + 1.95, 1.57, 1.62, M["frame"], 0.01))
    parts.append(box("RakeHead", -1.12, -0.88, bed0 + 1.65, bed0 + 1.72, 1.57, 1.66, M["frame"], 0))
    # A headache rack behind the cab.
    for sx in (-1, 1):
        parts.append(cylinder(f"RackPost_{sx}", (sx * 0.95, bed0 + 0.02, 1.10), (sx * 0.95, bed0 + 0.02, 2.30), 0.03, M["alum"], 8))
    for z in (2.00, 2.30):
        parts.append(cylinder(f"RackBar_{z}", (-0.95, bed0 + 0.02, z), (0.95, bed0 + 0.02, z), 0.025, M["alum"], 8))
    # Tail: lamps, chevrons on the lockers and the step.
    parts += chevrons("Chevron", ("+y", bed1), -W + 0.03, W - 0.03, 0.70, 1.04, 0.17, (M["fire"], M["lime"]), out=0.006)
    for sx in (-1, 1):
        parts.append(box(f"Tail_{sx}", sx * (W - 0.22), sx * (W - 0.06), bed1 - 0.02, bed1 + 0.03, 1.20, 1.40, M["red"], 0))
    parts.append(box("RearStep", -W, W, bed1, bed1 + 0.28, 0.52, 0.62, M["diamond"], 0.01))
    for sx in (-1, 1):
        parts += wheel(f"F_{sx}", sx, W - 0.02, front_axle, R, 0.32, rim="chrome", spokes=8, seg=20)
        parts += wheel(f"R_{sx}", sx, W - 0.02, rear_axle, R, 0.52, rim="chrome", spokes=8, seg=20)
    return parts


def arff_parts():
    """An airport crash tender (6x6): a wide glazed cab ahead of the front axle, a tall body in
    lime yellow (the FAA's color for airfield fire trucks), a roof turret and a bumper turret.
    11.9 m over its bumpers, 3.05 m wide, 3.6 m to the top of the roof turret."""
    W, front, rear = 1.52, -5.55, 5.90
    R, axles, front_axle = 0.68, (2.20, 3.75), -3.05
    back = front + 3.60
    profile = [(front, 0.95), (front, 1.55), (front + 0.50, 3.05), (front + 0.90, 3.15), (back, 3.15), (back, 0.95)]
    cab = prism("Cab", profile, -W, W, M["lime"], 0.08)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=R + 0.11, depth=2 * W + 0.4, location=(0, front_axle, R),
                                        rotation=(0, math.radians(90), 0))
    cutter = bpy.context.active_object
    cutter.data.materials.append(M["frame"])
    mod = cab.modifiers.new("Well", "BOOLEAN")
    mod.operation, mod.object, mod.solver = "DIFFERENCE", cutter, "EXACT"
    bpy.context.view_layer.objects.active = cab
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    parts = [cab]
    rake = lambda z: front + (z - 1.55) * 0.50 / 1.50 - 0.008
    for sx in (-1, 1):
        # The windshield, deep and wraparound, so the crew can see the ground and the wing.
        x0, x1 = sorted((sx * 0.04, sx * (W - 0.10)))
        verts = [(x, rake(z), z) for x, z in ((x0, 1.70), (x1, 1.70), (x1, 2.95), (x0, 2.95))]
        parts.append(mesh_from(f"Windshield_{sx}", verts, [(0, 1, 2, 3)], M["glass"]))
        face = ("+x", W) if sx > 0 else ("-x", -W)
        for nm, y0, y1, z0 in (("Front", front + 0.56, front + 1.55, 1.85), ("Crew", front + 2.05, back - 0.25, 2.05)):
            u0, u1 = sorted((sx * y0, sx * y1))
            parts.append(strip(f"Win_{nm}_{sx}", face, u0, u1, z0, 2.90, M["glass"], out=0.006))
            for k, u in enumerate((u0 - 0.05, u1 + 0.035)):
                parts.append(strip(f"DoorLine{k}_{nm}_{sx}", face, u, u + 0.015, 1.62, 2.96, M["seam"], out=0.004))
            parts.append(box(f"Handle_{nm}_{sx}", sx * W, sx * (W + 0.03), y1 - 0.22, y1 - 0.07, 1.74, 1.80, M["chrome"], 0))
        parts.append(cylinder(f"MirrorArm_{sx}", (sx * W, front + 0.55, 2.45), (sx * (W + 0.26), front + 0.10, 2.40), 0.025, M["frame"], 6))
        parts.append(box(f"Mirror_{sx}", sx * (W + 0.18), sx * (W + 0.36), front + 0.05, front + 0.15, 1.85, 2.45, M["frame"], 0.02))
        parts.append(box(f"Head_{sx}", sx * 0.80, sx * 1.22, front - 0.025, front + 0.02, 1.12, 1.32, M["clear"], 0))
        parts.append(box(f"Turn_{sx}", sx * 1.25, sx * 1.40, front - 0.025, front + 0.02, 1.12, 1.32, M["turn"], 0))
        parts.append(box(f"FrontWarn_{sx}", sx * 0.45, sx * 0.72, front - 0.025, front + 0.02, 1.34, 1.50, M["red"], 0))
        u0, u1 = sorted((sx * (front + 0.02), sx * (back - 0.02)))
        parts.append(strip(f"CabStripe_{sx}", face, u0, u1, 1.48, 1.66, M["fire"], out=0.010))
        parts.append(lettering("NORTHWOOD FIRE", face, sx * (front + 2.35), 1.80, 0.13, M["letters"], out=0.010))
    parts.append(box("Bumper", -W, W, front - 0.35, front + 0.08, 0.90, 1.14, M["frame"], 0.05))
    parts.append(box("TurretMount", -0.18, 0.18, front - 0.46, front - 0.22, 0.86, 1.00, M["frame"], 0.02))
    parts.append(cylinder("BumperTurret", (0, front - 0.40, 1.06), (0, front - 0.62, 1.08), 0.10, M["chrome"], 10))
    parts.append(lettering("RESCUE 60", ("-y", front - 0.008), 0.0, 1.20, 0.13, M["letters"], out=0.004))
    parts += lamp_bar("CabBar", front + 1.30, 3.15, 1.15)
    # The roof turret, on its pedestal behind the light bar.
    parts.append(cylinder("TurretBase", (0, front + 2.45, 3.15), (0, front + 2.45, 3.34), 0.24, M["frame"], 12))
    parts.append(box("TurretHead", -0.22, 0.22, front + 2.25, front + 2.65, 3.30, 3.52, M["alum"], 0.05))
    parts.append(cylinder("TurretBarrel", (0, front + 2.28, 3.42), (0, front + 1.55, 3.48), 0.09, M["chrome"], 10))
    # The body: water and foam tanks behind compartment doors, a walkway on top.
    by0, top = back + 0.12, 2.95
    a, b = axles[0] - 0.80, axles[1] + 0.80
    fire, M["fire"] = M["fire"], M["lime"]  # rig_body() paints the box and its doors in this
    stripe, M["body"] = M["body"], fire     # and its stripe in this
    parts += rig_body("Box", by0, rear, W, top, axles,
                      [(by0 + 0.06, a, 1.05, 2.82), (a + 0.09, (a + b) / 2 - 0.04, 1.52, 2.82),
                       ((a + b) / 2 + 0.04, b - 0.09, 1.52, 2.82), (b, rear - 0.05, 1.05, 2.82)], well=R + 0.11, hub=R)
    M["fire"], M["body"] = fire, stripe
    parts.append(box("RoofPlate", -W + 0.02, W - 0.02, by0, rear, top, top + 0.04, M["diamond"], 0.008))
    for sx in (-1, 1):
        parts.append(cylinder(f"Rail_{sx}", (sx * (W - 0.08), by0 + 0.2, top + 0.28), (sx * (W - 0.08), rear - 0.2, top + 0.28), 0.025, M["alum"], 8))
        for i in range(5):
            y = by0 + 0.2 + i * (rear - by0 - 0.4) / 4
            parts.append(cylinder(f"RailPost_{sx}_{i}", (sx * (W - 0.08), y, top), (sx * (W - 0.08), y, top + 0.28), 0.02, M["alum"], 6))
        face = ("+x", W) if sx > 0 else ("-x", -W)
        parts.append(lettering("AIRPORT RESCUE", face, sx * (a + b) / 2, 2.20, 0.20, M["letters"], out=0.030))
        for z, mat in ((1.20, "red"), (1.46, "turn"), (top - 0.26, "red")):
            parts.append(box(f"Rear_{sx}_{z}", sx * (W - 0.26), sx * (W - 0.06), rear - 0.02, rear + 0.03, z, z + 0.19, M[mat], 0))
    parts.append(cylinder("HatchFoam", (0, by0 + 1.6, top + 0.04), (0, by0 + 1.6, top + 0.14), 0.26, M["alum"], 14))
    parts.append(cylinder("HatchWater", (0, rear - 1.5, top + 0.04), (0, rear - 1.5, top + 0.14), 0.30, M["alum"], 14))
    parts += chevrons("Chevron", ("+y", rear), -W + 0.03, W - 0.03, 0.95, top - 0.05, 0.22, (M["fire"], M["lime"]), out=0.006)
    parts += ladder_run("RearLadder", W - 0.55, 0.40, rear + 0.14, 0.80, rear + 0.08, top + 0.30)
    parts += lamp_bar("RearBar", rear - 0.25, top + 0.04, 0.70)
    parts.append(box("Chassis", -0.60, 0.60, front + 0.2, rear, 0.55, 1.00, M["frame"], 0))
    parts.append(box("RearBumper", -W, W, rear, rear + 0.15, 0.70, 0.90, M["frame"], 0.02))
    for sx in (-1, 1):
        for i, y in enumerate((front_axle,) + axles):
            parts += wheel(f"W{i}_{sx}", sx, W - 0.02, y, R, 0.46, rim="chrome", spokes=10, seg=24)
            parts.append(arc_band(f"Fender_{i}_{sx}", *sorted((sx * (W - 0.06), sx * (W + 0.05))), y, R, R + 0.06, R + 0.17, M["frame"], 0, 180, 12))
    return parts


def lifeguard_parts():
    """A beach lifeguard truck: a four-door 4x4 pickup in yellow with a red stripe, a rack with
    rescue boards over the cab and bed, rescue cans on the bed sides and a light bar. 5.9 m
    over its push bar, 2.03 m wide, about 2.4 m to the top of the boards."""
    c = pickup_spec()
    k = 5.75 / c["len"]
    c.update({"len": 5.75, "w": 2.03, "wheel_r": 0.42, "axles": (-1.90, 1.80), "rim": "frame", "spokes": 6,
              "roof": "lifeguard", "pillar": "lifeguard", "seg": 18})
    for key in ("floor", "top", "plan"):
        c[key] = [(y * k, v) for y, v in c[key]]
    c["cabin"] = [(y * k, z, w) for y, z, w in c["cabin"]]
    c["pillars"] = [-0.14]
    c["doors"] = (-1.23, -0.19, 0.74)
    c["bed"] = (1.01, 2.75)
    c["skin"] = lambda y, j: "lifeguard"
    M["lifeguard"] = material("Paint_Lifeguard", "#F2C318", rough=0.24, metal=0.15)
    parts = build_car(c)
    half, W = c["len"] / 2, c["w"] / 2
    for sx in (-1, 1):
        face = ("+x", W + 0.004) if sx > 0 else ("-x", -(W + 0.004))
        u0, u1 = sorted((sx * -1.20, sx * 0.72))
        parts.append(strip(f"Stripe_{sx}", face, u0, u1, 0.74, 0.84, M["fire"], out=0.004))
        parts.append(lettering("LIFEGUARD", face, sx * -0.22, 0.96, 0.14, M["fire"], out=0.006))
        parts.append(lettering("NORTHWOOD", face, sx * -0.22, 0.62, 0.075, M["letters"], out=0.006))
        # A rescue can (the float a swimmer is towed with) clipped to each side of the bed.
        x = sx * (W + 0.07)
        parts.append(cylinder(f"Can_{sx}", (x, 1.20, 1.14), (x, 1.82, 1.14), 0.085, M["red"], 12))
        for i, y in enumerate((1.14, 1.82)):
            parts.append(cylinder(f"CanTip_{sx}_{i}", (x, y, 1.14), (x, y + 0.06, 1.14), 0.045, M["red"], 10))
        parts.append(box(f"CanStrap_{sx}", sx * (W - 0.02), sx * (W + 0.16), 1.47, 1.55, 1.04, 1.24, M["frame"], 0))
        # Rack posts: one pair behind the cab, one at the tail.
        for y in (1.05, 2.68):
            parts.append(cylinder(f"RackPost_{sx}_{y}", (sx * 0.86, y, 1.28), (sx * 0.86, y, 2.10), 0.028, M["alum"], 8))
        parts.append(cylinder(f"RackRail_{sx}", (sx * 0.86, -0.40, 2.10), (sx * 0.86, 2.70, 2.10), 0.028, M["alum"], 8))
    for y in (-0.40, 1.05, 2.68):
        parts.append(cylinder(f"RackBar_{y}", (-0.86, y, 2.10), (0.86, y, 2.10), 0.025, M["alum"], 8))
    for x, mat in ((-0.34, "red"), (0.34, "body")):
        parts.append(prism(f"Board_{mat}", [(-0.55, 2.15), (-0.20, 2.13), (2.55, 2.13), (2.75, 2.16), (2.55, 2.23), (-0.20, 2.25), (-0.55, 2.24)],
                           x - 0.27, x + 0.27, M[mat], 0.04))
    parts += lamp_bar("CabBar", -0.75, 1.93, 0.62)
    nose = -half
    for sx in (-1, 1):
        parts.append(cylinder(f"PushUpright_{sx}", (sx * 0.45, nose - 0.09, 0.50), (sx * 0.45, nose - 0.09, 1.08), 0.03, M["frame"], 6))
        parts.append(cylinder(f"PushArm_{sx}", (sx * 0.45, nose - 0.09, 0.60), (sx * 0.45, nose + 0.08, 0.60), 0.026, M["frame"], 6))
    for z in (0.72, 0.98):
        parts.append(cylinder(f"PushBar_{z}", (-0.60, nose - 0.09, z), (0.60, nose - 0.09, z), 0.028, M["frame"], 6))
    return parts


# ---- palette and export ---------------------------------------------------


def see_through(mat, alpha):
    mat.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = alpha
    mat.diffuse_color = (*mat.diffuse_color[:3], alpha)
    mat.surface_render_method = "BLENDED"
    mat.use_backface_culling = True


def palettize(obj, size=8, cell=8):
    """Replace every material with one, reading color, roughness and metal from swatches.
    A see-through material stays its own, as a second primitive."""
    mats = [m for m in obj.data.materials]
    clear = [m for m in mats if m.diffuse_color[3] < 1]
    swatches, slot = [], []
    for m in mats:
        if m in clear:
            slot.append(None)
            continue
        bsdf = m.node_tree.nodes["Principled BSDF"]
        col = tuple(m.diffuse_color[:3])
        key = (col, round(bsdf.inputs["Roughness"].default_value, 3), round(bsdf.inputs["Metallic"].default_value, 3))
        if key not in swatches:
            swatches.append(key)
        slot.append(swatches.index(key))
    assert len(swatches) <= size * size
    side = size * cell
    srgb = lambda c: c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055

    def image(name, value, data):
        img = bpy.data.images.new(name, side, side, alpha=True)
        if data:
            img.colorspace_settings.name = "Non-Color"
        px = [0.0] * (side * side * 4)
        for i, sw in enumerate(swatches):
            cx, cy = (i % size) * cell, (i // size) * cell
            rgba = value(sw)
            for y in range(cy, cy + cell):
                for x in range(cx, cx + cell):
                    px[(y * side + x) * 4:(y * side + x) * 4 + 4] = rgba
        img.pixels = px
        img.pack()
        return img

    color = image("nw_color", lambda s: [*[srgb(c) for c in s[0]], 1.0], False)
    orm = image("nw_surface", lambda s: [1.0, s[1], s[2], 1.0], True)
    one = bpy.data.materials.new("nw_palette")
    one.use_nodes = True
    nodes, links = one.node_tree.nodes, one.node_tree.links
    bsdf = nodes["Principled BSDF"]

    def tex(img):
        t = nodes.new("ShaderNodeTexImage")
        t.image, t.interpolation = img, "Closest"
        return t

    links.new(tex(color).outputs["Color"], bsdf.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(tex(orm).outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    links.new(split.outputs["Blue"], bsdf.inputs["Metallic"])
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for layer in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(layer)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        i = slot[f.material_index]
        glazed = i is None
        i = i or 0
        at = ((i % size + 0.5) / size, (i // size + 0.5) / size)
        for loop in f.loops:
            loop[uv].uv = at
        f.material_index = 1 if glazed else 0
    bm.to_mesh(obj.data)
    bm.free()
    index = [p.material_index for p in obj.data.polygons]  # clearing the slots zeroes these
    obj.data.materials.clear()
    for m in [one, *clear]:
        obj.data.materials.append(m)
    obj.data.polygons.foreach_set("material_index", index)


VEHICLES = {
    "sedan": lambda: build_car(sedan_spec()),
    "suv": lambda: build_car(suv_spec()),
    "suv2": lambda: build_car(van_spec()),
    "truck": lambda: build_car(pickup_spec()),
    "hatch": lambda: painted("#8E342E", hatch_spec()),
    "crossover": lambda: painted("#2F5F92", crossover_spec()),
    "police": police_parts,
    "engine": engine_parts,
    "ladder": ladder_parts,
    "rescue": rescue_parts,
    "tender": tender_parts,
    "hazmat": hazmat_parts,
    "brush": brush_parts,
    "arff": arff_parts,
    "lifeguard": lifeguard_parts,
}

if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    shots = argv[argv.index("--preview") + 1] if "--preview" in argv else None
    names = [a for a in argv if a in VEHICLES] or list(VEHICLES)
    for name in names:
        reset_scene()
        materials()
        if name == "police":  # the only car modeled inside
            see_through(M["glass"], 0.3)
        body = join("Body", VEHICLES[name]())
        big = name in ("engine", "ladder", "rescue", "tender", "hazmat", "arff")
        if shots:
            preview(os.path.join(shots, f"{name}.png"), name, cam_loc=(9.5, -12.0, 4.5) if big else (5.2, -6.0, 2.4),
                    target=(0, 0, 1.5 if big else 0.8), lens=45)
        palettize(body)
        export(os.path.join(OUT_DIR, f"nw_{name}.glb"), name)
