# Zero-To-Hero story scene: the view through the ambulance windshield on a response (2D screen public/assets/backgrounds/life/response_windshield.jpg).
#   blender -b -P tools/blender/story_response_windshield.py -- [--preview out.png]
# Writes public/models/story/response_windshield.glb. Real dimensions: cab 1.9 m wide, eye point 1.2 m high at the left seat, steering wheel 0.4 m across at 0.75 m,
# dash top 1.0 m, windshield 1.3 x 0.7 m, road 12 m wide with 3.5 m lanes, sidewalks 3 m, curb 0.15 m, buildings 12 to 24 m, parked cars 4.5 x 1.8 x 1.45 m.
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, ring, van  # noqa: E402

reset_scene()
rng = random.Random(29)
m = mats({"road": "#3A3B40", "line": "#EDEAE0", "walk": "#A9A6A2", "curb": "#8C8A88", "dash": "#2B2B2E", "trim": "#1B1B1D", "glass": "#7F95AA", "pillar": "#3A3A3D",
          "roof": "#8E8A86", "wheel": "#202022", "screen": "#16202B", "red": "#E23B3B", "blue": "#3E6BC4", "van": "#F3F2EC", "stripe": "#D9483A", "dark": "#26292B",
          "tire": "#1E1F21", "rim": "#B8BCC0", "lamp": "#F2D68A", "trunk": "#5A3E28", "leaf": "#6F9A3E", "sky": "#6E5F8F",
          "b0": "#B97F5F", "b1": "#C9B79A", "b2": "#9AA2AA", "b3": "#A5655A", "b4": "#D3C5A8", "shop": "#F0D9A0", "awn": "#9C3B3B",
          "c0": "#E8E6E2", "c1": "#E0A21A", "c2": "#B7BCC2", "c3": "#9AA6B4", "c4": "#7B2E2E"})
parts = []


def b(name, x0, x1, y0, y1, z0, z1, mat, bev=0.0):
    parts.append(box(name, x0, x1, y0, y1, z0, z1, mat, bev))


# --- the street, 12 m of asphalt, 3 m sidewalks, curbs 0.15 m, dashed lane lines
b("Road", -6, 6, -2, 140, -0.1, 0, m["road"])
b("WalkL", -9.15, -6.15, -2, 140, -0.1, 0.15, m["walk"])
b("WalkR", 6.15, 9.15, -2, 140, -0.1, 0.15, m["walk"])
b("CurbL", -6.15, -6, -2, 140, -0.1, 0.15, m["curb"])
b("CurbR", 6, 6.15, -2, 140, -0.1, 0.15, m["curb"])
for i in range(24):
    y = 2 + i * 6
    b(f"Dash{i}", -0.07, 0.07, y, y + 3, 0, 0.01, m["line"])
    b(f"EdgeL{i}", -3.55, -3.45, y, y + 3, 0, 0.01, m["line"]) if i % 2 == 0 else None
    b(f"EdgeR{i}", 3.45, 3.55, y, y + 3, 0, 0.01, m["line"]) if i % 2 == 0 else None
# --- buildings, a canyon of 12 to 24 m walls with lit shop fronts
for side, sx in (("L", -9.2), ("R", 9.2)):
    y = 4.0
    k = 0
    while y < 130:
        w = rng.uniform(9, 16)
        h = rng.choice((12, 15, 18, 21, 24))
        wall = m[f"b{rng.randrange(5)}"]
        x0, x1 = (sx - 14, sx) if side == "L" else (sx, sx + 14)
        b(f"Bld{side}{k}", x0, x1, y, y + w, 0, h, wall)
        face = sx + (0.01 if side == "L" else -0.01)
        fx0, fx1 = (face - 0.02, face) if side == "L" else (face, face + 0.02)
        # the ground-floor shop glass, 3.2 m tall, and an awning
        b(f"Shop{side}{k}", fx0, fx1, y + 0.8, y + w - 0.8, 0.5, 3.4, m["shop"])
        ax0, ax1 = (sx - 1.5, sx) if side == "L" else (sx, sx + 1.5)
        b(f"Awn{side}{k}", ax0, ax1, y + 0.6, y + w - 0.6, 3.5, 3.7, m["awn"])
        # upper windows: rows every 3.2 m, 1.3 m tall
        for r in range(1, int(h // 3.2)):
            for c in range(max(2, int(w // 3))):
                wy = y + 1.0 + c * (w - 2.0) / max(2, int(w // 3))
                lit = rng.random() < 0.45
                b(f"W{side}{k}_{r}_{c}", fx0, fx1, wy, wy + 1.4, 3.6 + r * 3.2 - 0.4, 3.6 + r * 3.2 + 0.9, m["shop"] if lit else m["glass"])
        y += w + 0.4
        k += 1
# --- street lamps, 8 m poles every 24 m, street trees in 1 m pits
for i in range(5):
    for sx in (-6.6, 6.6):
        y = 12 + i * 24
        parts.append(cyl(f"Pole{i}{sx}", sx, y, 0, 8.0, 0.08, m["dark"], 8))
        b(f"Lamp{i}{sx}", sx - 0.6 if sx > 0 else sx, sx if sx > 0 else sx + 0.6, y - 0.2, y + 0.2, 7.9, 8.0, m["lamp"])
for i in range(6):
    for sx in (-7.5, 7.5):
        y = 6 + i * 20 + (4 if sx > 0 else 0)
        parts.append(cyl(f"Trunk{i}{sx}", sx, y, 0, 3.0, 0.15, m["trunk"], 8))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.0, location=(sx, y, 4.6))
        t = bpy.context.active_object
        t.name = f"Crown{i}{sx}"
        t.data.materials.append(m["leaf"])
        parts.append(t)


def car(tag, x, y, yaw, color):
    """A sedan 4.5 x 1.8 x 1.45 m, nose toward +y at yaw 0, on 0.65 m wheels."""
    p = []
    p.append(box(f"{tag}Body", -0.9, 0.9, -2.25, 2.25, 0.3, 0.9, color, 0.12))
    p.append(box(f"{tag}Cabin", -0.8, 0.8, -1.1, 1.0, 0.9, 1.45, color, 0.15))
    p.append(box(f"{tag}Glass", -0.82, 0.82, -1.0, 0.9, 0.95, 1.38, m["glass"], 0.1))
    p.append(box(f"{tag}Tail", -0.85, 0.85, -2.27, -2.22, 0.55, 0.75, m["red"], 0.02))
    for k, (wx, wy) in enumerate(((-0.85, -1.4), (0.85, -1.4), (-0.85, 1.4), (0.85, 1.4))):
        p.append(ring(f"{tag}T{k}", wx, wy, 0.32, 0.3, 0.1, m["tire"]))
    c = join(f"{tag}Car", p)
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    c.rotation_euler = (0, 0, yaw)
    c.location = (x, y, 0)
    return c


# cars: oncoming on the left lanes (nose toward -y), same direction on the right, parked at the curbs
for i, (x, y, yaw, ci) in enumerate(((-4.6, 14, math.pi, 0), (-1.8, 22, math.pi, 1), (-4.6, 36, math.pi, 2), (-1.8, 52, math.pi, 3),
                                     (4.6, 11, 0, 3), (4.6, 26, 0, 2), (1.8, 44, 0, 0), (4.6, 60, 0, 4))):
    car(f"Car{i}", x, y, yaw, m[f"c{ci}"])
for i, (side, y, ci) in enumerate((("L", 8, 4), ("L", 15, 2), ("L", 24, 0), ("R", 17, 1), ("R", 32, 2))):
    car(f"Park{i}", -5.2 if side == "L" else 5.2, y, 0, m[f"c{ci}"])
# the ambulance ahead in our lane, 15 m up, with the light bar glowing
van("Lead", 1.8, 15, math.pi, m)
b("LeadBar", 1.2, 2.4, 14.4, 14.8, 2.5, 2.65, m["red"])
b("LeadBarB", 2.0, 2.4, 14.4, 14.8, 2.5, 2.7, m["blue"])
b("LeadTailL", 0.85, 1.05, 12.5, 12.55, 0.8, 1.2, m["red"])
b("LeadTailR", 2.55, 2.75, 12.5, 12.55, 0.8, 1.2, m["red"])
# the horizon glow at the end of the avenue
b("Dusk", -60, 60, 140, 141, -1, 60, m["sky"])
# --- the cab: dashboard, steering wheel and column, instrument binnacle, center stack with the screen, A-pillars, headliner, mirror and the visor
b("DashTop", -1.0, 1.0, 0.45, 1.05, 0.88, 1.0, m["dash"], 0.06)
b("DashFace", -1.0, 1.0, 0.35, 0.5, 0.35, 0.95, m["dash"], 0.04)
b("DashBase", -1.0, 1.0, 0.0, 0.5, 0.0, 0.4, m["trim"], 0.04)
b("CenterStack", -0.2, 0.3, 0.25, 0.6, 0.45, 1.0, m["trim"], 0.03)
b("Screen", -0.12, 0.22, 0.24, 0.27, 0.72, 0.92, m["screen"], 0.01)
b("Binnacle", -0.62, -0.14, 0.38, 0.62, 0.85, 1.12, m["trim"], 0.04)
b("Gauge", -0.5, -0.26, 0.37, 0.4, 0.9, 1.05, m["screen"], 0.0)
parts.append(ring("Wheel", -0.38, 0.32, 0.78, 0.2, 0.02, m["wheel"], axis="y"))
parts[-1].rotation_euler = (math.radians(-22), 0, 0)
parts.append(cyl("Column", -0.38, 0.46, 0.55, 0.8, 0.04, m["trim"], 8))
b("Hub", -0.45, -0.31, 0.3, 0.36, 0.72, 0.85, m["trim"], 0.02)
b("PillarL", -0.95, -0.85, 0.6, 1.15, 0.9, 2.0, m["pillar"], 0.03)
b("PillarR", 0.85, 0.95, 0.6, 1.15, 0.9, 2.0, m["pillar"], 0.03)
b("Header", -0.95, 0.95, 0.3, 1.15, 1.95, 2.05, m["pillar"], 0.03)
b("Roof", -1.0, 1.0, -1.2, 1.2, 2.0, 2.08, m["roof"], 0.03)
b("Dome", -0.12, 0.12, 0.05, 0.3, 1.95, 2.0, m["lamp"], 0.02)
b("Mirror", -0.1, 0.1, 0.9, 0.95, 1.7, 1.85, m["trim"], 0.02)
# the windshield is an open frame (A-pillars, header, dash): no pane, so the street reads clean and the frame can add its own glass
join("ResponseWindshield", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker((-0.38, -0.25, 1.22), (0.0, 30.0, 1.4))
export(out_path("response_windshield"), "story_response_windshield")
if PREVIEW:
    preview(PREVIEW, "story_response_windshield", cam_loc=(-0.38, -0.25, 1.22), target=(0.0, 30.0, 1.4), lens=22)
