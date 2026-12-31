# Asset spec: tracked stair chair (first pass)

- **Purpose:** the first call's extrication: the patient is moved from the apartment
  floor to the street down a narrow residential stair, then onto the cot.
- **Output (built 2026-12-22):** `public/models/stair_chair.glb`, built by
  `tools/blender/stair_chair.py` in the same way as `stretcher.py`. Original geometry,
  no third-party mesh, texture or logo; our own design. License: project-owned.
  3376 triangles, 123 KB, inside the budget below. Driven by
  `src/sim3d/equipment/stairChairView.js`; measured by `src/scripts/verifyStairChair.mjs`.
- **Real-world reference (shape and motion only, no brand or trade dress):** a folding
  tracked evacuation chair of the kind US EMS carries. Reference videos (outside the
  repo, never shipped): `ceLw5yTkG8g` (unfold 0:30, straps 1:30, footrest 2:00,
  release pedal and tracks 2:28, indoor descent 2:58, folding 3:27), `RmyUVKpBJQY`
  (handles and wheels, two-person carry), `8LGkQ7jGiSQ` (transfer, one-operator
  tracked descent, landing turn). See `docs/design/3d.md`, "Stair chair".
- **Size (class-typical, approximate, no single maker's figures):** open about 0.52 m
  wide, 0.95 m tall at the top handle stowed, seat about 0.48 m above the floor;
  folded about 0.2 m deep; mass about 15 kg; rated load about 225 kg.
  As built: 0.547 m across the widest point (the side catch and the handle ends stand
  a little proud of the 0.52 m frame), 0.949 m tall, seat top at 0.480 m.
- **Two figures that are not free choices**, because other modules already assume them:
  each belt track is 0.66 m long, two tread diagonals of this building's own stair
  (`hypot(RISE, RUN)` = 0.314 m, `world/walkUpPlan.js`), so a belt bridges two nosings
  at once and a tracked descent is a slide rather than a drop at every step; and the
  open chair is narrow enough to leave 202 mm a side for the operator's hands on the
  0.95 m clear stair (`STAIR_W`). Both are checked, not asserted.
- **Moving parts and states (rules: `src/sim3d/equipment/stairChair.js`):**
  - Frame: folded or open (a catch on the side frame, the seat swings down).
  - Footrest: up or down.
  - Top handle: stowed or extended (the operator's grip for tracked descent).
  - Foot lift bar: in or out (the second rescuer's grip at the front).
  - Tracks: stowed or deployed (a release pedal at the back swings the two belt tracks
    out from their lower rear hinge at 36 degrees to lie along the stair nosings).
  - Straps: two chest straps that cross and buckle, one leg strap.
  - Two rear wheels and two front casters for rolling on the flat.
- **Named nodes (for the model):** `ChairFrame` (origin on the floor under the rear
  wheels, the tilt pivot), `ChairSeat` (hinge at the seat back), `ChairFootrest`,
  `ChairTopHandle` (slides up 0.20 m along the back frame to the carrier's hands),
  `ChairLiftBar`, `ChairTracks` (hinge at the lower rear of the back frame), `ChairStraps`.
- **Interaction points:** top handle (two hands), foot lift bar (two hands), side
  frame catch, release pedal, strap buckles.
- **Palette (our own):** frame dark gray #2B2E33, seat and back fabric #1F3A5F, belt
  tracks #17181A with a lighter tread edge #3A3C40, wheels #1C1D1F, straps #3A3E45,
  buckles #C8CCD1, release pedal #C8312B.
- **Budget:** under 4k triangles, under 150 KB, like the cot.
