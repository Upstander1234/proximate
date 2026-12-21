# Fast hair iteration: grow styles on the dressed body saved by patient_mh.py (HAIR_DEV=<blend>) and
# render the head from four sides.
#   blender -b <blend> -P tools/blender/hair_dev.py -- <out dir> <style,style>
# EEVEE, alpha blended hair, a key, a fill and a rim light, the T-shirt and jeans outfit.
import bpy, os, sys, math, random
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
out, styles = sys.argv[sys.argv.index("--") + 1:][:2]
os.environ["HAIR_ONLY"] = styles
scene = bpy.context.scene
body = bpy.data.objects["body"]
eyes = bpy.data.objects["eyes"].data.vertices
rig = bpy.data.objects["Rig"]
src = open(os.path.join(ROOT, "tools", "blender", "hair_shapes.py")).read()
exec(src[:src.index('print("hair styles"')])

for o in scene.objects:
    if o.name.startswith("G_"):
        o.hide_render = not o.name.startswith("G_tshirtjeans")
for m in bpy.data.materials:
    if m.name.startswith("MH_Hair"):
        m.surface_render_method = "DITHERED"
        m.node_tree.nodes["Mix"].inputs[7].default_value = (0.02, 0.014, 0.011, 1)
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Specular IOR Level"].default_value = 0.35
        if m.name == "MH_Hair":  # highlights run across the strands, not along them
            tg = m.node_tree.nodes.new("ShaderNodeTangent")
            tg.direction_type = "UV_MAP"
            m.node_tree.links.new(tg.outputs["Tangent"], b.inputs["Tangent"])
            b.inputs["Anisotropic"].default_value = 0.85
            b.inputs["Anisotropic Rotation"].default_value = 0.25
        if m.name == "MH_Hair":  # the real texture alpha, not the exporter's 0.5 mask
            tex = [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image.name.startswith("hair_cards.")][0]
            m.node_tree.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
scene.collection.objects.link(cam)
cam.data.lens = 85
scene.camera = cam
for e, rot in ((3.2, (0.95, 0, -0.6)), (1.0, (1.2, 0, 1.2)), (2.5, (-1.9, 0, 3.0))):
    L = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    L.data.energy, L.rotation_euler = e, rot
    scene.collection.objects.link(L)
w = bpy.data.worlds.new("w")
scene.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.32, 0.34, 0.37, 1)
scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in [i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE"
scene.render.resolution_x, scene.render.resolution_y = 600, 700
scene.eevee.taa_render_samples = 64
at = Vector((0, CY, EY - 0.06))
for style in styles.split(","):
    for o in scene.objects:
        if o.name.startswith("H_"):
            o.hide_render = o.name != f"H_{style}"
    for view, a in (("front", 15), ("side", 80), ("back", 165), ("three", 215)):
        r = math.radians(a)
        pos = at + Vector((-math.sin(r) * 1.25, -math.cos(r) * 1.25, 0.12))
        cam.location = pos
        cam.rotation_euler = (at - pos).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out, f"{style}_{view}.png")
        bpy.ops.render.render(write_still=True)
print("done")
