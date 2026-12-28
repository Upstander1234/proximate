# ED stretcher (receiving bay bed)

- **Output:** `public/models/ed_bed.glb`, built by `tools/blender/ed_bed.py`.
- **What it is:** the hospital's wheeled emergency-department stretcher the cot is slid onto at the bay
  (state and rules: `src/sim3d/call/edBay.js`; renderer: `src/sim3d/equipment/edBedView.js`).
- **Size:** 2.05 m long, 0.86 m wide over the rails (class-typical US ED stretcher), built with the
  mattress top at 0.66 m, the height a bay that was told we were coming leaves it
  (`BED_READY_H`). Travel 0.56 to 0.97 m (`BED_TRAVEL`).
- **Frame:** meters, Z up in Blender, head end at -Y, as the cot, so it exports head end toward +z in the game.
- **Nodes the game drives:** `BedDeck` translates in y for the height, `BedBase` scales in y from the
  ground for the same setting, `BedRailL` / `BedRailR` fold down about their own hinge.
- **Look:** light grey frame, dark grey base shroud, pale blue vinyl mattress, grey rails, four 125 mm casters.
- **Budget:** under 1,500 triangles, one material per color, no textures (phone friendly, portable).
