# Asset spec: 3D people (first pass)

- **Output:** `public/models/person_a.glb` and `public/models/person_b.glb`, built by
  `tools/blender/person.py -- --build a|b` (Blender 5.3, headless). Original geometry, no
  third-party mesh, texture or likeness. License: project-owned.
- **Use:** pedestrians, bystanders, crew partners and patients in the 3D world. Only the player's
  own avatar stays 2D (proposal 8.1); these match its soft anime cel style through the toon
  material (`src/sim3d/render/toon.js`).
- **Proportions:** about 6.5 heads tall at 1.70 m (build a) and 1.62 m (build b, narrower
  shoulders, wider hips). Large eyes, small mouth, simple bangs; no nose geometry.
- **Rig:** no skinning. A node hierarchy with pivots at the joints, animated in code by rotating
  nodes: `Hips` > `Spine` > `Neck` > `Head`; `Spine` > `UpperArm_L/R` > `LowerArm_L/R` >
  `Hand_L/R`; `Hips` > `Thigh_L/R` > `Shin_L/R` > `Foot_L/R`. Left is the person's left.
- **Frame:** meters, Blender Z up, facing -Y (the same as the vehicles; +Z forward in Babylon).
  Feet on z = 0.
- **Materials (recolored per person in game):** `P_Skin`, `P_Hair`, `P_Top`, `P_Bottom`,
  `P_Shoes`, `P_Eye`, `P_EyeHi`, `P_Mouth`. Hair styles are separate meshes under `Head`:
  `Hair_Short`, `Hair_Bob`, `Hair_Pony`; the game shows one.
- **Budget:** under 6k triangles, under 250 KB per file.
- **Not in this pass:** fingers, facial expressions, clothing folds, skinned deformation at the
  joints (the joint seams are hidden by rounded ends).

## Skinned patient (`public/models/patient_m|f.glb`)

Built by `tools/blender/patient_mh.py` from MakeHuman assets, all released CC0:
base mesh (`base.obj`, "body" group), the system asset pack (skins, clothes, shoes,
hair, eyebrows, eyes) and the caucasian young adult shape targets
(makehumancommunity/makehuman, `data/targets/macrodetails`). Bones carry the joint
names `person.js` drives, plus `Chest` for breathing; `EyesClosed` is a shape key.
Source files are not in the repo. Not done: other skin tones and ages (the pack has
them), eyelashes, expressions, and the same treatment for partner and bystanders.
