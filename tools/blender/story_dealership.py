# Zero-To-Hero story scene: the car dealership showroom (2D screen public/assets/backgrounds/life/dealership.jpg).
#   blender -b -P tools/blender/story_dealership.py -- [--preview out.png]
# Writes public/models/story/dealership.glb. Real dimensions: sedans 4.8 x 1.85 x 1.45 m on 0.65 m wheels, showroom 14 x 10 x 4.2 m,
# glass wall 3.5 m, sales desk 1.6 m long at 1.05 m, balloons 0.3 m.
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, polyhaven, box, cam_marker, cyl, export, join, mats, out_path, preview, reset_scene, ring, shell  # noqa: E402

reset_scene()
W, D, H = 14.0, 10.0, 4.2
m = mats({"floor": "#E4E0DC", "wall": "#EFEAE0", "ceil": "#F5F2EA", "frame": "#BDB6A6", "glass": "#D8ECF4", "pearl": "#F3F1EA", "tire": "#1E1F21", "rim": "#B8BCC0",
          "wglass": "#2B3A46", "dark": "#26292B", "wood": "#C99A62", "plant": "#4E7F45", "b0": "#E58AA8", "b1": "#7BC47A", "b2": "#EFC84A", "b3": "#5C93D6", "b4": "#E8864A", "b5": "#9A78C8"})
m["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.2
m["glass"].surface_render_method = "BLENDED"
parts = shell(W, D, H, m)
parts.append(box("WallRight", W / 2, W / 2 + 0.12, 0, D, 0, H, m["wall"], 0))
parts.append(box("WallBack", -W / 2, W / 2, D, D + 0.1, 0, H, m["wall"], 0))
# glass wall on the left: 3.5 m of glazing in 2.0 m bays, with a frame
for i in range(6):
    y = 0.5 + i * 1.6
    parts.append(box(f"Mull{i}", -W / 2 - 0.04, -W / 2 + 0.04, y - 0.03, y + 0.03, 0, 3.6, m["frame"], 0))
parts.append(box("GlassL", -W / 2 - 0.01, -W / 2 + 0.01, 0.5, D, 0.0, 3.5, m["glass"], 0))
parts.append(box("GlassHead", -W / 2 - 0.06, -W / 2 + 0.06, 0.5, D, 3.5, 3.6, m["frame"], 0))
parts.append(box("WallLeftTop", -W / 2 - 0.1, -W / 2, 0, D, 3.6, H, m["wall"], 0))
parts.append(box("WallLeftNear", -W / 2 - 0.1, -W / 2, 0, 0.5, 0, H, m["wall"], 0))


def sedan(tag, x, y, yaw):
    """Body 4.8 m along the car's own y axis, cabin, glass, four 0.65 m wheels; the whole car rotated by yaw about z at (x, y)."""
    objs = []
    def b(name, x0, x1, y0, y1, z0, z1, mat, bev=0.05):
        objs.append(box(f"{tag}{name}", x0, x1, y0, y1, z0, z1, mat, bev))
    b("Body", -0.8, 0.8, -2.4, 2.4, 0.45, 0.98, m["pearl"], 0.12)
    b("Cabin", -0.7, 0.7, -1.2, 0.9, 0.98, 1.45, m["pearl"], 0.15)
    b("Glass", -0.72, 0.72, -1.0, 0.75, 1.02, 1.4, m["wglass"], 0.1)
    b("Bumper", -0.88, 0.88, 2.3, 2.46, 0.3, 0.6, m["dark"], 0.04)
    b("BumperB", -0.88, 0.88, -2.46, -2.3, 0.3, 0.6, m["dark"], 0.04)
    for k, (wx, wy) in enumerate(((-0.88, -1.55), (0.88, -1.55), (-0.88, 1.55), (0.88, 1.55))):
        objs.append(ring(f"{tag}Tire{k}", wx, wy, 0.325, 0.28, 0.1, m["tire"]))
        objs.append(cyl(f"{tag}Rim{k}", wx, wy, 0.2, 0.45, 0.2, m["rim"], 12))
        objs[-1].rotation_euler = (0, math.radians(90), 0)
    car = join(f"{tag}Car", objs)
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")   # join leaves the origin at the first part; pivot at the floor so z stays put
    car.rotation_euler = (0, 0, yaw)
    car.location = (x, y, 0)
    return car



# the cars stay our own blockout until the vehicle thread's realistic sedan lands in public/models/vehicles (the Kenney sedan there is a stylized toy next to this room)
cars = [sedan("CarA", -3.8, 4.6, math.radians(-25)), sedan("CarB", 1.2, 5.4, math.radians(205 - 180 + 20))]
# sales desk with monitor and plant on the right wall, a counter beyond
parts.append(box("DeskBody", 3.5, 5.1, 8.0, 8.6, 0, 1.05, m["wood"], 0.01))
parts.append(box("DeskTop", 3.45, 5.15, 7.95, 8.65, 1.05, 1.08, m["frame"], 0))
parts.append(box("Monitor", 4.0, 4.5, 8.3, 8.34, 1.2, 1.5, m["dark"], 0))
parts.append(box("Counter", 5.8, W / 2, 7.4, 8.4, 0, 1.05, m["wood"], 0.01))
polyhaven("potted_plant_02", 6.5, 7.9, z=1.05, height=0.4)   # Poly Haven, CC0
polyhaven("painted_wooden_chair_02", 4.3, 7.2, yaw=math.pi, height=0.9)
polyhaven("sofa_02", -W / 2 + 0.7, 8.2, yaw=-math.pi / 2, width=1.9)    # a waiting sofa under the glass wall
polyhaven("CoffeeTable_01", -W / 2 + 2.0, 8.2, yaw=math.pi / 2, width=1.0)
polyhaven("potted_plant_01", -W / 2 + 0.7, 9.6, height=1.1)
# balloon bunch on a stand
for i in range(9):
    a = i * 0.7
    bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.15, location=(6.3 + math.cos(a) * 0.25, 6.0 + math.sin(a) * 0.25, 2.1 + (i % 3) * 0.25))
    bl = bpy.context.active_object
    bl.name = f"Balloon{i}"
    bl.scale = (1, 1, 1.2)
    bl.data.materials.append(m[f"b{i % 6}"])
    parts.append(bl)
parts.append(cyl("BalloonStick", 6.3, 6.0, 0, 2.0, 0.01, m["frame"], 6))
for i in range(3):
    parts.append(box(f"Light{i}", -1.0 + i * 3.0, 0.4 + i * 3.0, 2.0, 2.6, H - 0.02, H, m["pearl"], 0))
join("Dealership", [p for p in parts if p.type == "MESH"])
cam_marker((1.0, 0.4, 1.5), (-0.3, D, 1.0))
export(out_path("dealership"), "story_dealership")
if PREVIEW:
    preview(PREVIEW, "story_dealership", cam_loc=(1.0, 0.4, 1.6), target=(-0.3, D, 0.9), lens=18)
