"""renderCity.py: render a city export (tools/cityRender/exportCity.mjs) with Blender's Cycles on the CPU.
Needs the `bpy` module (pip install bpy, Python 3.13) or Blender's own Python:

    python renderCity.py /tmp/city.bin out.png --cam=x,h,z --look=x,h,z [--lens=28] [--samples=48] [--size=1280x720]

Coordinates are the game's (Babylon: x east, y up, z north). Materials follow the export: base color,
roughness, metallic and the same tiling PBR textures the game uses (public/textures/pbr), lit by the
game's sky map (public/env) and a sun along the game's sun direction (render/photoreal.js)."""
import json, os, struct, sys, math
import numpy as np
import bpy

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
args = dict(a[2:].split("=", 1) for a in sys.argv[3:] if a.startswith("--"))
src, out = sys.argv[1], sys.argv[2]
meta = json.load(open(src + ".json"))
raw = open(src, "rb").read()
V, I = meta["vertices"], meta["indices"]
P = np.frombuffer(raw, np.float32, V * 3, 0).reshape(-1, 3)
U = np.frombuffer(raw, np.float32, V * 2, V * 24).reshape(-1, 2)
COL = np.frombuffer(raw, np.float32, V * 4, V * 32).reshape(-1, 4)
IND = np.frombuffer(raw, np.uint32, I, V * 48)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
to_b = lambda x, y, z: (x, z, y)  # Babylon (x east, y up, z north) -> Blender (x east, y north, z up)

texcache = {}
def image(url):
    if not url:
        return None
    path = os.path.join(ROOT, "public", url.lstrip("/"))
    if path not in texcache:
        texcache[path] = bpy.data.images.load(path) if os.path.exists(path) else None
    return texcache[path]

mats = {}
def material(p):
    key = p["material"]
    if key in mats:
        return mats[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    r, g, b = p["color"]
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1)
    # Per-vertex color multiplies the base color (and the texture), as Babylon does.
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = "Col"
    vmix = nt.nodes.new("ShaderNodeMix"); vmix.data_type = "RGBA"; vmix.blend_type = "MULTIPLY"; vmix.inputs["Factor"].default_value = 1
    vmix.inputs["A"].default_value = (r, g, b, 1)
    nt.links.new(vc.outputs["Color"], vmix.inputs["B"]); nt.links.new(vmix.outputs["Result"], bsdf.inputs["Base Color"])
    def base_into(socket):
        nt.links.new(socket, vmix.inputs["A"])
    bsdf.inputs["Roughness"].default_value = p.get("roughness", 0.8)
    bsdf.inputs["Metallic"].default_value = p.get("metallic", 0)
    if p.get("alpha", 1) < 1:
        bsdf.inputs["Alpha"].default_value = p["alpha"]
    if p.get("emissive"):
        bsdf.inputs["Emission Color"].default_value = (r, g, b, 1)
        bsdf.inputs["Emission Strength"].default_value = 3
    t = p.get("tex")
    if t:
        uv = nt.nodes.new("ShaderNodeUVMap")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (t["scale"], t["scale"], 1)
        nt.links.new(uv.outputs["UV"], mp.inputs["Vector"])
        alb = image(t["albedo"])
        if alb:
            n = nt.nodes.new("ShaderNodeTexImage"); n.image = alb
            nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
            if t.get("tint"):
                # The game mixes 60% of the palette color with a light grey over the photo (surfaces.js).
                mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
                mix.inputs["Factor"].default_value = 1
                mix.inputs["B"].default_value = (r * 0.6 + 0.4, g * 0.6 + 0.4, b * 0.6 + 0.4, 1)
                nt.links.new(n.outputs["Color"], mix.inputs["A"]); base_into(mix.outputs["Result"])
            else:
                base_into(n.outputs["Color"])
        nim = image(t.get("normal"))
        if nim:
            nim.colorspace_settings.name = "Non-Color"
            n = nt.nodes.new("ShaderNodeTexImage"); n.image = nim
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(mp.outputs["Vector"], n.inputs["Vector"]); nt.links.new(n.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        rim = image(t.get("rough"))
        if rim:
            rim.colorspace_settings.name = "Non-Color"
            n = nt.nodes.new("ShaderNodeTexImage"); n.image = rim
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(mp.outputs["Vector"], n.inputs["Vector"]); nt.links.new(n.outputs["Color"], sep.inputs["Color"])
            nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    mats[key] = m
    return m

for p in meta["parts"]:
    vs, vc, is_, ic = p["vstart"], p["vcount"], p["istart"], p["icount"]
    pos = P[vs:vs + vc][:, [0, 2, 1]]
    tri = (IND[is_:is_ + ic].astype(np.int64)).reshape(-1, 3)[:, [0, 2, 1]]  # the axis swap mirrors, so flip the winding
    me = bpy.data.meshes.new(p["name"])
    me.vertices.add(vc); me.vertices.foreach_set("co", pos.ravel())
    me.loops.add(tri.size); me.loops.foreach_set("vertex_index", tri.ravel().astype(np.int32))
    me.polygons.add(len(tri)); me.polygons.foreach_set("loop_start", np.arange(0, tri.size, 3, dtype=np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(tri), 3, np.int32))
    uvl = me.uv_layers.new(name="UV")
    uvl.data.foreach_set("uv", U[vs:vs + vc][tri.ravel()].ravel())
    ca = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    ca.data.foreach_set("color", COL[vs:vs + vc].ravel())
    me.update(); me.validate()
    me.materials.append(material(p))
    ob = bpy.data.objects.new(p["name"], me)
    scene.collection.objects.link(ob)

# Parked cars: each model loaded once, scaled to its real size, then copied to each space.
models = {}
def car_model(kind, size):
    if kind not in models:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public/models/vehicles", kind + ".glb"))
        new = [o for o in bpy.data.objects if o not in before]
        bpy.context.view_layer.update()
        parts = [(o.data, o.matrix_world.copy()) for o in new if o.type == "MESH"]
        pts = [m @ v.co for d, m in parts for v in d.vertices]
        lo = [min(p[i] for p in pts) for i in range(3)]; hi = [max(p[i] for p in pts) for i in range(3)]
        for o in new:
            bpy.data.objects.remove(o)
        # The model's length runs along Blender y after import.
        scale = (size["w"] / (hi[0] - lo[0]), size["len"] / (hi[1] - lo[1]), size["h"] / (hi[2] - lo[2]))
        models[kind] = (parts, scale, lo[2])
    return models[kind]

from mathutils import Matrix
for c in meta.get("cars", []):
    parts, scale, floor = car_model(c["kind"], c)
    # glTF forward (+z) arrives as -y; yaw is measured from north, clockwise.
    place = (Matrix.Translation((c["x"], c["z"], 0)) @ Matrix.Rotation(math.pi - c["yaw"], 4, "Z")
             @ Matrix.Diagonal((*scale, 1)) @ Matrix.Translation((0, 0, -floor)))
    for data, m in parts:
        ob = bpy.data.objects.new("parked", data)
        ob.matrix_world = place @ m
        scene.collection.objects.link(ob)

# Sky light and sun, as in render/photoreal.js.
world = bpy.data.worlds.new("sky"); scene.world = world; world.use_nodes = True
env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(os.path.join(ROOT, "public/env/kloofendal_48d_partly_cloudy_puresky_1k.hdr"))
bg = world.node_tree.nodes["Background"]; bg.inputs["Strength"].default_value = 0.85
world.node_tree.links.new(env.outputs["Color"], bg.inputs["Color"])
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 4.0; sun.angle = math.radians(1.5); sun.color = (1, 0.96, 0.9)
so = bpy.data.objects.new("sun", sun); scene.collection.objects.link(so)
d = np.array(to_b(-0.4, -1, 0.3)); d /= np.linalg.norm(d)
so.rotation_mode = "QUATERNION"
from mathutils import Vector
so.rotation_quaternion = Vector(tuple(-d)).to_track_quat("Z", "Y")

cam = bpy.data.cameras.new("cam"); cam.lens = float(args.get("lens", 28)); cam.clip_end = 3000
co = bpy.data.objects.new("cam", cam); scene.collection.objects.link(co); scene.camera = co
cx, cy, cz = map(float, args["cam"].split(",")); lx, ly, lz = map(float, args["look"].split(","))
co.location = to_b(cx, cy, cz)
co.rotation_mode = "QUATERNION"
co.rotation_quaternion = (Vector(to_b(lx, ly, lz)) - Vector(to_b(cx, cy, cz))).to_track_quat("-Z", "Y")

w, h = map(int, args.get("size", "1280x720").split("x"))
r = scene.render
r.engine = "CYCLES"; r.resolution_x = w; r.resolution_y = h; r.filepath = out
scene.cycles.device = "CPU"; scene.cycles.samples = int(args.get("samples", 48)); scene.cycles.use_denoising = True
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"
bpy.ops.render.render(write_still=True)
print("wrote", out)
