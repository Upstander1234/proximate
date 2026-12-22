# Oxygen delivery set

## Purpose
The oxygen the player carries to a patient and puts on their face: a portable cylinder with its
regulator, and the three devices that go on the end of the tubing. Used by the hands-on oxygen
interaction (`src/sim3d/interact/oxygenSession.js`), which currently stands them up out of
procedural boxes and cylinders; these are the models that replace those.

## Real reference
Aluminum D and E cylinders, a click-stop barrel regulator with a contents gauge, a two-prong
nasal cannula, a vented simple face mask, and a non-rebreather mask with a one-way valve between
mask and reservoir and a one-way flap over one side port. No brand names, logos or maker colors on
any part; the cylinder is plain, with no printed label artwork.

## Size in meters
- D cylinder: 0.11 diameter, 0.43 tall body, about 0.05 more for the post and regulator.
- E cylinder: 0.11 diameter, 0.65 tall.
- Regulator body: about 0.07 across, gauge face 0.055.
- Adult mask shell: about 0.10 across the cushion, 0.09 deep nose to chin, held off the face by its
  own cushion.
- Reservoir bag: about 1 L, so roughly 0.14 across when full and visibly limp when empty.
- Cannula prongs: 0.005 across, 0.012 long, on tubing 0.007 across.

## Interaction points
- Cylinder valve: open and shut (one grip, the knob on the regulator's left side).
- Flow dial: click stops at 0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15 and 25 L/min.
- Contents gauge: needle sweeping about 240 degrees from 0 to 2000 psi, with the service pressure
  and the 200 psi change-the-cylinder point marked on the dial face as real gauges mark them.
- Mask: carried to the face by its body, settled on with the elastic behind the head.
- Reservoir bag: fills and empties visibly, once per breath.

## States
- Cylinder: shut, open with flow, empty.
- Reservoir: filled, filling, collapsing on inspiration, empty.
- Mask: in the bag, in the hand, on the face, pulled down under the chin.
- Tubing: coiled, run out to the cylinder.

## Budget
One merged mesh per material class, as `equipment/airwayAdjuncts.js` already does for the airway
set: plain metal, printed dial face, translucent mask shell, translucent bag, matte tubing. Under
about 4000 triangles for the whole set at hero detail.

## License
Our own models, built in Blender, exported to glTF. CC0 materials and HDRIs only.

## Notes for the artist
The bag is the thing the player reads during a call, so it has to deflate convincingly and be
visible from the kneeling-at-the-head view: a limp bag on inspiration is the whole feedback for a
flow that is too low for the device. The gauge needle is the other one, and it needs to be
readable at arm's length without a UI overlay.
