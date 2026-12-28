# Asset spec: Type I ambulance (exterior and cab)

- **Output:** `public/models/ambulance_type1.glb`, built by `tools/blender/ambulance_types12.py -- --type 1`
  (Blender 5.3, headless). Original geometry, no third-party mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only):** a US Type I ambulance: a box module on a conventional heavy-duty pickup chassis (cab with a hood, separate from the module, 0.2 m gap, visible frame rails), 170 in (4.32 m) wheelbase, about 7.6 m overall, 2.42 m box width, about 2.9 m to the box roof, dual rear wheels. No manufacturer badge, grille shape or trade dress is copied.
- **Style, frame, named nodes, palette:** the same as `ambulance_type3.md`. Axles: front axle y = -2.62, rear y = +1.70, wheel radius 0.42 (Blender frame).
  No physics parameter set exists yet for this type; `raycastVehicle.js` has only `AMBULANCE_TYPE_III`.
- **Size now:** about 49k triangles, 1.9 MB, in line with the Type III. Not optimized yet (owner: optimize later).
- **Exterior detail:** the same `tools/blender/vehicle_detail.py` set as the Type III. Lettering is fictional.
