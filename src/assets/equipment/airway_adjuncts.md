# Airway adjuncts (3D)

Code: `src/sim3d/equipment/airwayAdjuncts.js`. Preview: `/sim3d-airway.html`
(`?item=npa&view=front|side|quarter|top`, add `&seat=1` to put it on a person).
Geometry only: no procedure or gameplay logic.

Original primitives at real dimensions, toon-shaded (`render/toon.js`) with a
0.35 mm outline. The reference frames informed general recognizability only; no
brands or copied assets.

## Frame

Meters. Origin at the seating point (nostril rim, or incisors/lips plane),
+Z out of the face, +Y toward the crown, +X toward the patient's right. The
inserted part runs along -Z and turns toward -Y.

## Models and sizes

Dimensions are nominal common values from general clinical knowledge, not a
checked manufacturer table. [A]

| factory | sizes (default bold) | dimensions |
|---|---|---|
| `createNpa` | 28, **30**, 32 Fr | ID 6 / 7 / 8 mm, OD = Fr/3 mm, length 13 / 14 / 15 cm, left-facing bevel, trumpet flange |
| `createOpa` | 3, **4**, 5 | Guedel length 90 / 100 / 110 mm; yellow / red / orange bite block (color codes vary by maker) |
| `createSupraglottic` | 3, **4**, 5 | 30-60 / 50-90 / 90+ kg; gel cuff, bite block, 15 mm connector, gastric port |
| `createEtTube` | ID 7, **7.5**, 8, 8.5 | OD 9.6-11.5 mm, length 31-33 cm, cuff 26 mm, Murphy eye, cm marks, pilot line; options `depthAtTeeth` (22), `cuffInflated` |
| `createLaryngoscope` | Mac **3**, 4 | blade 13 / 15.5 cm, handle 29 mm across, 14.5 cm long |
| `createBvm` | adult | 1500 mL bag, mask about 10 x 11 cm, reservoir, O2 tubing; 15 mm ISO 5356-1 patient port; options `mask`, `side` |

`node.metadata`: `adjunct`, `size`, and where useful `tip` (local) and
`connector` `{ position, direction }` (local) for mating a bag to a tube.

The laryngoscope is a hand tool: its origin is the hinge, handle up +Y.

## Seating

`seatAdjunct(node, person.joints.Head, anchor, { scale })` with anchors
`nostrilR` (NPA), `mouth` (OPA, supraglottic, ET tube) and `mask` (BVM), and
`scale` 1.65/1.75 for build b. It positions in world space and then calls
`setParent`, because the person glTF root is mirrored. The anchors are measured
from the rig in `tools/blender/person.py`. The rig has no nostrils or open
mouth, so a seated adjunct hides its inserted part inside the head.

Bag on a tube: `createBvm(scene, { mask: false })`, parented to the tube or
supraglottic node at `metadata.connector.position` (identity rotation).

Not modeled: squeezing bag, cuff inflation animation (rebuild with
`cuffInflated`).
