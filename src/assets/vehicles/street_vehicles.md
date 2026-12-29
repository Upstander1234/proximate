# Street vehicles (3D)

Seven original low-poly models built by `tools/blender/street_vehicles.py` (needs pip `bpy`) into
`public/models/vehicles/nw_<name>.glb`: `sedan`, `suv`, `suv2` (a minivan), `truck` (a pickup),
`police` (patrol sedan), `engine` (pumper) and `ladder` (rear-mount aerial).

- Real size, matching `VEHICLE_SIZE` in `src/sim3d/world/streetRules.js`. The game does not rescale them.
  Mirrors stick out past the width there, as on a real car.
- One mesh, one material each (a swatch palette for color, roughness and metal): one draw call per kind.
- The patrol car is modeled inside (dash, wheel, computer, front seats, partition, rear bench), so its
  glass is see-through and is a second material and draw call.
- Triangles: civilian about 2,500, patrol car 4,500, fire apparatus about 10,000 (only a few stand).
- No badges, brand grilles or agency logos. Lettering says Northwood.
