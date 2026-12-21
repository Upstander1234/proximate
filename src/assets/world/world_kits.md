# World kits: CC0 third-party models in the 3D world

Spec for the Kenney (kenney.nl) low-poly kits under `public/models/`. These are not drawn in the avatar's
cel-shaded style yet (their own PBR materials are kept; see "States"); that is the open item in proposal
8.1. Original art for this world is specified in the other files here and under `../vehicles/`,
`../characters/` and `../equipment/`.

## License
All four kits are **CC0** (public domain, no attribution required). Each folder keeps the pack's own
unmodified `LICENSE.txt` and a `README.md` saying which models were kept. Kenney asks for credit and does
not require it. No ACM-E or Arma assets are used (see `docs/design/3d_transition_proposal.md` section 4).

## Kits

| kit (folder) | pack and version | kept | used by | purpose |
|---|---|---|---|---|
| `buildings/` | City Kit (Commercial) 2.1 | 7 of 40 | `sim3d/world` (building exteriors on some maps) | exterior shells for commercial and civic types; the walkable interiors are NOT from this kit (`world/interiors.js`) |
| `nature/` | Nature Kit 1.0 | 4 of 330 | `sim3d/world` | roadside trees: `tree_default`, `tree_oak`, `tree_pineTallA`, `tree_thin` |
| `props/` | City Kit (Roads) 2.0 | 5 of ~70 | `sim3d/world` | construction barrier and cone, fire hydrant, two street lights, highway sign |
| `vehicles/` | Car Kit 3.1 | 20 | `sim3d/traffic/trafficView.js` (sedan, suv, suv2, truck), emergency and two-wheel models | civilian traffic; one merged mesh per model, thin instances per car |
| `library/furniture/` | Furniture Kit 2.0 | 142 on disk | `sim3d/world/furnish.js` (about 18 used: bed, sofa, TV and stand, table, rug, kitchen run, bathroom set, trash can) | furniture at the call address |

## Dimensions
Models are scaled at load to real sizes, not their authoring units: cars to a real length per model
(sedan 4.8 m, SUV 4.9 m, pickup 5.9 m; `trafficView.js` `LENGTH_M`); furniture by `furnish.js` per piece
to household sizes. Floor-to-floor is 3.2 m and ceilings 2.7 m (`world/interiors.js`), so furniture and
doors are sized against those.

## Interaction points
None of these carries interaction. Furniture is `isPickable = false` in `furnish.js`; traffic cars have an
animated box collider (own collision group) so the ambulance hits them, and nothing else. A patient lying
on or beside furniture is placed by the call, not by the model.

## States
Static, no animation. Cars have one pose (wheels are not spun). Materials: the car models share one PBR
material per model across every car (no per-car tint); everything else keeps its own PBR material. The
toon shader (`render/toon.js`) cannot use the kits' palette-atlas textures, which is why they are not
cel-shaded: converting them to flat colors per material is the work item for 8.1.

## Budget
- Cars: one draw call per model kind however many cars are on the road (thin instances of a merged mesh).
  Measured on this Mac, headed Chrome, 24 cars: draw calls 636 down to 451 on the slice map (traffic was
  353 of them before the merge). The rest is the pedestrians, about 29 draw calls each: see the draw-call
  budget note in `docs/spikes/phase0.md` (S7).
- Download: the kits total about 10 MB on disk (`vehicles/` 6.7 MB, `library/` 2.2 MB, `buildings/` 0.8 MB,
  `props/` 0.1 MB, `nature/` 0.06 MB). They load with the 3D mode, never with the 2D game.
- Per-file: all far under Cloudflare Pages' 25 MiB per-file limit.
