# Asset spec: Type III ambulance (exterior, first pass)

- **Output:** `public/models/ambulance_type3.glb`, built by `tools/blender/ambulance_type3.py`
  (Blender 5.3, headless: `blender -b -P tools/blender/ambulance_type3.py`). Original geometry,
  no third-party mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only):** a US Type III ambulance, a box module on a heavy-duty
  van cutaway chassis, 158 in (4.01 m) wheelbase, about 22.5 ft (6.9 m) overall, 96 in (2.4 m)
  box width, about 9.3 ft (2.85 m) to the box roof, dual rear wheels. No manufacturer badge,
  grille shape or trade dress is copied; the grille and lamps are generic.
- **Style:** project art direction (proposal 8.1): clean, slightly rounded forms, flat base
  colors meant for toon shading with outlines, no photo textures.
- **Frame:** meters, Blender Z up / -Y forward at export (glTF +Y up, +Z forward after the
  importer). Ground at z = 0 with the suspension at rest. Rear axle at y = +1.55 (Blender),
  front axle at y = -2.46: the same axle positions as `AMBULANCE_TYPE_III` in
  `src/sim3d/vehicle/raycastVehicle.js` (front overhang 1.04 m, rear overhang 1.95 m).
- **Named nodes:** `Body` (cab and module, one mesh, material slots), `Glass`, `Wheel_FL`,
  `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (origin at the wheel center, so the game can spin and steer
  them), `LightBar`, `Lamp_*` (emergency lamps, emissive slots the game drives).
- **Palette:** body white #F2F1EC, stripe red #C8312B, trim and bumpers dark gray #2B2F33,
  tires #1C1D1F, rims #B8BCC0, glass #26323A, lamps red #E0362C / white #F5F2E6 / amber #F2A23A.
- **Budget:** under 15k triangles, under 300 KB.
- **Not in this pass:** interior, opening doors, text decals, wheel-well cutouts in the box.
