# Asset spec: Type III ambulance (patient compartment, first pass)

- **Output:** `public/models/ambulance_type3_interior.glb`, built by
  `tools/blender/ambulance_type3_interior.py` (Blender 5.3, headless:
  `blender -b -P tools/blender/ambulance_type3_interior.py`, add
  `-- --preview out.png --inside` for the only view that shows anything).
  Original geometry, no third-party mesh, texture or logo. License: project-owned.
- **Why it exists:** the exterior spec listed the interior as "not in this pass", and the
  call needs a compartment the player can ride in and work in (stretcher loading, the
  attendant seat, transport). It is built to sit inside the exterior's module shell
  (`ambulance_type3.py`: Blender y -0.80 to 3.50, x -1.18 to 1.18, z 0.95 to 2.85).
- **Real-world reference (layout only):** a US Type III module, squad bench on the curb
  side, cot on the street side, action area and counter over the cot, overhead cabinets
  over the bench, a CPR (attendant) seat at the head of the cot facing the rear. The
  second pass worked from photographs of a delivered Type II module supplied by the
  project owner, which set the yellow ceiling grab rail and rear sill plate, the dark
  inset cabinet door faces with their latches, the round dome lights, the dark action
  panel carrying the oxygen outlets, gauge and rocker switches, and the open bay in the
  cabinet run where the suction regulator and jar sit. No manufacturer's cabinet
  layout, badge or trade dress is copied.
- **Style:** project art direction (proposal 8.1): flat base colors for toon shading with
  outlines, no photo textures.
- **Frame:** meters, Blender Z up / -Y forward, ground at z = 0 with the suspension at rest,
  the same frame as the exterior, so the game parents it to the exterior's `host` node at the
  origin (`attachVehicleInterior`, `src/sim3d/vehicle/vehicleModel.js`). Facing -Y the
  driver's left is +X, so in the United States the curb side is -X and the street side is +X.
- **Envelope:** finished floor z = 0.86 (the load height
  `FLOOR_H` in `src/sim3d/equipment/stretcher.js` has to meet), ceiling z = 2.78,
  clear width x -1.13 to 1.13 (2.26 m, 89 in), front wall to rear doors y -0.72 to 3.42
  (4.14 m), rear door opening 1.22 m wide.
- **Named nodes:** `Interior` (floor, ceiling, front wall, both side walls, rear wall either
  side of the door opening), `Bench`, `CotRails` (two floor rails 0.38 m apart, cot
  centerline x = 0.43, which the game mounts the cot on), `CotHeadBracket`, `CprSeat`,
  `CabinetsStreet` (cabinet bodies either side of the open suction bay, their doors and
  latches, and the counter ledge), `CabinetsCurb` (overhead, same door treatment),
  `ActionArea` (panel, two oxygen outlets, gauge, switch panel and twelve rockers),
  `SuctionJar` and `SuctionLid`, `Dome_1` to `Dome_6` (round emissive ceiling lights),
  `GrabRail` with two stanchions, `SillPlate`, `RearStep_In`.
- **Palette:** panel #E8E6DF, floor #3C423F, upholstery #27313D, cabinet #CDD2D4,
  seam #2B2F33, counter #9BA2A6, dome #FFFDF4 (emissive), grab rail and sill plate
  #F2C300, cabinet door faces and action panel #2A2C30, oxygen outlets #1F7A45,
  suction jar #8FB8D8, switches #B5312B.
- **Budget:** under 8k triangles, under 300 KB. Built: 22 objects, 5,624 triangles,
  252,772 bytes.
- **Seats, for the game:** the attendant eye in the compartment is the CPR seat pan
  (x 0.15 to 0.75, pan top z = 1.50) plus a seated eye height, which `call3d.js` uses for
  the back-of-the-truck view.
- **Not in this pass:** opening rear doors and door leaves, cabinet doors that open, the
  oxygen bottle itself and its plumbing, the sharps and glove boxes, the bench headrests
  and the net restraints above it, interior lighting that responds to the dome switch,
  decals, and any collision geometry for the on-foot player (the back is a seated view
  for now). The floor is a flat dark panel: the reference's diamond plate is a texture,
  and this pipeline ships untextured flat colors for the toon pass.
