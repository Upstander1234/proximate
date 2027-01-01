# Asset spec: Type III ambulance (exterior, first pass)

- **Output:** `public/models/ambulance_type3.glb`, built by `tools/blender/ambulance_type3.py`
  (Blender 5.3, headless: `blender -b -P tools/blender/ambulance_type3.py`). Original geometry,
  no third-party mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only):** a US Type III ambulance, a box module on a heavy-duty
  van cutaway chassis, 158 in (4.01 m) wheelbase, about 22.5 ft (6.9 m) overall, 96 in (2.4 m)
  box width, about 9.3 ft (2.85 m) to the box roof, dual rear wheels. No manufacturer badge,
  grille shape or trade dress is copied; the grille and lamps are generic.
- **Style:** photoreal direction: real proportions, rounded forms, physically based materials
  (paint, chrome, aluminum, diamond plate, rubber, lens colors), no photo textures.
- **Exterior detail** (`tools/blender/vehicle_detail.py`): outside compartment doors with hinges and
  latches, skirt compartments and wheel arches, side step well, rear step bumper, red and lime rear
  chevrons, gold-pinstriped band, "NORTHWOOD EMS" lettering, lamps in bezels, grille, mirrors, wipers,
  underbody. Lettering is fictional; no real agency mark or Star of Life.
- **Frame:** meters, Blender Z up / -Y forward at export (glTF +Y up, +Z forward after the
  importer). Ground at z = 0 with the suspension at rest. Rear axle at y = +1.55 (Blender),
  front axle at y = -2.46: the same axle positions as `AMBULANCE_TYPE_III` in
  `src/sim3d/vehicle/raycastVehicle.js`. The model runs from the front plate at y = -3.62 to the
  dock bumpers at y = +3.81 (7.43 m), and the collision box there matches (`halfExtents.z`, `boxZ`).
- **Named nodes:** `Body` (cab and module, one mesh, material slots), `Glass`, `Wheel_FL`,
  `Wheel_FR`, `Wheel_RL`, `Wheel_RR` (origin at the wheel center, so the game can spin and steer
  them), `LightBar`, `Lamp_*` (emergency lamps, emissive slots the game drives).
- **Palette:** body white #F2F1EC, stripe red #C8312B, pinstripe #D9A521, chevron lime #D8E63A,
  lettering #14305C, trim #2B2F33, tires #1C1D1F, lamps red #E0362C / white #F5F2E6 / amber #F2A23A.
- **Size now:** about 60k triangles, 2.6 MB. Not optimized yet (owner: optimize later).
- **Cab:** `tools/blender/ambulance_type3_cab.py`, built into `Body`. Extra nodes the game
  moves (`src/sim3d/vehicle/vehicleModel.js`), each with its origin at the pivot: `SteeringWheel`
  (column axis), `SpeedoNeedle`, `TachNeedle`, `FuelNeedle`, `TempNeedle`, `GasPedal`,
  `BrakePedal`, `ParkPedal`, `Shifter` and `GearMark`.
  Nothing ahead of the driver rises into the windshield view. The `Ctl_*` buttons are picked by name.
