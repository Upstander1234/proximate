# Zero-To-Hero story screens that are aerial maps: campus_map and town_map (2D screens public/assets/backgrounds/life/{campus_map,town_map}.jpg).
#   blender -b -P tools/blender/story_maps.py -- --map campus|town [--preview out.png]
# Writes public/models/story/<map>.glb as a diorama seen from above at 3/4. Real dimensions: lanes 3.5 m, sidewalks 3 m, curbs 0.15 m, parking stalls 2.7 x 5.5 m,
# cars 4.5 x 1.8 x 1.45 m, trees 7 to 10 m, campus buildings 8.5 to 12 m, town blocks 70 x 55 m, street buildings 12 to 22 m, stadium 90 x 60 x 22 m.
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, argv, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, ring, van  # noqa: E402

WHICH = argv[argv.index("--map") + 1] if "--map" in argv else "campus"
reset_scene()
rng = random.Random(41 if WHICH == "campus" else 53)
m = mats({"grass": "#8DB45A", "lawn": "#9CC66A", "road": "#4A4B50", "line": "#EDEAE0", "walk": "#C9C3B8", "curb": "#A8A49C", "lot": "#6A6B70", "water": "#6FA7C8",
          "brick": "#C4805F", "brick2": "#B26A50", "cream": "#E6D7B4", "white": "#E9E7E2", "roof": "#8A8884", "glass": "#7FA0B8", "trunk": "#5A3E28", "leaf": "#6F9A3E",
          "leaf2": "#88B04A", "pink": "#E8A9C2", "gold": "#D2B24A", "red": "#D9483A", "blue": "#3E6BC4", "dark": "#26292B", "tire": "#1E1F21", "rim": "#B8BCC0", "van": "#F3F2EC", "stripe": "#D9483A",
          "c0": "#E8E6E2", "c1": "#B7BCC2", "c2": "#7B2E2E", "c3": "#2E3A55", "c4": "#E0A21A", "pitch": "#74A877"})
parts = []


def b(name, x0, x1, y0, y1, z0, z1, mat, bev=0.0):
    parts.append(box(name, x0, x1, y0, y1, z0, z1, mat, bev))


def tree(tag, x, y, h=8.0, pink=False):
    parts.append(cyl(f"{tag}T", x, y, 0, h * 0.4, 0.25, m["trunk"], 8))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=h * 0.35, location=(x, y, h * 0.7))
    t = bpy.context.active_object
    t.name = f"{tag}C"
    t.data.materials.append(m["pink"] if pink else m["leaf" if rng.random() < 0.5 else "leaf2"])
    parts.append(t)


def car(tag, x, y, yaw):
    p = [box(f"{tag}B", -0.9, 0.9, -2.25, 2.25, 0.3, 0.9, m[f"c{rng.randrange(5)}"], 0.12),
         box(f"{tag}G", -0.8, 0.8, -1.1, 1.0, 0.9, 1.45, m["glass"], 0.15)]
    for k, (wx, wy) in enumerate(((-0.85, -1.4), (0.85, -1.4), (-0.85, 1.4), (0.85, 1.4))):
        p.append(ring(f"{tag}T{k}", wx, wy, 0.32, 0.3, 0.1, m["tire"]))
    c = join(f"{tag}Car", p)
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    c.rotation_euler = (0, 0, yaw)
    c.location = (x, y, 0)


def building(tag, x0, x1, y0, y1, h, wall, flat=True):
    b(f"{tag}Wall", x0, x1, y0, y1, 0, h, m[wall], 0.1)
    b(f"{tag}Roof", x0 - 0.3, x1 + 0.3, y0 - 0.3, y1 + 0.3, h, h + 0.5, m["roof"], 0.05)
    # window bands on the +x and -y faces, one 1.4 m window per 3.2 m
    floors = max(1, int(h // 3.2))
    for r in range(floors):
        z = 1.0 + r * 3.2
        for i in range(int((y1 - y0) // 3.2)):
            wy = y0 + 1.0 + i * 3.2
            if wy + 1.4 < y1:
                b(f"{tag}Wx{r}_{i}", x1, x1 + 0.05, wy, wy + 1.4, z, z + 1.5, m["glass"])
        for i in range(int((x1 - x0) // 3.2)):
            wx = x0 + 1.0 + i * 3.2
            if wx + 1.4 < x1:
                b(f"{tag}Wy{r}_{i}", wx, wx + 1.4, y0 - 0.05, y0, z, z + 1.5, m["glass"])


def stalls(tag, x0, y0, n, vertical=True, cars=0.5):
    for i in range(n + 1):
        b(f"{tag}L{i}", x0 + i * 2.7, x0 + i * 2.7 + 0.1, y0, y0 + 5.5, 0, 0.01, m["line"])
    for i in range(n):
        if rng.random() < cars:
            car(f"{tag}C{i}", x0 + i * 2.7 + 1.35, y0 + 2.75, math.pi / 2)


if WHICH == "campus":
    b("Ground", -90, 90, -20, 120, -0.3, -0.05, m["grass"])
    # roads: a 7 m through street along the front and a 7 m cross street on the right (two 3.5 m lanes), 3 m sidewalks
    b("RoadFront", -90, 90, 0, 7, 0, 0.02, m["road"])
    b("RoadSide", 40, 47, 7, 120, 0, 0.02, m["road"])
    b("WalkFront", -90, 90, 7, 10, 0, 0.15, m["walk"])
    b("WalkSide", 47, 50, 10, 120, 0, 0.15, m["walk"])
    for i in range(30):
        b(f"Dash{i}", -88 + i * 6, -85 + i * 6, 3.4, 3.6, 0.02, 0.03, m["line"])
    # the main academic hall: an L of two 2-story wings, 8.5 m tall
    building("HallA", -45, 0, 60, 78, 8.5, "brick")
    building("HallB", -45, -27, 30, 60, 8.5, "brick")
    building("Annex", -15, 8, 82, 96, 12.0, "brick2")
    # the quad lawn with paths and benches
    b("Quad", -22, 12, 22, 55, 0, 0.1, m["lawn"])
    b("PathA", -22, 12, 38, 41, 0.1, 0.13, m["walk"])
    b("PathB", -6, -3, 22, 55, 0.1, 0.13, m["walk"])
    # student center on the right lawn, a clinic and a one-story shop on the front
    building("Center", 14, 36, 52, 70, 5.5, "cream")
    building("Shop", -78, -60, 12, 26, 4.5, "brick2")
    building("Clinic", -56, -40, 12, 26, 4.5, "cream")
    building("Dorm", -85, -62, 40, 62, 14.0, "brick")
    # parking lot with 12 stalls per row, 2 rows, aisle 6 m
    b("Lot", 8, 40, 12, 40, 0, 0.03, m["lot"])
    stalls("PkA", 8.5, 12.5, 11)
    stalls("PkB", 8.5, 34.0, 11)
    # a lot in the upper right across the side street
    b("LotR", 52, 88, 14, 36, 0, 0.03, m["lot"])
    stalls("PkC", 53, 14.5, 12)
    stalls("PkD", 53, 30.0, 12)
    for i in range(40):
        x, y = rng.uniform(-85, 85), rng.uniform(10, 110)
        if (-48 < x < 0 and 28 < y < 80) or (8 < x < 40 and 12 < y < 40) or (14 < x < 36 and 52 < y < 70) or (40 < x < 50) or (-22 < x < 12 and 22 < y < 55) or (50 < x < 90 and 12 < y < 38) or (-90 < x < -60 and 10 < y < 65):
            continue
        tree(f"Tr{i}", x, y, rng.uniform(7, 10))
    for i in range(8):
        tree(f"QuadTree{i}", -20 + i * 5, 24 if i % 2 else 53, rng.uniform(7, 9))
    cam = ((20.0, -70.0, 85.0), (0.0, 55.0, 0.0), 26)
else:
    b("Ground", -150, 150, -20, 216, -0.3, -0.05, m["grass"])
    # street grid: 12 m streets (3.5 m lanes, 2.5 m parking) with 3 m sidewalks, blocks 70 x 55 m
    ys = [0, 67, 134, 201]
    xs = [-110, -28, 54, 136]
    for i, y in enumerate(ys):
        b(f"StreetX{i}", -150, 150, y, y + 12, 0, 0.02, m["road"])
        for k in range(30):
            b(f"DashX{i}_{k}", -148 + k * 10, -144 + k * 10, y + 5.9, y + 6.1, 0.02, 0.03, m["line"])
    for i, x in enumerate(xs):
        b(f"StreetY{i}", x, x + 12, -60, 240, 0, 0.02, m["road"])
    for bi in range(3):
        for bj in range(3):
            x0, x1 = xs[bj] + 15, xs[bj + 1] - 3
            y0, y1 = ys[bi] + 15, ys[bi + 1] - 3
            b(f"Block{bi}{bj}", x0 - 3, x1 + 3, y0 - 3, y1 + 3, 0, 0.12, m["walk"])
            b(f"Lawn{bi}{bj}", x0, x1, y0, y1, 0.12, 0.16, m["lawn"])
    # the stadium in the back right block: 90 x 60 x 22 m with a green pitch visible from above
    sx0, sx1, sy0, sy1 = 58, 133, 150, 198
    b("StadWall", sx0, sx1, sy0, sy1, 0, 22, m["cream"], 0.4)
    b("StadPitch", sx0 + 8, sx1 - 8, sy0 + 6, sy1 - 6, 22, 22.2, m["pitch"])
    b("StadGlass", sx0 + 8, sx1 - 8, sy0 - 0.05, sy0, 4, 18, m["glass"])
    # the training center and ambulance bay: a 6 m brick building with a forecourt and the ambulance
    building("Bay", 20, 45, 96, 112, 6.0, "brick2")
    b("Court", 10, 50, 82, 118, 0.16, 0.2, m["walk"])
    van("Amb", 28, 90, math.radians(20), m)
    # mid-rise blocks: 3 to 5 floors of 3.2 m, mixed brick and cream
    for bi in range(3):
        for bj in range(3):
            if (bi, bj) in ((2, 2), (1, 0)):
                continue
            x0, x1 = xs[bj] + 18, xs[bj + 1] - 6
            y0, y1 = ys[bi] + 18, ys[bi + 1] - 6
            n = rng.randint(1, 2)
            for k in range(n):
                w = (x1 - x0) / n - 4
                bx0 = x0 + k * ((x1 - x0) / n) + 2
                building(f"Bld{bi}{bj}{k}", bx0, bx0 + w, y0 + 2, y1 - 8, rng.choice((9.6, 12.8, 16.0, 19.2)), rng.choice(("brick", "brick2", "cream", "white")))
    # the pond, 40 x 22 m, in the middle left block
    b("Pond", -100, -62, 85, 106, 0.17, 0.3, m["water"])
    # cherry trees, plane trees and street cars
    for i in range(34):
        tree(f"Ch{i}", rng.uniform(-100, 140), rng.uniform(-10, 210), rng.uniform(6, 9), pink=rng.random() < 0.22)
    for i in range(26):
        x = rng.choice(xs) + (3.0 if rng.random() < 0.5 else 9.0)
        car(f"St{i}", x, rng.uniform(-10, 210), 0 if rng.random() < 0.5 else math.pi)
    cam = ((-40.0, -60.0, 150.0), (10.0, 105.0, 0.0), 22)
join(f"Map_{WHICH}", [p for p in parts if p is not None and p.type == "MESH"])
cam_marker(cam[0], cam[1])
export(out_path(f"{WHICH}_map"), f"story_{WHICH}_map")
if PREVIEW:
    preview(PREVIEW, f"story_{WHICH}_map", cam_loc=cam[0], target=cam[1], lens=cam[2])
