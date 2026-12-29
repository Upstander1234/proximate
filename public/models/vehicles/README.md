# Vehicle models (all CC0 except the project's own)

The `nw_*.glb` files are this project's own models (`src/assets/vehicles/street_vehicles.md`), built
to real size, and are what the 3D city draws. The rest are downloaded models. None of them is to
scale as a file: whatever loads one sizes it.

| file | source | used by |
|---|---|---|
| `sedan.glb`, `suv.glb` | Kenney "Car Kit" 3.1 (`kenney.nl/assets/car-kit`, `LICENSE.txt`) | story showroom and home garage, scaled to real size |
| `suv2.glb` | RgsDev "Free Low Poly Vehicles Pack" (OpenGameArt mirror, `LICENSE-rgsdev.txt`), converted with `fbx2gltf` | story showroom and home garage, scaled to real size |
| `motorcycle.glb` | OpenGameArt "Fancy Motorcycle", converted with `obj2gltf`, untextured | downed motorcycle at a road call, scaled to 2.1 m |
| `bicycle.glb` | OpenGameArt "3D Vehicles Pack", converted with `obj2gltf`, flat gray | downed bicycle at a road call, scaled to 1.75 m |
| `scooter.glb` | "Low Poly Vespa" (`poki3d.itch.io/low-poly-vespa`) | nothing yet |

`Textures/colormap.png` is the Kenney kit's shared paint; `colormap_roughness.png` beside it is ours
(`../../../src/sim3d/render/finishes.js`).

The toy-sized Kenney ambulance, fire engine, police car and pickup, the other RgsDev conversions,
`ebike.glb` and `golfcart.glb` (80 m long as a file) were removed: nothing loaded them. They are in
git history. There is no golf cart model now.
