# Asset spec: 3D people (first pass)

## Everyone but the player and the patient (`public/models/npc_*.glb`)

Built by `tools/blender/npc.py` from the models already in `public/models` (no source folder
needed): the player's CC0 MakeHuman body dressed in one outfit, the covered skin left out, its
own face and build, decimated to about 27k triangles. `npc_hair_<m|f>_<style>.glb` are the four
hair styles, this project's own geometry, hung on the head joint. `src/sim3d/people/npcLook.js`
picks the model and colors for a look (skin, hair, brows, shoes, a shop's staff shirt).
Rebuild all: `python tools/blender/npc.py` (needs `bpy` and `numpy`).

The older jointed rigs (`person_a|b.glb`, `tools/blender/person.py`) are no longer spawned; the
pose code was measured on them.

## Skinned patient (`public/models/patient_m|f.glb`)

Built by `tools/blender/patient_mh.py` from MakeHuman assets, all released CC0:
base mesh (`base.obj`, "body" group), the system asset pack (skins, clothes, shoes,
hair, eyebrows, eyes) and the caucasian young adult shape targets
(makehumancommunity/makehuman, `data/targets/macrodetails`). Bones carry the joint
names `person.js` drives, plus `Chest` for breathing; `EyesClosed` is a shape key.
Source files are not in the repo. The game tints skin by the patient's look and swaps the
hair proxy for the built styles. Not done: other ages, eyelashes, expressions.
