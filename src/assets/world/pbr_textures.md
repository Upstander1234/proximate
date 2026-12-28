# World textures and sky (all CC0)

- ambientCG (https://ambientcg.com, CC0 1.0): Asphalt026C, Bricks076C, Concrete034, Grass004,
  PavingStones070, Plaster001, RoofingTiles006, Tiles074, WoodFloor041. 1K color, 512 normal
  and roughness, in `public/textures/pbr/`.
- Poly Haven (https://polyhaven.com, CC0): `kloofendal_48d_partly_cloudy_puresky`, 1K HDR in
  `public/env/` for lighting and 4K JPG in `public/textures/` for the visible sky. The JPG's half below the
  horizon (a mirrored, streaky reflection in the original) is blurred to smooth haze.
- In house (tools/textures/makeFacadeTextures.py, ours, no third-party source): FacadeBrick,
  FacadeSiding, FacadeShingle, FacadeCorrugated, FacadeBrownstone, FacadeTile, Sidewalk. 512 color,
  normal and roughness, in `public/textures/pbr/`. What they are for: `building_facades.md`.
- In house (tools/textures/makeFurnitureTextures.py): FurnitureWood and FurnitureCloth, 256
  color only, multiplying each piece's own color.
