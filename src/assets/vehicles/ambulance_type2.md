# Asset spec: Type II ambulance (exterior, first pass)

- **Output:** `public/models/ambulance_type2.glb`, built by `tools/blender/ambulance_types12.py -- --type 2`
  (Blender 5.3, headless). Original geometry, no third-party mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only):** a US Type II ambulance: a high-roof van with one shell, 144 in (3.66 m) wheelbase, about 6.1 m overall, 2.0 m wide, about 2.72 m tall, single rear wheels, curb-side sliding door. No manufacturer badge, grille shape or trade dress is copied.
- **Style, frame, named nodes, palette:** the same as `ambulance_type3.md`. Axles: front axle y = -1.95, rear y = +1.71, wheel radius 0.36 (Blender frame).
  No physics parameter set exists yet for this type; `raycastVehicle.js` has only `AMBULANCE_TYPE_III`.
- **Budget:** under 15k triangles, under 300 KB (first pass: 5.3k triangles, 175 KB).
- **Not in this pass:** interior, opening doors, text decals, toon material.
