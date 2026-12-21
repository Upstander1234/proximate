# Asset spec: wheeled ambulance cot (first pass)

- **Output:** `public/models/stretcher.glb`, built by `tools/blender/stretcher.py`
  (Blender 5.3, headless: `blender -b -P tools/blender/stretcher.py`, add
  `-- --preview out.png` for a look). Original geometry, no third-party mesh,
  texture or logo. License: project-owned.
- **Real-world reference (shape only):** a US two-person manual ambulance cot: about
  2.0 m long, 0.58 m over the track, eight height settings from about 0.34 m to about
  1.02 m at the deck, 110 mm casters, folding side rails, a vinyl mattress and
  restraint straps. No manufacturer's frame geometry, badge or trade dress is copied.
- **Style:** project art direction (proposal 8.1): flat base colors for toon shading
  with outlines, no photo textures.
- **Frame:** meters, Blender Z up / -Y forward, the same frame as the vehicles, with
  the cot's head end at -Y so it loads head first into a module built in that frame
  with no extra turn. Ground at z = 0.
- **Built pose:** deck top at z = 0.83, the load height the compartment floor sets
  (`FLOOR_H` and `HEIGHTS` in `src/sim3d/equipment/stretcher.js`), rails up, straps on.
- **Named nodes, and what moves them:** each node's origin is where its motion starts,
  so the game needs no extra pivots.
  - `CotDeck` (frame rails, cross members, deck panel, mattress, push bar, load bar):
    origin on the ground under the cot's center; the game translates it in y for the
    height setting.
  - `CotLegs` (four legs, four casters, two braces): origin on the ground, so scaling
    it in y for the same setting keeps the casters on the ground. The casters stretch
    with it, by 7 cm at the top setting; a scissor undercarriage would not, and is the
    second pass.
  - `CotRailL`, `CotRailR`: origin on the deck edge at the hinge line, so a rotation
    about y folds the rail down the side.
  - `CotStraps` (three cross straps and the shoulder harness): shown only while the
    patient is strapped in.
- **Palette:** taken from photographs of a US power cot, which is safety yellow
  with black trim: frame and undercarriage #F2C300, deck panel and fold-down side
  rails #24262A, mattress #17191C, strap webbing #3A3E45, release handles #C8312B,
  casters #1C1D1F.
- **Budget:** under 4k triangles, under 150 KB. Built: 5 objects, 2,712 triangles,
  104,244 bytes.
- **Not in this pass:** a scissor undercarriage, a raised backrest, the head-end
  antler that locks into the floor bracket, a folding foot end, wheel steer, the
  patient's own weight on the pad, and any collision geometry.
