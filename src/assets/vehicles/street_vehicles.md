# Street vehicles (3D)

Thirteen original low-poly models built by `tools/blender/street_vehicles.py` (needs pip `bpy`) into
`public/models/vehicles/nw_<name>.glb`: `sedan`, `suv`, `suv2` (a minivan), `truck` (a pickup),
`police` (patrol sedan), `engine` (pumper), `ladder` (rear-mount aerial), `rescue` (walk-around heavy
rescue), `tender` (water tender, about 3,000 gallons), `hazmat` (walk-in hazardous materials unit)
`brush` (type 6 wildland engine), `arff` (6x6 airport crash tender in lime yellow) and
`lifeguard` (4x4 beach lifeguard pickup with a board rack and rescue cans).

- Real size, matching `VEHICLE_SIZE` in `src/sim3d/world/streetRules.js`. The game does not rescale them.
  Mirrors stick out past the width there, as on a real car.
- One mesh, one material each (a swatch palette for color, roughness and metal): one draw call per kind.
- The patrol car is modeled inside (dash, wheel, computer, front seats, partition, rear bench), so its
  glass is see-through and is a second material and draw call.
- Triangles: civilian about 2,500, patrol car 4,500, fire apparatus about 10,000 (only a few stand).
- No badges, brand grilles or agency logos. Lettering says Northwood.
