# Run the finishing pass (polish.py) on an exported player or patient model and write it back, with the same export
# settings as patient_mh.py. For checking a fix without the MakeHuman source folder; a full rebuild with
# patient_mh.py --player runs the same pass.
#   blender -b -P tools/blender/repolish.py -- public/models/player_f.glb [out.glb]
# (patient_f.glb and patient_m.glb too: the pants and base layer steps find nothing there and pass.)
import os
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
src = argv[0]
out = argv[1] if len(argv) > 1 else src
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type == "MESH" and not o.data.materials and o.parent is None:  # the importer's bone display shape
        bpy.data.objects.remove(o)
exec(open(os.path.join(ROOT, "tools", "blender", "polish.py")).read())
for o in bpy.context.scene.objects:
    o.select_set(False)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_image_format="AUTO",
                          export_animations=False, export_morph_normal=False)
print("wrote", out, os.path.getsize(out))
