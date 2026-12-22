# Asset spec: the first call's apartment props (first pass)

- **Purpose:** the clutter in a small lived-in flat. These are not dressing: the
  furniture is what makes the floor too small to work on, the clue is in a drawer
  somebody has to open, and the boxes on the landing are what stops a stair chair.
  Every piece has a real footprint, a real height, and (where it can be moved) a real
  mass, in `src/sim3d/world/walkUpPlan.js`, which is what the check measures.
- **Output (not built yet):** parametric boxes today, drawn by
  `src/sim3d/world/walkUp.js`. If modeled, one file a piece under
  `public/models/apartment/`, named for the prop id so the plan keeps placing them:
  `couch.glb`, `coffee_table.glb`, `mattress.glb`, `dresser.glb`, `fridge.glb`,
  `stove.glb`, `kitchen_counter.glb`, `wall_cabinet.glb`, `toilet.glb`, `vanity.glb`,
  `mirror_cabinet.glb`, `bathtub.glb`, `tv_stand.glb`, `backpack.glb`, `crate.glb`,
  `drying_rack.glb`, `dining_table.glb`, `dining_chair.glb`, `laundry_basket.glb`,
  `moving_boxes.glb`, `mailbox_bank.glb`, `stroller.glb`, `bin.glb`, `floor_lamp.glb`,
  `bath_mat.glb`, `shelf.glb`, `closet_shelf.glb`. Original geometry, no third-party
  mesh, texture or logo. License: project-owned.
- **Real-world reference (shape only, no brand or trade dress):** ordinary cheap
  furniture, a few years old and not matching. Nothing staged, nothing clean.
- **Size and mass (from the plan; these are the authoritative figures):**
  - Sleeper sofa 2.05 x 0.92 x 0.82 m, 95 kg. [E] manufacturer shipping weights for
    three-seat sofa beds are 90 to 110 kg, which is why one person cannot shift it.
  - Coffee table 1.10 x 0.60 x 0.42 m, 18 kg: one person can shove it.
  - Moving boxes on the landing 0.62 x 0.70 x 0.80 m, 11 kg: carried, not shoved.
  - Bath 0.78 x 1.52 m, toilet 0.40 x 0.68 m, vanity 0.46 x 0.46 m, all fixed: there
    is nothing in a bathroom a crew can move, which is why the patient has to come out.
  - Whether one or two people can move a piece comes from Snook and Ciriello's push
    tables (an initial push of about 250 N is acceptable to 75% of men) against a
    coefficient of friction of 0.4: about 60 kg for one, about 120 kg for two.
    [E] Snook & Ciriello, Liberty Mutual tables. See `src/sim3d/life/apartmentSearch.js`.
- **Moving parts and states (rules: `src/sim3d/life/apartmentSearch.js`):**
  - `openable`: the wall cabinet, the mirror cabinet and the dresser have a door or a
    drawer that has to be opened before anything in them can be found.
  - `search`: a piece can hold a clue. Searching takes about two and a half seconds
    and needs both hands.
  - `mass`: a piece with a mass can be shoved, and it slides against real collision at
    a speed that falls with its weight.
  - A piece no taller than 300 mm is stepped over rather than walked round, which is
    how a mattress on the floor does not seal a bedroom door.
- **Named nodes (if modeled):** `body` plus `door` or `drawer` with its pivot on the
  hinge or slide line, for anything `openable`.
- **Interaction points:** the drawer or door front, and the face a shove is applied
  to (the ring's "shove" uses the direction the player is facing, not a handle).
- **Palette:** nothing matches. Greens and browns for the soft furniture, white
  goods going yellow, bare chipboard on the cheap pieces, grey plastic for bins.
- **Budget:** one mesh a piece, kept separate from the merged shell so it can be
  picked, looked at and moved. 28 pieces in this flat.
