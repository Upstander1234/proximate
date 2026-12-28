# CPR: the compressor's body

What `src/sim3d/people/cprStroke.js`, the `cpr` task in `handsOn.js` and the `compress` branch of
`partnerMover.working` are built from. Reference footage is outside the repo and never committed; this file
has the video id, times and the numbers read from it.

## What was missing

1. The 3D partner had no compressions task at all (the crew `cpr` task existed in `gear.js` and drives
   `pat.cprActive` in `pk.js`, but `PARTNER_TASKS` did not list it and `taskHands` had no hand motion for it).
   Fixed first: the hands' stroke (`cprPush`).
2. The stroke never reached the body. With the arms already stretched to the hands, the solver could only
   follow the push by flexing, and a stretched arm cannot: measured in the work lab, the hands moved 1 to 3 cm of
   the 5.5 cm commanded and the shoulders did not move at all. A compressor's push comes from the trunk
   rocking over locked arms. That is this change.

## Reference

`IxbzPYRgx10` (854x480, 30 fps): a side-on, then front-on, view of a standing rescuer compressing a manikin on a
bed. Tracked with `tools/anim/bodyTrack.py` (MediaPipe pose landmarks, heavy model) and read with
`tools/anim/refMotion.py`:

    python3 -I tools/anim/bodyTrack.py VIDEO track.json --model pose_landmarker_heavy.task \
        --t0 541 --t1 550 --fps 30 --crop 0.44,0.0,0.74,0.9 --width 360
    python3 -I tools/anim/refMotion.py cpr  track.json 541.5 549.5
    python3 -I tools/anim/refMotion.py arms track.json 541.5 549.5

Window 9:01.5 to 9:09.5, about 17 compressions; the tracker found the rescuer in 270 of 270 frames.

| quantity | read from the video | what the code does |
|---|---|---|
| rate | 112 per minute (spectral peak of shoulder, nose and wrist, 1.88 Hz); an earlier frame-difference read gave 104 to 124 | 110 (AHA adult 100 to 120) |
| arm straightness, shoulder-wrist over upper arm plus forearm, image plane | 0.994 left, 0.991 right; elbow interior 168 and 173 degrees | arms locked on average, `CPR_ARM_STRAIGHT` 0.992; the arm to the hand on top bends more |
| shoulder over the hands | shoulder to wrist is 3 degrees from vertical, sd 3 (side-on) | shoulders about 5 cm behind the hands (see the kneel row below) |
| who moves | shoulder, wrist and nose are in phase (lag 0 frames; nose and shoulder correlate 0.97) | the trunk rocks about the settled hips; the hips and spine joint do not move |
| how far each moves, p5 to p95 | shoulder 0.23, wrist 0.38, head 0.39 shoulder widths; folded over the cycle the shoulder is 0.84 of the wrist | shoulder 4.8 cm, wrist 5.3 cm, head 6.9 cm |
| time below half depth | 0.50 of the cycle (head), 0.42 (shoulder), 0.54 (wrist) | 0.50 (raised cosine, `CPR_DOWN_FRACTION` 0.5) |

The wrist landmark is the noisiest of the three, so the shoulder-to-wrist travel ratio reads 0.6 (raw) to 0.84
(folded); the code sits at 0.91 because the arms are locked. Not measured: the trunk angle (the hips are below the
frame in the side-on shot), compression depth (a bed and a manikin, no scale), and anything about kneeling (the
rescuer is standing).

## What the code takes from it, and what it chooses

| value | source |
|---|---|
| 110 per minute, half down and half up with full recoil | AHA adult; inside the measured 104 to 124 and the spectral 112 |
| 5.5 cm depth | midpoint of the AHA 5 to 6 cm; not measured from the video |
| arms locked (`lockedLean` in `pose.js`) | measured, above. The lean is solved every frame so the arms stay at 0.992 of straight, which is what makes the shoulders follow the hands |
| trunk rocks about 10 degrees (0.17 rad) over the push | not read from the video; it follows from the locked arms and the rig's lengths (the pure check pins it to 7 to 14 degrees) |
| lean cap 1.4 rad (`CPR_MAX_LEAN`) | choice. The rig's arms (0.56 m to the palm) are short for the settled kneel (hips 0.45 m up, the patient's chest about 0.18 m), so the bottom of the push needs about 1.28 rad, 73 degrees from upright |
| kneel 0.42 m from the midline, legs swung 1.2 rad toward the feet (`CPR_KNEEL_OFF_M`, `CPR_KNEEL_TURN`) | choice, with two anchors. At the usual 0.55 m the shoulders land 0.19 m behind the hands; at 0.42 they land 0.05 m behind. The lead knee lands at off minus 0.48 cos(turn) from the midline, 0.08 m less or more by which side the partner kneels on (0.25 m, so 0.17 or 0.33, at the usual 0.55 and 0.9); 0.42 and 1.2 give the same 0.25, so no side is closer to the patient than it was |
| torso squares up to the sternum (yaw) | choice: with the usual twist the hands were 2.7 cm off the torso's midline, which made one arm 3 cm longer than the other |
| follow rate 80 while compressing (`STROKE_RATE`) | the body's smoothing at 30 would take 7 percent off a 110 per minute stroke, at 80 under 2 |
| hands 2.5 cm apart in height, one on the other | standard technique; the offsets (1.2 cm, 2.5 cm) are choices. The upper hand's arm is shorter by about that much, so it bends to about 145 degrees |

Known: the arm solver is a coordinate descent with joint limits, and near a full stretch it ends a few millimeters
short of the target (a centimeter at worst), so the lower hand sits up to a centimeter off the stack. An analytic
two-bone solution would fix it if more work ever needs locked arms. The torso twist is 69 degrees against 52 for
other kneeling work, more than a spine twists alone; the rig has no second twisting joint.

## Look at it

`/sim3d-work.html?task=cpr&view=side|end|out|top` is the work lab: the real partner mover and hand places on a flat
floor with a supine patient, stepped at a fixed 1/60 s (`window.__work.step(seconds)`, `.settle()`, `.joints()`).
`tools/browser/verifyCprBody.mjs` reads the joints off it.

## Checks

`src/scripts/verifyPeoplePose.mjs`: stroke depth, recoil and rate; `lockedLean` keeps the arms locked through a 5.5 cm
push, leans further as the hands go down (monotone, 7 to 14 degrees), brings the shoulders down 90 to 110 percent of
the push, stays under the cap, gives the nearest lean (not NaN) out of reach and falls back to `leanFor` for a high
bed; the arm solution reaches the lower hand within 1.5 cm and stays above 150 degrees at the elbow. Returning
`leanFor`, or shortening the lock, fails them.

`tools/browser/verifyCprBody.mjs` (the lab): the partner kneels and works, 100 to 120 a minute, hands travel 4.5 to
6.5 cm, shoulders at least 80 percent of that, head more than shoulders, hips still, arm at least 0.97 of straight,
both knees at least 0.2 m from the patient's midline, and a job that is not compressions does not rock the trunk.
