# Asset spec: Type II ambulance (exterior and cab)

- **Output:** `public/models/ambulance_type2.glb`, built by `tools/blender/ambulance_types12.py -- --type 2`
  (Blender 5.3, headless). Original geometry, no third-party mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only):** a US Type II ambulance: a high-roof van with one shell, 144 in (3.66 m) wheelbase, about 6.1 m from bumper to rear step (6.3 m with step trim), 2.02 m wide, about 2.7 m tall, single rear wheels, curb-side sliding door. No manufacturer badge, grille shape or trade dress is copied.
- **Style, frame, named nodes, palette:** the same as `ambulance_type3.md`. Axles: front axle y = -1.95, rear y = +1.71, wheel radius 0.36 (Blender frame).
  No physics parameter set exists yet for this type; `raycastVehicle.js` has only `AMBULANCE_TYPE_III`.
- **Size now:** about 35k triangles, 1.3 MB, in line with the Type III. Not optimized yet (owner: optimize later).
- **Exterior detail:** the same `tools/blender/vehicle_detail.py` set as the Type III. Lettering is fictional. The curb-side slider is modeled closed; it does not slide.
