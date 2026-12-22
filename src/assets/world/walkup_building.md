# Asset spec: the first call's walk-up (first pass)

- **Purpose:** the building the first call happens in. The crew park at the curb,
  carry their gear in through a street door, climb two flights to the second floor,
  work in a cramped flat, and bring the patient back down the same stair on a chair.
  The stair is the whole point of the building: it is the obstacle the call is built
  around, not scenery.
- **Output (not built yet):** parametric boxes today, drawn by
  `src/sim3d/world/walkUp.js` from `src/sim3d/world/walkUpPlan.js`. If this is ever
  modeled, it should become a kit of pieces, not one mesh, because the plan places
  them: `public/models/walkup/{tread, landing_slab, stringer, newel, balustrade,
  door_leaf_panelled, door_frame, radiator, mailbox_bank, light_fixture_tube}.glb`.
  Original geometry, no third-party mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only, no brand or trade dress):** a pre-war American
  three-storey walk-up with two flats a floor, a shared stair core at the back of the
  plan, and a half landing where the stair turns 180 degrees. No elevator. The stair
  predates the current code, which is why the tread is 250 mm and not the 254 mm
  IRC R311.7.5.2 now wants.
- **Size (from `walkUpPlan.js`, which is where these are authoritative):**
  - Riser 190 mm, tread 250 mm, eight risers to a half landing, two flights to a
    storey, so storey to storey is 3.04 m and the ceiling is 2.70 m. [E] IRC R311.7.5
    (riser at most 196 mm), R311.7.3 (at most 3.84 m of rise between landings).
  - Stair 950 mm clear wide, half landing 1.0 m deep. [E] IRC R311.7.1, R311.7.6.
  - Headroom over a nosing 2.79 m. [E] IRC R311.7.2 wants at least 2.03 m.
  - Guard 960 mm. [E] IRC R312.1.2 wants at least 914 mm.
  - Street door 910 mm leaf; flat doors 810 mm; bathroom 710 mm; closet 760 mm. [A]
  - Landing outside the flat's door 1.25 m deep, which is not enough to swing that
    door and stand a stair chair on it at the same time. That is deliberate.
- **Moving parts and states (rules: `src/sim3d/world/walkUp.js`):**
  - Every door is a leaf on a hinge, with a collider in its doorway while it is shut.
    Half a second a swing, the same rate the street doors already use.
  - The flat's own front door swings OUT onto the landing. While it stands open its
    leaf takes most of the landing, and the crew have to shut it to get a chair past.
  - A locked flat is drawn as a leaf in a solid wall: there is no gap behind it.
- **Named nodes (if modeled):** `tread_%02d`, `landing_%d`, `rail_%d`, `leaf_<doorId>`
  with its pivot at the hinge line, `fixture_<roomId>`.
- **Interaction points:** the door handles (the ring already offers "open" and
  "close"), the light switch beside each doorway, and the head of each flight, which
  is where a stair chair is set down and turned.
- **Palette:** tired rent-controlled interior. Walls off-white going yellow, stair
  treads worn brown paint, landing tile grey, flat floors oak-ish board with vinyl in
  the kitchen and tile in the bathroom. Stair core lit by 4000 K tubes, the flat by
  2700 K bulbs: the two read as visibly different light, which is the point.
- **Budget:** interior only, built on demand and dropped when the call ends. A few
  hundred boxes merged per material, plus one mesh per door leaf and one per piece of
  furniture (those have to stay separate: they are looked at, searched and shoved).
