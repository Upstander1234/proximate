# Zero-To-Hero story scene: the mall corridor (2D screen public/assets/backgrounds/life/mall.jpg).
#   blender -b -P tools/blender/story_mall.py -- [--preview out.png]
# Writes public/models/story/mall.glb. Real dimensions: concourse 6.5 m wide, 5 m high, shopfronts 3.2 m of glass under a 1.2 m header,
# mannequins 1.8 m, bench 1.8 m, planters 0.5 m, skylight 4 x 3 m, entrance doors 2 x 2.4 m.
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from story_common import PREVIEW, box, cam_marker, cyl, export, join, material, mats, out_path, preview, reset_scene, shell  # noqa: E402

reset_scene()
rng = random.Random(9)
W, D, H = 6.5, 30.0, 5.0
m = mats({"floor": "#F1E4DC", "wall": "#F2E6D2", "ceil": "#F6F1E8", "frame": "#8D7A58", "glass": "#EAD8C0", "inside": "#F5E8CF", "plant": "#4E7F45", "pot": "#C47B5A",
          "wood": "#9A6034", "iron": "#2A2A2C", "box": "#B28B5C", "man": "#ECEAE4", "c0": "#4C8A6A", "c1": "#D9B88C", "c2": "#D9573C", "c3": "#2F3F6A", "c4": "#E8E0CC", "h0": "#6A5238", "h1": "#34406A",
          "sign0": "#8FB3A5", "sign1": "#2E4E8A", "sign2": "#4C7A5A", "sign3": "#B9A6D0", "sky": "#FFFFFF"})
m["glass"].node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.2
m["glass"].surface_render_method = "BLENDED"
m["sky"] = material("S_sky", "#FFFFFF", emit=2.0)
clothes = [m[f"c{i}"] for i in range(5)]
parts = shell(W, D, H, m)
# side walls: solid at both ends and above the shop headers; the shopfronts below fill the rest
for nm, a, b in (("L", -W / 2 - 0.12, -W / 2), ("R", W / 2, W / 2 + 0.12)):
    parts.append(box(f"Wall{nm}Near", a, b, 0, 2.0, 0, H, m["wall"], 0))
    parts.append(box(f"Wall{nm}Far", a, b, D - 2.0, D, 0, H, m["wall"], 0))
    parts.append(box(f"Wall{nm}Top", a, b, 0, D, 4.6, H, m["wall"], 0))
    parts.append(box(f"Wall{nm}Piers", a, b, 0, D, 0, 0.0001, m["wall"], 0))
    parts.append(box(f"Wall{nm}Back", a - 6.0, a - 5.9, 0, D, 0, H, m["wall"], 0))


def shop(tag, side, y0, y1, hdr):
    """A shopfront on one side wall: glass under a header, a shallow interior with a clothes rail and two mannequins."""
    x = side * W / 2
    s = -side   # interior extends away from the corridor, toward the wall (x outward)
    out = [box(f"{tag}Header", x - 0.15 if side < 0 else x - 0.05, x + 0.05 if side < 0 else x + 0.15, y0, y1, 3.3, 4.6, hdr, 0),
           box(f"{tag}Glass", x - 0.01, x + 0.01, y0 + 0.06, y1 - 0.06, 0.0, 3.3, m["glass"], 0),
           box(f"{tag}Sill", x - 0.08, x + 0.08, y0, y1, 0, 0.1, m["frame"], 0),
           box(f"{tag}Mull0", x - 0.04, x + 0.04, y0, y0 + 0.06, 0, 3.3, m["frame"], 0),
           box(f"{tag}Mull1", x - 0.04, x + 0.04, y1 - 0.06, y1, 0, 3.3, m["frame"], 0),
           box(f"{tag}Mull2", x - 0.04, x + 0.04, y0, y1, 3.25, 3.35, m["frame"], 0),
           box(f"{tag}Back", x + (0.4 if side < 0 else -0.4) * 0 + (-2.5 if side < 0 else 2.5) - 0.02, x + (-2.5 if side < 0 else 2.5) + 0.02, y0, y1, 0, 3.3, m["inside"], 0)]
    return out


for i in range(6):
    y0 = 2.0 + i * 4.2
    parts += shop(f"ShopL{i}", -1, y0, y0 + 4.0, m[f"sign{i % 4}"])
    parts += shop(f"ShopR{i}", +1, y0 + 1.0, y0 + 5.0, m[f"sign{(i + 2) % 4}"])
# the left lead shop shows five mannequins 1.8 m tall in the window
for i in range(5):
    y = 2.6 + i * 0.7
    x = -W / 2 - 0.9
    parts.append(cyl(f"ManBody{i}", x, y, 0.8, 1.55, 0.17, rng.choice(clothes), 10))
    parts.append(cyl(f"ManLegs{i}", x, y, 0.0, 0.8, 0.14, m["c3"], 10))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.11, location=(x, y, 1.68))
    h = bpy.context.active_object
    h.name = f"ManHead{i}"
    h.data.materials.append(m["man"])
    parts.append(h)
# clothes rails in the right-side shops
for i in range(4):
    y = 4.0 + i * 4.2
    parts.append(box(f"Rail{i}", W / 2 + 0.2, W / 2 + 1.8, y, y + 0.03, 1.6, 1.63, m["frame"], 0))
    for k in range(6):
        parts.append(box(f"Garment{i}{k}", W / 2 + 0.25 + k * 0.25, W / 2 + 0.33 + k * 0.25, y - 0.3, y + 0.3, 0.8, 1.55, rng.choice(clothes), 0))
# skylights 4 x 3 m, bench 1.8 m, planters
for i, y in enumerate((6.0, 17.0)):
    parts.append(box(f"Skylight{i}", -2.0, 2.0, y, y + 3.0, H - 0.02, H, m["sky"], 0))
bx, by = -W / 2 + 0.9, 7.0
parts.append(box("BenchSeat", bx - 0.25, bx + 0.25, by - 0.9, by + 0.9, 0.43, 0.47, m["wood"], 0.01))
parts.append(box("BenchBack", bx - 0.27, bx - 0.23, by - 0.9, by + 0.9, 0.5, 0.88, m["wood"], 0.01))
for yy in (by - 0.8, by + 0.8):
    parts.append(box("BenchLeg", bx - 0.25, bx + 0.25, yy - 0.025, yy + 0.025, 0, 0.43, m["iron"], 0))
for i, (x, y) in enumerate(((-W / 2 + 0.5, 2.0), (W / 2 - 0.6, 9.0), (W / 2 - 0.6, 13.5), (-W / 2 + 0.7, 14.0), (W / 2 - 0.6, 22.0), (-W / 2 + 0.6, 23.0))):
    parts.append(cyl(f"Pot{i}", x, y, 0, 0.5, 0.25, m["pot"], 12))
    parts.append(cyl(f"Plant{i}", x, y, 0.5, 1.2, 0.35, m["plant"], 8))
# entrance doors at the far end, 2 x 2.4 m, with a canopy sign
parts.append(box("DoorFrame", -1.2, 1.2, D - 0.1, D, 0, 2.5, m["frame"], 0))
parts.append(box("DoorGlass", -1.0, 1.0, D - 0.06, D - 0.04, 0, 2.4, m["glass"], 0))
parts.append(box("DoorMull", -0.03, 0.03, D - 0.1, D, 0, 2.4, m["frame"], 0))
join("Mall", [p for p in parts if p.type == "MESH"])
cam_marker((0.0, 0.4, 1.6), (0.0, D, 1.5))
export(out_path("mall"), "story_mall")
if PREVIEW:
    preview(PREVIEW, "story_mall", cam_loc=(0.0, 0.4, 1.6), target=(0.0, D, 1.5), lens=18)
