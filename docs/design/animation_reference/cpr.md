# CPR: the compressor's hands

What `src/sim3d/people/cprStroke.js` and the `cpr` task in `handsOn.js` are built from. Reference footage is
outside the repo and never committed; this file has the video id, times and the numbers read from it.

## What was missing

The 3D partner had no compressions task at all (the crew `cpr` task existed in `gear.js` and drives
`pat.cprActive` in `pk.js`, but `PARTNER_TASKS` did not list it and `taskHands` had no hand motion for it).

## Reference

`IxbzPYRgx10` (854x480, 30 fps), about 9:01 to 9:16 and 9:20 to 9:35: a side view of a standing rescuer doing
compressions on a manikin. Rate was read by frame-differencing a crop around the compressor, taking the vertical
centroid of the changed pixels per frame, and finding the dominant frequency in 0.8 to 3.5 Hz: 104 to 124 per
minute across the two windows (the first window also shows a 64 per minute subharmonic, ignored). No pose tracker
was available on this machine, so depth and arm angle were not measured from the video.

## What the code takes from it, and what it chooses

| value | source |
|---|---|
| 110 per minute | inside both the measured 104 to 124 and the AHA adult range of 100 to 120 |
| 5.5 cm depth | midpoint of the AHA adult range (at least 5 cm, no more than 6 cm); not measured from the video |
| half the cycle down, half up | the AHA 50 percent duty cycle with full recoil; the waveform (raised cosine) is a choice |
| both hands on the lower half of the sternum, one on the other | standard technique; the offsets (1.2 cm, 2.5 cm) are choices |

The hands move straight down in the world (the patient lies on their back). The torso lean and arm solution come
from the existing kneel-and-reach code (`partnerMover.working`), not from a CPR-specific posture: the arms are not
forced straight and the trunk does not rock from the hips. That is the next refinement and needs a pose tracker
read of a compressor's elbow angle.

## Checks

`src/scripts/verifyPeoplePose.mjs`: depth 5 to 6 cm, full recoil, 100 to 120 compressions in a minute, half down and
half up, a different rate is honored. Not covered: the hands' world motion in the scene (the live sampling did not
find the partner's hand joints by name).
